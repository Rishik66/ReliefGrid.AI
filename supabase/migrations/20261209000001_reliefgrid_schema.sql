-- ReliefGrid Initial Schema & Row-Level Security
-- 1. Public demo incident reference catalog (read-only for clients)
create table if not exists public.demo_incidents (
  id text primary key,
  code text unique not null,
  name text not null,
  status text not null check (status in ('Active - Escalating', 'Active - Stabilizing', 'Monitoring')),
  region text not null,
  started_at text not null,
  active_period_label text not null,
  summary text not null,
  affected_population integer not null check (affected_population >= 0),
  command_lead text not null,
  is_demo boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.demo_incidents enable row level security;

create policy "Demo incidents are readable by anon and authenticated"
  on public.demo_incidents
  for select
  to anon, authenticated
  using (true);

-- 2. Per-operator workspace state (persists demo edits, reservations, policies)
create table if not exists public.workspace_snapshots (
  id bigint generated always as identity primary key,
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  active_incident_id text not null references public.demo_incidents(id) on delete restrict,
  scenario_step integer not null default 0 check (scenario_step >= 0),
  state_json jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists workspace_snapshots_owner_id_idx
  on public.workspace_snapshots (owner_id);

create index if not exists workspace_snapshots_incident_id_idx
  on public.workspace_snapshots (active_incident_id);

alter table public.workspace_snapshots enable row level security;

create policy "Operators can read own workspace snapshot"
  on public.workspace_snapshots
  for select
  to authenticated
  using ((select auth.uid()) = owner_id);

create policy "Operators can insert own workspace snapshot"
  on public.workspace_snapshots
  for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "Operators can update own workspace snapshot"
  on public.workspace_snapshots
  for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Operators can delete own workspace snapshot"
  on public.workspace_snapshots
  for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- 3. Relational audit log for queryable operator & agent events
create table if not exists public.activity_log_entries (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  incident_id text not null references public.demo_incidents(id) on delete restrict,
  client_entry_id text not null,
  timestamp_label text not null,
  actor text not null,
  actor_type text not null check (actor_type in ('agent', 'operator', 'system')),
  severity text not null check (severity in ('critical', 'high', 'medium', 'low')),
  affected_record text not null,
  action text not null,
  outcome text not null check (outcome in ('Completed', 'Pending Approval', 'Accepted', 'Rejected', 'Flagged')),
  details text not null,
  created_at timestamptz not null default now(),
  unique (owner_id, client_entry_id)
);

create index if not exists activity_log_entries_owner_incident_idx
  on public.activity_log_entries (owner_id, incident_id, created_at desc);

create index if not exists activity_log_entries_incident_id_idx
  on public.activity_log_entries (incident_id);

alter table public.activity_log_entries enable row level security;

create policy "Operators can read own activity logs"
  on public.activity_log_entries
  for select
  to authenticated
  using ((select auth.uid()) = owner_id);

create policy "Operators can insert own activity logs"
  on public.activity_log_entries
  for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "Operators can delete own activity logs"
  on public.activity_log_entries
  for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- Explicit Data API grants (principle of least privilege)
grant usage on schema public to anon, authenticated;
grant select on public.demo_incidents to anon, authenticated;
grant select, insert, update, delete on public.workspace_snapshots to authenticated;
grant select, insert, delete on public.activity_log_entries to authenticated;
