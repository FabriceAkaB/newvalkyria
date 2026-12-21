-- Lancement de la prochaine saison (JP, 21 déc. 2026) : une ligne par saison à construire (trousse, chandail, livraison,
-- rabais, pub, matériel, charges, validations), reliée aux fiches de « Lancer un projet » par le nom de la saison.
create table if not exists public.season_launches (
  id uuid primary key default gen_random_uuid(),
  club_id text not null default 'new-valkyria',
  season_label text not null,
  data jsonb not null default '{}'::jsonb,
  season_id text,
  created_programs jsonb not null default '[]'::jsonb,
  created_season_at timestamptz,
  switched_at timestamptz,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (club_id, season_label)
);
alter table public.season_launches enable row level security;
do $$ begin
  create policy season_launches_service_role_all on public.season_launches for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
exception when duplicate_object then null; end $$;

-- Colis envoyé à la maison : le transporteur et le numéro de suivi, montrés à la famille dans son espace.
alter table public.registration_uniform_kits add column if not exists carrier text;
alter table public.registration_uniform_kits add column if not exists tracking_number text;
alter table public.registration_uniform_kits add column if not exists shipped_at timestamptz;

-- Fêtes de l'équipe : l'avis à la direction part 2 jours avant, une fois par année. Jour et mois seulement (« MM-JJ »).
alter table public.coaches add column if not exists birthday_notice_year int;
alter table public.staff_members add column if not exists birthday text;
alter table public.staff_members add column if not exists birthday_notice_year int;
