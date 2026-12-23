-- Hôtel d'un tournoi (JP, 22 déc. 2026) : chambres, nuits et réservation de chaque famille.
alter table public.tournament_responses add column if not exists stay jsonb;
