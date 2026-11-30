-- Qui est vraiment dans quelle équipe (JP, 30 nov. 2026) : MonClubSportif fait foi. Le robot recopie la liste de chaque
-- équipe (joueuse ou remplaçante) et les activités où chacune est assignée ; l'espace famille ne montre un match, une
-- pratique ou une vidéo que d'après cette liste, jamais d'après le programme payé.
create table if not exists public.mcs_team_members (
  club_id text not null default 'new-valkyria',
  team_id uuid not null references public.mcs_teams(id) on delete cascade,
  member_id bigint not null,
  mcs_name text not null,
  -- Clé de la joueuse : celle de son inscription au site si elle est reconnue, sinon celle de MonClubSportif.
  player_key text not null,
  section text not null check (section in ('joueuse', 'remplacante')),
  event_ids bigint[] not null default '{}',
  read_at timestamptz not null default now(),
  primary key (team_id, member_id)
);
create index if not exists mcs_team_members_key_idx on public.mcs_team_members (player_key);
alter table public.mcs_team_members enable row level security;
drop policy if exists "service_role_all_mcs_team_members" on public.mcs_team_members;
create policy "service_role_all_mcs_team_members" on public.mcs_team_members for all to service_role using (true) with check (true);
-- Les activités lues dans la grille de l'équipe (sans être assignée à une activité connue, une fille ne la voit pas).
alter table public.mcs_teams add column if not exists known_event_ids bigint[] not null default '{}';
alter table public.mcs_teams add column if not exists members_read_at timestamptz;
