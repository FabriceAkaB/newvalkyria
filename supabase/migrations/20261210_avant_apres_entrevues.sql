-- Avant-après et entrevues cosy (JP, 10 déc. 2026).
-- Cycle de 10 semaines : la semaine du cycle et le geste filmé de chaque vidéo de progression.
alter table player_progress_videos add column if not exists cycle_week smallint;
alter table player_progress_videos add column if not exists gesture text;
-- Programmes Maestro / ball mastery remis sur 10 semaines par JP : la semaine du cycle de chaque jour de routine
-- (null = pas encore réparti). Champ prévu, JP écrit le programme.
alter table exercises add column if not exists program_week smallint;
-- Entrevues cosy des journées solo de janvier-février (joueuse assise, parfois un parent).
alter table content_interviews drop constraint if exists content_interviews_kind_check;
alter table content_interviews add constraint content_interviews_kind_check check (kind = any (array['debut','fin','cosy']));
