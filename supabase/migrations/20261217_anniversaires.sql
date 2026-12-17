-- Anniversaires des filles (JP, 17 déc. 2026) : chaque fille connue de l'académie (inscrite, venue à l'essai, ancienne)
-- a un message de bonne fête pré-enregistré et pré-autorisé, envoyé tout seul au parent le matin de sa fête.
-- Personnalisé avec ce qu'on sait d'elle (groupe, saisons, pratiques, titres de championne). JP peut le modifier
-- (le texte modifié est figé) ou le mettre en pause.
create table if not exists public.birthday_messages (
  id uuid primary key default gen_random_uuid(),
  club_id text not null default 'new-valkyria',
  player_key text not null,
  first_name text not null,
  last_name text,
  dob date not null,
  parent_email text not null,
  parent_name text,
  relation text not null default 'membre',
  subject text not null,
  body text not null,
  personalized boolean not null default false,
  facts jsonb not null default '{}'::jsonb,
  edited_at timestamptz,
  edited_by text,
  approved_at timestamptz not null default now(),
  paused boolean not null default false,
  last_sent_year int,
  last_sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (club_id, player_key)
);
create index if not exists birthday_messages_dob_idx on public.birthday_messages (extract(month from dob), extract(day from dob));
alter table public.birthday_messages enable row level security;
do $$ begin
  create policy birthday_messages_service_role_all on public.birthday_messages for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
exception when duplicate_object then null; end $$;
