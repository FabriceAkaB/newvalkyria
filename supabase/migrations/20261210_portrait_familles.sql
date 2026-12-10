-- Portrait de la famille (JP, 10 déc. 2026) : nombre d'enfants et combien jouent au soccer,
-- demandés (facultatif) dans tous les formulaires d'inscription et d'essai, à côté de « Comment nous avez-vous connus ? ».
alter table registrations add column if not exists family_children smallint;
alter table registrations add column if not exists family_soccer_children smallint;
alter table session_program_registrations add column if not exists family_children smallint;
alter table session_program_registrations add column if not exists family_soccer_children smallint;
alter table sport_etudes_registrations add column if not exists family_children smallint;
alter table sport_etudes_registrations add column if not exists family_soccer_children smallint;
alter table boys_trials add column if not exists family_children smallint;
alter table boys_trials add column if not exists family_soccer_children smallint;
