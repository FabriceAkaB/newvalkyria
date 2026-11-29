-- Gestion du match et temps de jeu sur la borne (JP, 29 nov. 2026) : la partie en cours (formation, qui joue où,
-- chrono, changements) et le sommaire de fin de match vivent dans la fiche du match, pas dans une nouvelle table.
alter table if exists match_details add column if not exists game jsonb;
alter table if exists match_details add column if not exists game_summary jsonb;
alter table if exists match_details add column if not exists game_updated_at timestamptz;
alter table if exists match_details add column if not exists game_updated_by text;
