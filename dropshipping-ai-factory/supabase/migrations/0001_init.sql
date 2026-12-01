-- Dropshipping AI Factory — initial schema (Supabase / Postgres 15+).
-- The app talks to these tables server-side with the service-role key only.
-- Row Level Security is enabled with NO public policies, so the anon key can read nothing.

create table if not exists public.financial_settings (
  id          smallint primary key default 1 check (id = 1),
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

create table if not exists public.agent_configs (
  agent_id    text primary key check (agent_id in (
    'ceo','product_hunter','store_analyzer','profit_calculator','shopify_builder',
    'creative_director','video_generator','campaign_manager','ads_optimizer','order_manager')),
  config      jsonb not null default '{"enabled": true}'::jsonb,
  updated_at  timestamptz not null default now()
);

create table if not exists public.pipeline_runs (
  id           text primary key,
  niche        text not null,
  input        jsonb not null default '{}'::jsonb,
  status       text not null check (status in ('running','waiting_approval','completed','failed','halted')),
  stage_index  integer not null default 0,
  halt_reason  text,
  simulated    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists pipeline_runs_created_idx on public.pipeline_runs (created_at desc);

create table if not exists public.tasks (
  id               text primary key,
  run_id           text not null references public.pipeline_runs(id) on delete cascade,
  agent_id         text not null,
  stage            text not null,
  status           text not null check (status in ('queued','running','waiting_approval','completed','failed','rejected','blocked')),
  input            jsonb not null default '{}'::jsonb,
  output           jsonb,
  created_at       timestamptz not null default now(),
  started_at       timestamptz,
  completed_at     timestamptz,
  error_logs       text[] not null default '{}',
  cost             numeric(12,6) not null default 0,
  approval_status  text not null default 'not_required' check (approval_status in ('not_required','pending','approved','rejected')),
  approval_key     text,
  simulated        boolean not null default false
);
create index if not exists tasks_run_idx on public.tasks (run_id);
create index if not exists tasks_agent_idx on public.tasks (agent_id, created_at desc);
create index if not exists tasks_pending_idx on public.tasks (approval_status) where approval_status = 'pending';

create table if not exists public.agent_logs (
  id        text primary key,
  at        timestamptz not null default now(),
  agent_id  text not null,
  task_id   text references public.tasks(id) on delete set null,
  level     text not null check (level in ('info','warn','error')),
  message   text not null
);
create index if not exists agent_logs_agent_idx on public.agent_logs (agent_id, at desc);

create table if not exists public.daily_metrics (
  date         date not null,
  simulated    boolean not null default false,
  revenue      numeric(14,2) not null default 0,
  cogs         numeric(14,2) not null default 0,
  ad_spend     numeric(14,2) not null default 0,
  ai_cost      numeric(14,4) not null default 0,
  fees         numeric(14,2) not null default 0,
  orders       integer not null default 0,
  sessions     integer not null default 0,
  clicks       integer not null default 0,
  impressions  integer not null default 0,
  primary key (date, simulated)
);

alter table public.financial_settings enable row level security;
alter table public.agent_configs      enable row level security;
alter table public.pipeline_runs      enable row level security;
alter table public.tasks              enable row level security;
alter table public.agent_logs         enable row level security;
alter table public.daily_metrics      enable row level security;

-- Safe defaults: approvals required, campaigns created PAUSED.
insert into public.financial_settings (id, data) values (1, '{
  "dailyBudgetMax": 50, "campaignBudgetMax": 30, "maxCpa": 25, "minMarginPct": 20,
  "targetRoas": 2.5, "aiSpendLimit": 10, "emergencyStop": false,
  "requireApproval": {"reviewLaunch": true, "publishProduct": true, "launchCampaign": true, "applyOptimization": true},
  "campaignLaunchStatus": "PAUSED"
}'::jsonb) on conflict (id) do nothing;
