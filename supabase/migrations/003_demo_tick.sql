-- Mantém a demo "viva": completa com dados fictícios cada dia que ainda não tem mídia.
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
      from campaigns c where c.daily_budget > 0) x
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
revoke all on function public.demo_tick() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('martech-demo-tick', '10 3,15 * * *', 'select public.demo_tick()');
