-- Causerie de groupe enregistrée sur la borne (JP, 29 nov. 2026) : à la fin de la pratique, l'éducateur appuie sur
-- « Causerie de groupe », la tablette enregistre la discussion avec les filles (gardée sur l'iPad hors réseau, envoyée
-- par morceaux au retour du réseau, sans doublon grâce à client_id), puis le site en fait un rapport : qui a proposé
-- quoi (prénom + initiale), ce qu'on améliore et pourquoi, les décisions et les suites. Voix d'enfants (Loi 25) :
-- audio dans le compartiment privé « causeries », supprimé dès que le rapport est fait ; seul le texte reste.
create table if not exists public.group_talks (
  id uuid primary key default gen_random_uuid(),
  club_id text not null default 'new-valkyria',
  activity_id uuid not null,
  -- Identifiant créé par la tablette : un renvoi ne crée jamais une 2e causerie.
  client_id text not null unique,
  activity_date date,
  group_label text,
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer,
  mime_type text,
  audio_chunks integer not null default 0,
  audio_bytes bigint not null default 0,
  audio_deleted_at timestamptz,
  -- Texte en direct de la reconnaissance vocale : [{ t (ms depuis le début), text }]
  live_segments jsonb not null default '[]'::jsonb,
  -- « Qui parle ? » touché par l'éducateur : [{ t, id }] (id = inscription, ou « educateur »)
  speaker_marks jsonb not null default '[]'::jsonb,
  -- Les filles de la causerie, en prénom + initiale seulement : [{ id, name }]
  participants jsonb not null default '[]'::jsonb,
  transcript text,
  transcript_source text check (transcript_source in ('audio', 'direct', 'manuel')),
  report jsonb,
  report_by text,
  report_status text not null default 'envoi' check (report_status in ('envoi', 'en_attente', 'pret', 'sans_texte', 'erreur')),
  report_error text,
  report_at timestamptz,
  -- Suites à donner retenues par JP (index dans report.decisions) : chacune devient une tâche (team_tasks ref causerie:<id>:<i>).
  retained integer[] not null default '{}',
  recorded_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists group_talks_activity_idx on public.group_talks (activity_id);
create index if not exists group_talks_group_idx on public.group_talks (group_label, activity_date desc);
do $$
begin
  execute 'alter table public.group_talks enable row level security';
  if not exists (select 1 from pg_policies where tablename = 'group_talks' and policyname = 'group_talks_service_role_all') then
    execute 'create policy group_talks_service_role_all on public.group_talks for all using (auth.role() = ''service_role'') with check (auth.role() = ''service_role'')';
  end if;
end $$;
insert into storage.buckets (id, name, public, file_size_limit)
values ('causeries', 'causeries', false, 10485760)
on conflict (id) do nothing;
