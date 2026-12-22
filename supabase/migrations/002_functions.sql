-- Métricas por campanha no período. Definições em docs/metricas.md
create or replace function campaign_performance(p_from date, p_to date)
returns table (
  campaign_id bigint, campaign text, platform text, status text, daily_budget numeric,
  impressions bigint, clicks bigint, spend numeric,
  leads bigint, mqls bigint, customers bigint, revenue numeric,
  ctr numeric, cpc numeric, conversion_rate numeric, cpl numeric, cpa numeric, roas numeric
) language sql stable security invoker set search_path = public as $$
  with m as (
    select a.campaign_id, sum(impressions)::bigint impressions, sum(clicks)::bigint clicks, sum(spend) spend
    from ad_metrics a where a.date between p_from and p_to group by 1
  ), l as (
    -- coorte: leads criados no período e o resultado que eles tiveram até hoje
    select x.campaign_id,
      count(*) leads,
      count(*) filter (where status in ('mql','sql','opportunity','customer')) mqls,
      count(*) filter (where status = 'customer') customers,
      coalesce(sum(deal_value) filter (where status = 'customer'), 0) revenue
    from leads x
    where (x.created_at at time zone 'America/Sao_Paulo')::date between p_from and p_to
    group by 1
  )
  select c.id, c.name, c.platform, c.status, c.daily_budget,
    coalesce(m.impressions,0), coalesce(m.clicks,0), coalesce(m.spend,0),
    coalesce(l.leads,0), coalesce(l.mqls,0), coalesce(l.customers,0), coalesce(l.revenue,0),
    round(100.0 * m.clicks / nullif(m.impressions,0), 2),
    round(m.spend / nullif(m.clicks,0), 2),
    round(100.0 * coalesce(l.leads,0) / nullif(m.clicks,0), 2),
    round(m.spend / nullif(l.leads,0), 2),
    round(m.spend / nullif(l.customers,0), 2),
    round(coalesce(l.revenue,0) / nullif(m.spend,0), 2)
  from campaigns c
  left join m on m.campaign_id = c.id
  left join l on l.campaign_id = c.id
  order by coalesce(m.spend,0) desc, c.id;
$$;

create or replace function daily_performance(p_from date, p_to date)
returns table (date date, spend numeric, clicks bigint, leads bigint)
language sql stable security invoker set search_path = public as $$
  select d::date,
    coalesce((select sum(a.spend) from ad_metrics a where a.date = d::date), 0),
    coalesce((select sum(a.clicks) from ad_metrics a where a.date = d::date), 0)::bigint,
    (select count(*) from leads l where (l.created_at at time zone 'America/Sao_Paulo')::date = d::date)
  from generate_series(p_from, p_to, interval '1 day') d
  order by 1;
$$;

-- Atribuição: compara primeiro toque x último toque dos eventos anteriores à conversão.
create or replace function attribution_report(p_from date, p_to date)
returns table (channel text, first_touch_leads bigint, last_touch_leads bigint, first_touch_revenue numeric, last_touch_revenue numeric)
language sql stable security invoker set search_path = public as $$
  with base as (
    select id, anonymous_id, created_at,
      case when status = 'customer' then deal_value else 0 end revenue,
      coalesce(utm_source || ' / ' || utm_medium, 'direto') fallback
    from leads
    where (created_at at time zone 'America/Sao_Paulo')::date between p_from and p_to
  ), touches as (
    select b.id, b.revenue, b.fallback,
      (select t.utm_source || ' / ' || t.utm_medium from tracking_events t
        where t.anonymous_id = b.anonymous_id and t.utm_source is not null and t.occurred_at <= b.created_at
        order by t.occurred_at asc limit 1) ft,
      (select t.utm_source || ' / ' || t.utm_medium from tracking_events t
        where t.anonymous_id = b.anonymous_id and t.utm_source is not null and t.occurred_at <= b.created_at
        order by t.occurred_at desc limit 1) lt
    from base b
  ), f as (
    select coalesce(ft, fallback) channel, count(*) n, sum(revenue) r from touches group by 1
  ), l as (
    select coalesce(lt, fallback) channel, count(*) n, sum(revenue) r from touches group by 1
  )
  select coalesce(f.channel, l.channel), coalesce(f.n,0), coalesce(l.n,0), coalesce(f.r,0), coalesce(l.r,0)
  from f full join l on l.channel = f.channel
  order by 3 desc, 1;
$$;

create or replace function event_report()
returns table (slug text, name text, starts_at timestamptz, location text, capacity integer, cost numeric,
  registered bigint, checked_in bigint, attendance_rate numeric, customers bigint, revenue numeric)
language sql stable security invoker set search_path = public as $$
  select e.slug, e.name, e.starts_at, e.location, e.capacity, e.cost,
    count(r.id), count(r.checked_in_at),
    round(100.0 * count(r.checked_in_at) / nullif(count(r.id),0), 1),
    count(r.id) filter (where l.status = 'customer'),
    coalesce(sum(l.deal_value) filter (where l.status = 'customer'), 0)
  from events e
  left join registrations r on r.event_id = e.id
  left join leads l on l.id = r.lead_id
  group by e.id order by e.starts_at;
$$;

-- Distribuição round-robin atômica (evita dois leads simultâneos caírem no mesmo vendedor por corrida).
create or replace function assign_owner(p_segment text) returns bigint
language sql security invoker set search_path = public as $$
  update sales_reps set last_assigned_at = clock_timestamp()
  where id = (
    select id from sales_reps where active and segment = p_segment
    order by last_assigned_at asc nulls first, id
    for update skip locked limit 1)
  returning id;
$$;

-- Limite de requisições por janela de 1 minuto. Retorna true se ainda pode.
create or replace function hit_rate_limit(p_bucket text, p_max integer) returns boolean
language plpgsql security invoker set search_path = public as $$
declare n integer;
begin
  insert into rate_limits (bucket, window_start) values (p_bucket, date_trunc('minute', now()))
  on conflict (bucket, window_start) do update set hits = rate_limits.hits + 1
  returning hits into n;
  delete from rate_limits where window_start < now() - interval '1 hour';
  return n <= p_max;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
      and p.proname in ('campaign_performance','daily_performance','attribution_report','event_report','assign_owner','hit_rate_limit') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
