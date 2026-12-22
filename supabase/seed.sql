-- Dados fictícios, determinísticos (hashtext) para a demo ser reproduzível.
insert into campaigns (name, platform, utm_source, utm_medium, utm_campaign, status, daily_budget) values
 ('Search | Gestão de viagens corporativas','google_ads','google','cpc','search_viagens_corp','active',220),
 ('Search | Controle de despesas','google_ads','google','cpc','search_despesas','active',160),
 ('PMax | Demonstração','google_ads','google','pmax','pmax_demo','active',180),
 ('Meta | Lookalike gestores financeiros','meta_ads','facebook','paid_social','meta_lal_financeiro','active',140),
 ('Meta | Retargeting site','meta_ads','instagram','paid_social','meta_retargeting','active',60),
 ('LinkedIn | ABM Enterprise','linkedin_ads','linkedin','paid_social','linkedin_abm','active',200),
 ('E-mail | Nutrição de leads','email','newsletter','email','email_nutricao','active',0),
 ('Evento | Summit Viagens 2026','event','evento','offline','summit_2026','ended',0);

-- 90 dias de mídia, com dois problemas plantados para o agente encontrar:
--  (1) meta_lal_financeiro: CTR cai e CPC sobe nos últimos 14 dias (fadiga de criativo)
--  (2) linkedin_abm: gasto alto e poucas conversões (CPL muito acima da média)
insert into ad_metrics (date, campaign_id, impressions, clicks, spend)
select d::date, c.id,
  greatest(0, round(c.daily_budget * case c.platform when 'google_ads' then 22 when 'meta_ads' then 75 else 16 end
     * (0.85 + (abs(hashtext(c.utm_campaign || d::text)) % 31) / 100.0)))::int,
  0,
  round(c.daily_budget * (0.82 + (abs(hashtext(d::text || c.utm_campaign)) % 33) / 100.0), 2)
from campaigns c
cross join generate_series(current_date - 89, current_date, interval '1 day') d
where c.daily_budget > 0;

update ad_metrics m set clicks = round(m.impressions * case
    when c.utm_campaign = 'meta_lal_financeiro' and m.date > current_date - 14 then 0.0042
    when c.platform = 'google_ads' then 0.046
    when c.platform = 'meta_ads' then 0.0125
    else 0.0062 end)
from campaigns c where c.id = m.campaign_id;

insert into sales_reps (name, segment) values
 ('Ana Souza','smb'), ('Bruno Lima','smb'),
 ('Carla Mendes','mid_market'), ('Diego Rocha','mid_market'),
 ('Elisa Prado','enterprise');

with plan(utm, n, cust_every) as (values
  ('search_viagens_corp',190,9), ('search_despesas',120,11), ('pmax_demo',110,14),
  ('meta_lal_financeiro',130,19), ('meta_retargeting',70,10), ('linkedin_abm',22,11),
  ('email_nutricao',60,8), ('summit_2026',80,12)
), g as (
  select p.utm, i, p.cust_every,
    abs(hashtext(p.utm || ':' || i)) h,
    case when p.utm = 'summit_2026' then 35 + i % 20 else
      case when p.utm = 'meta_lal_financeiro' and i % 9 <> 0 then 14 + (abs(hashtext('d' || i)) % 76) else abs(hashtext(p.utm || 'd' || i)) % 90 end
    end age
  from plan p cross join lateral generate_series(1, p.n) i
), rows as (
  select g.*, c.id cid, c.utm_source s, c.utm_medium m,
    (array['Marina','Rafael','Juliana','Pedro','Camila','Lucas','Beatriz','Thiago','Larissa','Gustavo','Fernanda','Mateus'])[1 + h % 12] fn,
    (array['Almeida','Barbosa','Cardoso','Duarte','Esteves','Freitas','Gomes','Henriques','Ibrahim','Junqueira'])[1 + (h / 7) % 10] ln,
    (array['Acme Logística','Borealis Tech','Cobalto Engenharia','Delta Foods','Estrela Saúde','Fênix Consultoria','Granito Varejo','Horizonte Energia'])[1 + (h / 11) % 8] co,
    (array['Analista Financeiro','Coordenadora de RH','Gerente Administrativo','Diretor Financeiro','CFO','Assistente','Gerente de Compras','Head de Operações'])[1 + (h / 13) % 8] jt,
    (array[12,35,60,120,250,400,900,2500])[1 + (h / 17) % 8] size
  from g join campaigns c on c.utm_campaign = g.utm
), scored as (
  select r.*,
    least(100, (case when size >= 1000 then 40 when size >= 200 then 30 when size >= 50 then 20 else 10 end)
      + (case when jt ~* 'CFO|Diretor|Head' then 35 when jt ~* 'Gerente|Coordenad' then 25 else 10 end)
      + h % 20) score
  from rows r
)
insert into leads (email, name, company, job_title, company_size, utm_source, utm_medium, utm_campaign, campaign_id,
  anonymous_id, score, temperature, segment, qualification_reason, status, deal_value, created_at)
