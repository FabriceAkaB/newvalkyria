-- Suivi du plan d’année de JP (1er janv. 2027) : ses tâches du plan restent dans `team_tasks` (une seule liste, « Confier » marche déjà).
-- Cette colonne garde ce qu'il faut pour choisir ses 3 priorités et reporter : bloc, défi de la semaine, objectif du mois, date fixe,
-- date d'origine, nombre de reports. Aucune donnée d'enfant (Loi 25). Le plan et ses chiffres vivent dans `app_settings`.
alter table team_tasks add column if not exists suivi jsonb;
