-- Carte des clubs (JP, 18 déc. 2026) : séparer les académies privées, comme nous, des clubs de la fédération.
alter table public.match_clubs add column if not exists kind text check (kind in ('academie', 'federation'));
