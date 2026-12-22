-- Camada de produto: ações aprováveis, execuções de fluxo, criativos e tráfego de teste fora das métricas.

alter table leads add column if not exists is_test boolean not null default false;

create or replace function mark_test_lead() returns trigger language plpgsql set search_path = public as $$
begin
  if new.email ~ '^(e2e|hook|evt|qa)\.[a-z0-9]+@example\.com$' then new.is_test := true; end if;
  return new;
end $$;
drop trigger if exists leads_mark_test on leads;
create trigger leads_mark_test before insert on leads for each row execute function mark_test_lead();

-- Marca (não apaga) os leads criados durante os testes.
update leads set is_test = true where email ~ '^(e2e|hook|evt|qa)\.[a-z0-9]+@example\.com$'
  or email in ('teste.n8n@example.com','teste.make@example.com','navegador@example.com','helena.6d4w@example.com','marina.demo@example.com');

create table if not exists actions (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('cut_budget','scale_budget','refresh_creative','follow_up')),
  campaign_id bigint references campaigns on delete cascade,
  title text not null,
  problem text not null,
  evidence text not null,
  priority text not null check (priority in ('alta','media','baixa')),
  payload jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending','applied','dismissed')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index if not exists actions_open on actions (campaign_id, kind) where status = 'pending';
create index if not exists actions_campaign on actions (campaign_id);

