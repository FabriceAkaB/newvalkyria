-- Carnet des clubs adverses (JP et Christine, 16 déc. 2026) : un club par clé (org_key, la même que
-- match_team_profiles), avec son contact (responsable, courriel, téléphone, site), le statut du lien et les notes
-- datées des échanges. Un club noté ici avant d'avoir rempli sa fiche y est rattaché quand il la remplit
-- (resolveOrgKey) ; la fiche complète les champs vides du carnet, sans jamais les écraser.
create table if not exists match_clubs (
  org_key text primary key,
  org_name text not null,
  contact_name text,
  contact_email text,
  contact_phone text,
  website text,
  status text check (status in ('discussion', 'a-joue', 'ne-plus-inviter')),
  notes jsonb not null default '[]'::jsonb,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table match_clubs enable row level security;
drop policy if exists "service role" on match_clubs;
create policy "service role" on match_clubs for all to service_role using (true) with check (true);
