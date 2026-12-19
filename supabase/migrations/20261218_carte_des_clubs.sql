-- Carte des clubs (JP, 18 déc. 2026) : où se trouve chaque club du carnet. Ville au texte, position choisie dans la liste
-- des villes ou touchée sur la carte ; jamais l'adresse d'une personne.
alter table public.match_clubs add column if not exists city text;
alter table public.match_clubs add column if not exists lat double precision;
alter table public.match_clubs add column if not exists lng double precision;
