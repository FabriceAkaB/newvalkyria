-- La gym de JP (JP, 26 déc. 2026) : une ligne par jour d'entraînement, et les appareils ouverts avec son code.
create table if not exists public.jp_gym_days (
  club_id text not null,
  day date not null,
  workout text not null,
  data jsonb not null default '{}'::jsonb,
  finished_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (club_id, day)
);
create table if not exists public.jp_gym_access (
  token_hash text primary key,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.jp_gym_days enable row level security;
alter table public.jp_gym_access enable row level security;
drop policy if exists "service_role_all" on public.jp_gym_days;
create policy "service_role_all" on public.jp_gym_days for all to service_role using (true) with check (true);
drop policy if exists "service_role_all" on public.jp_gym_access;
create policy "service_role_all" on public.jp_gym_access for all to service_role using (true) with check (true);
