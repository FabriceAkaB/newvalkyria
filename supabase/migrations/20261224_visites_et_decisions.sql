-- Compteur de visites du site public (JP, 24 déc. 2026) : la page, d'où la personne arrive et combien de temps elle reste.
-- Aucun nom, aucune adresse IP, aucun témoin : `visit` est un numéro au hasard qui disparaît quand l'onglet se ferme.
create table if not exists public.site_views (
  id uuid primary key,
  club_id text not null default 'new-valkyria',
  visit text not null,
  day date not null,
  path text not null,
  source text not null,
  seconds integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists site_views_day_idx on public.site_views (club_id, day);
alter table public.site_views enable row level security;
drop policy if exists "service_role_all" on public.site_views;
create policy "service_role_all" on public.site_views for all to service_role using (true) with check (true);
create or replace function public.record_site_view(p_id uuid, p_visit text, p_day date, p_path text, p_source text, p_seconds integer) returns void language sql as $$
  insert into public.site_views (id, visit, day, path, source, seconds) values (p_id, p_visit, p_day, p_path, p_source, p_seconds)
  on conflict (id) do update set seconds = greatest(public.site_views.seconds, excluded.seconds);
$$;
revoke all on function public.record_site_view(uuid, text, date, text, text, integer) from public, anon, authenticated;
grant execute on function public.record_site_view(uuid, text, date, text, text, integer) to service_role;

-- Le journal des décisions et des changements, et les chiffres de chaque jour : on relie les deux pour garder ce qui marche.
create table if not exists public.growth_decisions (
  id uuid primary key default gen_random_uuid(),
  club_id text not null default 'new-valkyria',
  kind text not null default 'decision' check (kind in ('decision', 'changement')),
  made_on date not null,
  title text not null,
  why text,
  metric text,
  days integer not null default 14,
  final text check (final in ('garder', 'couper', 'neutre')),
  final_note text,
  created_by text not null default 'JP',
  ref text unique,
  created_at timestamptz not null default now()
);
create index if not exists growth_decisions_idx on public.growth_decisions (club_id, kind, made_on desc);
alter table public.growth_decisions enable row level security;
drop policy if exists "service_role_all" on public.growth_decisions;
create policy "service_role_all" on public.growth_decisions for all to service_role using (true) with check (true);
create table if not exists public.growth_metrics (
  club_id text not null default 'new-valkyria',
  day date not null,
  metric text not null,
  value numeric not null,
  primary key (club_id, day, metric)
);
alter table public.growth_metrics enable row level security;
drop policy if exists "service_role_all" on public.growth_metrics;
create policy "service_role_all" on public.growth_metrics for all to service_role using (true) with check (true);
