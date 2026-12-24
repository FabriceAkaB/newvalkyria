-- Talents (JP, 23 déc. 2026) : membres actuels et personnes à recruter, avec fiche, suivi et formulaire à remplir.
-- On étend Structure et recrutement, aucune nouvelle table.
alter table public.staff_members add column if not exists profile jsonb not null default '{}'::jsonb;
alter table public.staff_members add column if not exists form_token text unique;
alter table public.staff_members add column if not exists form_filled_at timestamptz;
alter table public.recruitment_candidates add column if not exists profile jsonb not null default '{}'::jsonb;
alter table public.recruitment_candidates add column if not exists form_token text unique;
alter table public.recruitment_candidates add column if not exists form_filled_at timestamptz;
alter table public.recruitment_candidates add column if not exists log jsonb not null default '[]'::jsonb;
alter table public.recruitment_candidates add column if not exists next_on date;
alter table public.recruitment_candidates add column if not exists next_step text;
alter table public.recruitment_candidates drop constraint if exists recruitment_candidates_stage_check;
alter table public.recruitment_candidates add constraint recruitment_candidates_stage_check
  check (stage in ('potentiel', 'annonce', 'candidat', 'entrevue', 'antecedents', 'formation', 'contrat', 'refuse'));
