-- Invitations directes à un club pour une plage de match (JP, 8 déc. 2026) : la plage est offerte à un club à la fois,
-- dans l'ordre choisi ; relances à 24 h, 2 jours et 4 jours ; au 5e jour sans paiement, elle passe au suivant ;
-- la liste finie, le cycle recommence tant que personne n'a payé.
create table if not exists match_slot_invites (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references match_slots(id) on delete cascade,
  org_key text not null,
  org_name text not null,
  profile_id uuid references match_team_profiles(id) on delete set null,
  contact_name text,
  contact_email text not null,
  position int not null default 1,
  round int not null default 1,
  status text not null default 'en-attente' check (status in ('en-attente', 'envoyee', 'payee', 'expiree', 'refusee', 'annulee')),
  sent_at timestamptz,
  expires_at timestamptz,
  reminders_sent int not null default 0,
  message_id text,
  messages jsonb not null default '[]'::jsonb,
  closed_at timestamptz,
  closed_reason text,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists match_slot_invites_slot_idx on match_slot_invites (slot_id);
create index if not exists match_slot_invites_open_idx on match_slot_invites (status) where status in ('en-attente', 'envoyee');
alter table match_slot_invites enable row level security;
drop policy if exists "service role" on match_slot_invites;
create policy "service role" on match_slot_invites for all to service_role using (true) with check (true);
