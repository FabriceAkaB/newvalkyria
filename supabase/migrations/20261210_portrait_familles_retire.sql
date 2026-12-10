-- JP, 10 déc. 2026 : le portrait de la famille ne se demande pas dans les formulaires d'inscription, seulement aux
-- membres dans le sondage qui ouvre le bulletin (questions famille_enfants et famille_soccer). Colonnes retirées.
alter table registrations drop column if exists family_children;
alter table registrations drop column if exists family_soccer_children;
alter table session_program_registrations drop column if exists family_children;
alter table session_program_registrations drop column if exists family_soccer_children;
alter table sport_etudes_registrations drop column if exists family_children;
alter table sport_etudes_registrations drop column if exists family_soccer_children;
alter table boys_trials drop column if exists family_children;
alter table boys_trials drop column if exists family_soccer_children;