create table if not exists runs (
  id bigint generated always as identity primary key,
  source text not null,
  lead_id bigint references leads on delete set null,
  status text not null check (status in ('success','error')),
  steps jsonb not null default '[]',
  duration_ms integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists runs_lead on runs (lead_id);

create table if not exists creatives (
  id bigint generated always as identity primary key,
  campaign_id bigint not null references campaigns on delete cascade,
  headline text not null,
  body text not null,
  cta text not null,
  impressions integer not null default 0,
  clicks integer not null default 0,
  review jsonb,
  created_at timestamptz not null default now()
);
create index if not exists creatives_campaign on creatives (campaign_id);

insert into creatives (campaign_id, headline, body, cta, impressions, clicks)
select c.id, x.h, x.b, x.cta, x.i, x.k
from (values
  ('search_viagens_corp','Viagens da empresa em um só lugar','Reserve, aprove e acompanhe cada viagem com a política da sua empresa aplicada na hora da compra.','Agendar demonstração',48200,2410),
  ('search_viagens_corp','Chega de reembolso em planilha','Passagem, hotel e despesa no mesmo fluxo. O financeiro fecha o mês sem caçar comprovante.','Ver como funciona',39100,1682),
  ('search_despesas','Controle de despesas sem papel','Foto do recibo, categoria automática e aprovação pelo celular.','Testar agora',33400,1503),
  ('pmax_demo','Quanto sua empresa gasta viajando?','Veja para onde vai o orçamento de viagens antes do fim do mês, por centro de custo.','Pedir demonstração',51800,2072),
  ('meta_lal_financeiro','Gestor financeiro, este é para você','Somos a melhor plataforma do mercado. Conheça nossas soluções completas e inovadoras.','Saiba mais',92000,386),
  ('meta_lal_financeiro','Seu fechamento ainda depende de recibo?','Concilie viagens e despesas automaticamente e feche o mês dias antes.','Baixar o guia',27500,341),
  ('meta_retargeting','Ficou alguma dúvida?','Mostramos em 20 minutos como aplicar sua política de viagens sem travar ninguém.','Escolher horário',18900,246),
  ('linkedin_abm','Política de viagens que as pessoas cumprem','Para empresas com mais de 500 colaboradores: regras, alçadas e relatórios em um painel.','Falar com especialista',22400,143)
) x(u,h,b,cta,i,k)
join campaigns c on c.utm_campaign = x.u
where not exists (select 1 from creatives);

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
    select x.campaign_id,
      count(*) leads,
      count(*) filter (where status in ('mql','sql','opportunity','customer')) mqls,
      count(*) filter (where status = 'customer') customers,
      coalesce(sum(deal_value) filter (where status = 'customer'), 0) revenue
    from leads x
    where not x.is_test and (x.created_at at time zone 'America/Sao_Paulo')::date between p_from and p_to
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
    (select count(*) from leads l where not l.is_test and (l.created_at at time zone 'America/Sao_Paulo')::date = d::date)
  from generate_series(p_from, p_to, interval '1 day') d
  order by 1;
$$;

create or replace function attribution_report(p_from date, p_to date)
returns table (channel text, first_touch_leads bigint, last_touch_leads bigint, first_touch_revenue numeric, last_touch_revenue numeric)
language sql stable security invoker set search_path = public as $$
  with base as (
    select id, anonymous_id, created_at,
      case when status = 'customer' then deal_value else 0 end revenue,
      coalesce(utm_source || ' / ' || utm_medium, 'direto') fallback
    from leads
    where not is_test and (created_at at time zone 'America/Sao_Paulo')::date between p_from and p_to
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
  left join (select r.* from registrations r join leads t on t.id = r.lead_id and not t.is_test) r on r.event_id = e.id
  left join leads l on l.id = r.lead_id
  group by e.id order by e.starts_at;
$$;

do $$ declare t text; begin
  foreach t in array array['actions','runs','creatives'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
revoke all on function public.mark_test_lead() from public, anon, authenticated;

-- Carga diária: campanhas pausadas deixam de gastar.
create or replace function public.demo_tick() returns integer
language plpgsql security invoker set search_path = public as $$
declare d date; made integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('demo_tick'));
  for d in select g::date from generate_series(
      (select max(date) + 1 from ad_metrics), current_date, interval '1 day') g loop
    insert into ad_metrics (date, campaign_id, impressions, clicks, spend)
    select d, x.id, x.imp,
      round(x.imp * case when x.utm_campaign = 'meta_lal_financeiro' then 0.0042
        when x.platform = 'google_ads' then 0.046 when x.platform = 'meta_ads' then 0.0125 else 0.0062 end),
      x.spend
    from (select c.id, c.utm_campaign, c.platform,
        round(c.daily_budget * case c.platform when 'google_ads' then 22 when 'meta_ads' then 75 else 16 end
          * (0.85 + (abs(hashtext(c.utm_campaign || d::text)) % 31) / 100.0))::int imp,
        round(c.daily_budget * (0.82 + (abs(hashtext(d::text || c.utm_campaign)) % 33) / 100.0), 2) spend
      from campaigns c where c.daily_budget > 0 and c.status = 'active') x
    on conflict do nothing;

    insert into leads (email, name, company, job_title, company_size, utm_source, utm_medium, utm_campaign, campaign_id,
      anonymous_id, score, temperature, segment, qualification_reason, status, created_at)
    select lower(x.utm || '.t' || to_char(d, 'YYYYMMDD') || '.' || x.i || '@example.com'),
      (array['Marina','Rafael','Juliana','Pedro','Camila','Lucas','Beatriz','Thiago','Larissa','Gustavo'])[1 + x.h % 10] || ' ' ||
      (array['Almeida','Barbosa','Cardoso','Duarte','Esteves','Freitas','Gomes','Henriques'])[1 + (x.h / 7) % 8],
      (array['Acme Logística','Borealis Tech','Cobalto Engenharia','Delta Foods','Estrela Saúde','Granito Varejo'])[1 + (x.h / 11) % 6],
      (array['Analista Financeiro','Coordenadora de RH','Gerente Administrativo','Diretor Financeiro','CFO','Head de Operações'])[1 + (x.h / 13) % 6],
      x.size, c.utm_source, c.utm_medium, c.utm_campaign, c.id, 'seed-' || x.utm || '-' || to_char(d, 'YYYYMMDD') || x.i,
      x.score, case when x.score >= 70 then 'hot' when x.score >= 45 then 'warm' else 'cold' end,
      case when x.size >= 500 then 'enterprise' when x.size >= 50 then 'mid_market' else 'smb' end,
      'Carga diária fictícia', case when x.score >= 70 then 'sql' when x.score >= 45 then 'mql' else 'new' end,
      least(now() - interval '1 minute', d + make_interval(hours => 9 + x.h % 10, mins => x.h % 60))
    from (select p.utm, i, abs(hashtext(p.utm || d::text || i)) h,
        (array[12,35,60,120,250,400,900,2500])[1 + (abs(hashtext('s' || p.utm || d::text || i)) % 8)] size,
        25 + abs(hashtext('n' || p.utm || d::text || i)) % 70 score
      from (values ('search_viagens_corp',2),('search_despesas',1),('pmax_demo',1),('meta_lal_financeiro',1),
                   ('meta_retargeting',1),('email_nutricao',1)) p(utm, n)
      cross join lateral generate_series(1, p.n) i) x
    join campaigns c on c.utm_campaign = x.utm
    on conflict (email) do nothing;

    update leads set owner_id = (select r.id from sales_reps r where r.segment = leads.segment order by (leads.id + r.id) % 7, r.id limit 1)
      where owner_id is null;
    insert into tracking_events (anonymous_id, event_name, page_url, utm_source, utm_medium, utm_campaign, occurred_at)
    select l.anonymous_id, e.name, '/landing', l.utm_source, l.utm_medium, l.utm_campaign, l.created_at - e.back
    from leads l cross join (values ('page_view', interval '8 minutes'), ('form_start', interval '3 minutes'), ('generate_lead', interval '0')) e(name, back)
    where l.qualification_reason = 'Carga diária fictícia' and l.anonymous_id like '%' || to_char(d, 'YYYYMMDD') || '%';
    made := made + 1;
  end loop;

  -- Parte dos leads quentes de 10 a 30 dias atrás vira cliente, como num ciclo de vendas.
  update leads set status = 'customer',
    deal_value = case segment when 'enterprise' then 14000 when 'mid_market' then 6500 else 2400 end
  where qualification_reason = 'Carga diária fictícia' and status = 'sql' and id % 6 = 0
    and created_at < now() - interval '10 days';
  return made;
end $$;
