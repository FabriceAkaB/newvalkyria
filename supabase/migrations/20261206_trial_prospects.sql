-- Filles à suivre (hors plateforme) : JP, 6 déc. 2026. Une fiche faite à la main pour une fille qui pourrait venir à
-- l'essai sans avoir rempli de formulaire (bouche-à-oreille, un parent, Christine), avec le fil des impressions.
-- Reliée à son inscription d'essai (`linked_ref` = « registrations:<id> ») dès qu'elle remplit le formulaire.
create table if not exists trial_prospects (
  id uuid primary key default gen_random_uuid(),
  club_id text not null,
  first_name text not null,
  last_name text,
  birth_year int,
  origin text,
  via text,
  parent_name text,
  parent_email text,
  parent_phone text,
  owner text not null default 'JP',
  owner_email text,
  status text not null default 'a-contacter',
  next_step text,
  next_step_on date,
  trial_on date,
  trial_kind text,
  trial_detail text,
  trial_booked_at timestamptz,
  source text,
  notes jsonb not null default '[]'::jsonb,
  linked_ref text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trial_prospects_club on trial_prospects (club_id, status);
create index if not exists trial_prospects_linked on trial_prospects (linked_ref);
alter table trial_prospects enable row level security;
drop policy if exists "service role" on trial_prospects;
create policy "service role" on trial_prospects for all to service_role using (true) with check (true);
