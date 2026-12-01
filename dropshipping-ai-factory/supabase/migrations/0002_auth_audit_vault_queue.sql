-- 0002: task-queue leases, audit log, encrypted credentials, realtime.

-- Task queue: a worker leases a run before advancing it (see Store.claimRun).
alter table public.pipeline_runs add column if not exists locked_by text;
alter table public.pipeline_runs add column if not exists locked_until timestamptz;
create index if not exists pipeline_runs_queue_idx on public.pipeline_runs (status, locked_until);

-- Append-only audit trail.
create table if not exists public.audit_logs (
  id       text primary key,
  at       timestamptz not null default now(),
  actor    text not null,
  action   text not null,
  target   text,
  details  jsonb not null default '{}'::jsonb,
  ip       text
);
create index if not exists audit_logs_at_idx on public.audit_logs (at desc);
create index if not exists audit_logs_action_idx on public.audit_logs (action, at desc);

create or replace function public.audit_logs_immutable() returns trigger language plpgsql as $$
begin
  raise exception 'audit_logs is append-only';
end $$;
drop trigger if exists audit_logs_no_update on public.audit_logs;
create trigger audit_logs_no_update before update or delete on public.audit_logs
  for each row execute function public.audit_logs_immutable();

-- Encrypted credentials: ciphertext = base64(iv | GCM tag | AES-256-GCM data).
-- The encryption key (CREDENTIALS_ENCRYPTION_KEY) lives only in the app server environment,
-- so a database leak alone does not expose the secrets.
create table if not exists public.encrypted_credentials (
  name        text primary key,
  ciphertext  text not null,
  updated_at  timestamptz not null default now(),
  updated_by  text not null
);

alter table public.audit_logs            enable row level security;
alter table public.encrypted_credentials enable row level security;

-- Optional: Supabase Realtime on the main tables (the app's SSE feed works without it).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.tasks; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.pipeline_runs; exception when duplicate_object then null; end;
  end if;
end $$;
