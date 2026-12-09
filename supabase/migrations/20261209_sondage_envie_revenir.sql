-- Borne : « As-tu envie de revenir ? », posée seulement aux filles à l'essai (JP, 9 déc. 2026).
alter table activity_player_attendance add column if not exists wants_return text;
do $$ begin
  alter table activity_player_attendance add constraint activity_player_attendance_wants_return_check check (wants_return in ('oui', 'peut-etre', 'non'));
exception when duplicate_object then null; end $$;
