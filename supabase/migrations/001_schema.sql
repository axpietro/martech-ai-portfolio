-- MarTech AI Portfolio: modelo de dados (dados 100% fictícios)
-- Regra de segurança: RLS ligado em tudo e nenhuma policy para anon/authenticated.
-- Todo acesso passa pela Edge Function, que valida a entrada e usa a service role.

create table campaigns (
  id bigint generated always as identity primary key,
  name text not null,
  platform text not null check (platform in ('google_ads','meta_ads','linkedin_ads','email','organic','event')),
  utm_source text not null,
  utm_medium text not null,
  utm_campaign text not null unique,
  objective text not null default 'lead_generation',
  status text not null default 'active' check (status in ('active','paused','ended')),
  daily_budget numeric(12,2) not null default 0 check (daily_budget >= 0)
);

create table ad_metrics (
  date date not null,
  campaign_id bigint not null references campaigns on delete cascade,
  impressions integer not null default 0 check (impressions >= 0),
  clicks integer not null default 0 check (clicks >= 0),
  spend numeric(12,2) not null default 0 check (spend >= 0),
  primary key (date, campaign_id)
);

create table sales_reps (
  id bigint generated always as identity primary key,
  name text not null,
  segment text not null check (segment in ('smb','mid_market','enterprise')),
  active boolean not null default true,
  last_assigned_at timestamptz
);

create table leads (
  id bigint generated always as identity primary key,
  email text not null unique check (email = lower(email)),
  name text not null,
  company text,
  job_title text,
  phone text,
  company_size integer check (company_size > 0),
  message text,
  utm_source text, utm_medium text, utm_campaign text, utm_content text, utm_term text,
  campaign_id bigint references campaigns,
  anonymous_id text,
  score integer not null default 0 check (score between 0 and 100),
  temperature text not null default 'cold' check (temperature in ('cold','warm','hot')),
  segment text not null default 'smb' check (segment in ('smb','mid_market','enterprise')),
  qualification_reason text,
  qualified_by text not null default 'rules',
  status text not null default 'new' check (status in ('new','mql','sql','opportunity','customer','lost')),
  deal_value numeric(12,2) not null default 0,
  owner_id bigint references sales_reps,
  hubspot_id text,
  hubspot_synced_at timestamptz,
  submissions integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on leads (created_at);
create index on leads (campaign_id);
create index on leads (anonymous_id);
create index on leads (owner_id);

create table lead_ingestions (
  id bigint generated always as identity primary key,
  source text not null,
  outcome text not null check (outcome in ('created','merged','rejected')),
  lead_id bigint references leads on delete set null,
  errors jsonb,
  created_at timestamptz not null default now()
);
create index on lead_ingestions (lead_id);

create table tracking_events (
  id bigint generated always as identity primary key,
  anonymous_id text not null,
  event_name text not null,
  page_url text,
  referrer text,
  utm_source text, utm_medium text, utm_campaign text, utm_content text, utm_term text,
  properties jsonb not null default '{}',
  occurred_at timestamptz not null default now()
);
create index on tracking_events (anonymous_id, occurred_at);

create table events (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name text not null,
  starts_at timestamptz not null,
  location text not null,
  capacity integer not null check (capacity > 0),
  cost numeric(12,2) not null default 0,
  campaign_id bigint references campaigns
);
create index on events (campaign_id);

create table registrations (
  id bigint generated always as identity primary key,
  event_id bigint not null references events on delete cascade,
  lead_id bigint not null references leads on delete cascade,
  ticket_code text not null unique,
  checked_in_at timestamptz,
  created_at timestamptz not null default now(),
  unique (event_id, lead_id)
);
create index on registrations (lead_id);

create table ai_analyses (
  id bigint generated always as identity primary key,
  question text not null,
  provider text not null,
  result jsonb not null,
  duration_ms integer,
  created_at timestamptz not null default now()
);

create table integration_logs (
  id bigint generated always as identity primary key,
  integration text not null,
  action text not null,
  status text not null check (status in ('success','dry_run','error')),
  detail jsonb,
  created_at timestamptz not null default now()
);

-- Segredos da aplicação (hash da chave admin, segredo HMAC do webhook). Sem acesso externo.
create table app_secrets (key text primary key, value text not null);

create table rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (bucket, window_start)
);

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
