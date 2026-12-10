-- Pratique sans rapport possible (JP, 10 déc. 2026 : lundi 7 et mercredi 9 déc., pas de pratique du plan) :
-- le rapport n'est pas exigé (aucune heure retenue, aucune relance, pas d'heure de rapport) et les réponses
-- des filles à la question du thème ne comptent pas.
alter table coach_activities add column if not exists report_waived_at timestamptz;
alter table coach_activities add column if not exists report_waived_note text;
