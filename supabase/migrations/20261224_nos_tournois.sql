-- Les tournois qu'on organise (JP, 24 déc. 2026). Tout le tournoi vit dans `data` ; les scores à part, pour que deux
-- tables puissent écrire en même temps sans s'effacer.
create table if not exists public.hosted_tournaments (
  id uuid primary key default gen_random_uuid(),
  club_id text not null default 'new-valkyria',
  data jsonb not null,
  rev integer not null default 1,
  -- Lien des parents (fermé par défaut) et lien des tables de pointage.
  token text not null unique,
  score_token text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.hosted_tournament_scores (
  tournament_id uuid not null references public.hosted_tournaments(id) on delete cascade,
  match_id text not null,
  a integer not null check (a between 0 and 99),
  b integer not null check (b between 0 and 99),
  pa integer,
  pb integer,
  done boolean not null default false,
  written_by text,
  updated_at timestamptz not null default now(),
  primary key (tournament_id, match_id)
);
alter table public.hosted_tournaments enable row level security;
alter table public.hosted_tournament_scores enable row level security;
drop policy if exists "service_role_all" on public.hosted_tournaments;
create policy "service_role_all" on public.hosted_tournaments for all to service_role using (true) with check (true);
drop policy if exists "service_role_all" on public.hosted_tournament_scores;
create policy "service_role_all" on public.hosted_tournament_scores for all to service_role using (true) with check (true);
