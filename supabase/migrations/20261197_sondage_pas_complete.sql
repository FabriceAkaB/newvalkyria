-- Sondage de fin de pratique qui n'a pas pu être complété (JP, 29 nov. 2026) : la raison est notée sur la pratique, et
-- chaque fille présente qui n'a pas répondu reçoit une note estimée (moyenne de ses propres réponses d'avant), gardée
-- dans des colonnes à part : jamais mêlée aux vraies réponses (moyennes, bulletin, satisfaction).
alter table public.coach_activities add column if not exists survey_skipped_reason text;
alter table public.coach_activities add column if not exists survey_skipped_note text;
alter table public.coach_activities add column if not exists survey_skipped_at timestamptz;
alter table public.coach_activities add column if not exists survey_skipped_by text;
-- Accepté par JP ou la gérante : le rapport de la pratique n'attend plus le sondage.
alter table public.coach_activities add column if not exists survey_skip_approved_at timestamptz;
alter table public.activity_player_attendance add column if not exists estimated_rating smallint check (estimated_rating between 1 and 10);
alter table public.activity_player_attendance add column if not exists estimated_fatigue smallint check (estimated_fatigue between 1 and 10);
