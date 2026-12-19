-- Carte et carnet des clubs (JP, 18 déc. 2026) : ce club a-t-il des filles, et ce qu'il est bon de savoir. Jamais un nom d'enfant.
alter table public.match_clubs add column if not exists girls text check (girls in ('groupe', 'quelques', 'aucune'));
alter table public.match_clubs add column if not exists info text;
