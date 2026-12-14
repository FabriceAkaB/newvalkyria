-- Tournois loin de la maison (JP, 13 déc. 2026) : la famille dit si elle vient avec ou sans chambre d'hôtel,
-- et un lien personnel peut être envoyé avant toute réponse (réponse vide = pas encore répondu).
alter table tournament_responses add column if not exists lodging text;
alter table tournament_responses drop constraint if exists tournament_responses_lodging_check;
alter table tournament_responses add constraint tournament_responses_lodging_check check (lodging is null or lodging in ('hotel', 'sans_hotel'));
alter table tournament_responses alter column response drop not null;
alter table tournament_responses drop constraint if exists tournament_responses_response_check;
alter table tournament_responses add constraint tournament_responses_response_check check (response is null or response in ('interessee', 'disponible', 'pas_cette_fois'));
