-- Consultant (JP, 30 nov. 2026) : un compte de l'Espace Technique qui consulte tout (pratiques passées et à venir, plan
-- de l'année, Bible, vidéos, évaluations, sondages) sans rien modifier. Un statut à part, ni « active » ni « inactive » :
-- le robot MonClubSportif, la paie, la borne et les listes d'éducateurs (status = 'active') ne le voient jamais.
alter table public.coaches drop constraint if exists coaches_status_check;
alter table public.coaches add constraint coaches_status_check check (status in ('active', 'inactive', 'consultant'));

-- Ses analyses (un match, une pratique, une joueuse) : rangées à part, jamais mêlées aux évaluations des éducateurs
-- (moyennes, bulletin, rapport, paie). registration_id vide = l'analyse de toute l'activité.
create table if not exists public.consultant_reviews (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches(id) on delete cascade,
  activity_id uuid not null references public.coach_activities(id) on delete cascade,
  registration_id uuid references public.registrations(id) on delete cascade,
  position_code text,
  criteria jsonb not null default '{}'::jsonb,
  strengths text,
  to_improve text,
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists consultant_reviews_unique on public.consultant_reviews (coach_id, activity_id, coalesce(registration_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists consultant_reviews_activity_idx on public.consultant_reviews (activity_id);
alter table public.consultant_reviews enable row level security;
drop policy if exists "service_role_all_consultant_reviews" on public.consultant_reviews;
create policy "service_role_all_consultant_reviews" on public.consultant_reviews for all to service_role using (true) with check (true);
