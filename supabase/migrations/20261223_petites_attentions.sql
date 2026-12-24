-- Petites attentions (JP, 23 déc. 2026) : ce qu'un responsable de terrain achète pour régler un petit problème d'une fille.
create table if not exists public.coach_attentions (
  id uuid primary key default gen_random_uuid(),
  club_id text not null default 'new-valkyria',
  season text not null,
  coach_id uuid not null references public.coaches(id),
  player_name text not null,
  what text not null,
  why text not null,
  cents integer not null check (cents >= 0),
  -- « acceptee » sous le maximum, « demandee » au-dessus, « refusee », « remboursee »
  status text not null default 'acceptee' check (status in ('acceptee', 'demandee', 'refusee', 'remboursee')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists coach_attentions_season_idx on public.coach_attentions (club_id, season, created_at desc);
alter table public.coach_attentions enable row level security;
drop policy if exists "service_role_all" on public.coach_attentions;
create policy "service_role_all" on public.coach_attentions for all to service_role using (true) with check (true);