select lower(utm || '.' || i || '@example.com'), fn || ' ' || ln, co, jt, size, s, m, utm, cid,
  'seed-' || utm || '-' || i, score,
  case when score >= 70 then 'hot' when score >= 45 then 'warm' else 'cold' end,
  case when size >= 500 then 'enterprise' when size >= 50 then 'mid_market' else 'smb' end,
  'Carga inicial fictícia',
  case when i % cust_every = 0 and age > 7 then 'customer'
       when score >= 70 and h % 3 = 0 then 'opportunity'
       when score >= 70 then 'sql' when score >= 45 then 'mql'
       when h % 6 = 0 then 'lost' else 'new' end,
  case when i % cust_every = 0 and age > 7 then
     (case when size >= 500 then 14000 when size >= 50 then 6500 else 2400 end) + h % 1500 else 0 end,
  least(now() - interval '5 minutes', date_trunc('day', now()) - make_interval(days => age) + make_interval(hours => 9 + h % 10, mins => h % 60))
from scored;

update leads l set owner_id = (select r.id from sales_reps r where r.segment = l.segment order by (l.id + r.id) % 7, r.id limit 1);

-- Jornadas: 1 em cada 3 leads teve um primeiro toque em outro canal antes da conversão.
insert into tracking_events (anonymous_id, event_name, page_url, utm_source, utm_medium, utm_campaign, occurred_at)
select anonymous_id, 'page_view', '/landing',
  case id % 2 when 0 then 'linkedin' else 'facebook' end, 'paid_social',
  case id % 2 when 0 then 'linkedin_abm' else 'meta_lal_financeiro' end,
  created_at - interval '6 days'
from leads where id % 3 = 0;

insert into tracking_events (anonymous_id, event_name, page_url, utm_source, utm_medium, utm_campaign, occurred_at)
select anonymous_id, e.name, '/landing', utm_source, utm_medium, utm_campaign, created_at - e.back
from leads cross join (values ('page_view', interval '8 minutes'), ('form_start', interval '3 minutes'), ('generate_lead', interval '0')) e(name, back);

insert into events (slug, name, starts_at, location, capacity, cost, campaign_id) values
 ('summit-viagens-2026','Summit de Viagens Corporativas', now() - interval '35 days', 'Belo Horizonte/MG', 120, 18000,
   (select id from campaigns where utm_campaign = 'summit_2026')),
 ('workshop-despesas-2027','Workshop: despesas sob controle', date_trunc('day', now()) + interval '40 days 12 hours', 'Online', 200, 1500, null);

insert into registrations (event_id, lead_id, ticket_code, checked_in_at, created_at)
select e.id, l.id, 'SEED-' || upper(substr(md5('t' || l.id), 1, 8)),
  case when l.id % 10 < 7 then e.starts_at + make_interval(mins => (l.id % 60)::int) end,
  l.created_at
from leads l join events e on e.slug = 'summit-viagens-2026' where l.utm_campaign = 'summit_2026';
