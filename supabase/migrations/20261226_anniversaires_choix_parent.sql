-- Le parent choisit à quelle pratique on fête sa fille (JP, 26 déc. 2026) : lien personnel et sa réponse de l'année.
alter table birthday_messages add column if not exists party_token text;
alter table birthday_messages add column if not exists party_choice jsonb;
create unique index if not exists birthday_messages_party_token_idx on birthday_messages (party_token) where party_token is not null;
