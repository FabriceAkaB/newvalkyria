-- Place gardée pour une famille qui a dit oui mais n'a pas encore payé son offre (JP, 29 déc. 2026) : elle compte dans le
-- groupe jusqu'à la date limite de l'offre, donc personne d'autre ne peut la prendre.
alter table special_offers add column if not exists place_held boolean not null default false;
