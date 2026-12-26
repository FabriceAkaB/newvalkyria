-- Suivi d'une blessure jusqu'au retour au jeu (JP, 26 déc. 2026) : nouvelles datées, gardées dans la fiche (privée, Loi 25).
alter table player_incidents add column if not exists checkins jsonb not null default '[]'::jsonb;
