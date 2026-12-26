-- La page de liens de JP Coach (JP, 25 déc. 2026) : chaque personne qui répond est gardée dans son canal, pour être
-- avertie quand un groupe ouvre. À part de l'académie : une fille du bon âge, tout près, devient aussi une fiche de prospect.
create table if not exists public.jp_coach_contacts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique,
  segment text not null check (segment in ('filles-academie', 'garcons', 'juveniles', 'adultes', 'autres', 'collab')),
  interest text not null default 'plan' check (interest in ('plan', 'un-a-un', 'collab')),
  for_whom text check (for_whom in ('moi', 'enfant')),
  first_name text,
  gender text check (gender in ('fille', 'gars', 'autre')),
  age integer,
  zone text,
  goal text,
  contact_name text not null,
  email text not null,
  phone text,
  message text,
  wants text[] not null default '{}',
  network text,
  consent_at timestamptz not null,
  status text not null default 'nouveau' check (status in ('nouveau', 'contacte')),
  prospect_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists jp_coach_contacts_idx on public.jp_coach_contacts (segment, created_at desc);
alter table public.jp_coach_contacts enable row level security;
drop policy if exists "service_role_all" on public.jp_coach_contacts;
create policy "service_role_all" on public.jp_coach_contacts for all to service_role using (true) with check (true);
alter table public.jp_coach_contacts add column if not exists wants text[] not null default '{}';
alter table public.jp_coach_contacts drop constraint if exists jp_coach_contacts_segment_check;
alter table public.jp_coach_contacts add constraint jp_coach_contacts_segment_check check (segment in ('filles-academie', 'garcons', 'juveniles', 'adultes', 'autres', 'collab'));
