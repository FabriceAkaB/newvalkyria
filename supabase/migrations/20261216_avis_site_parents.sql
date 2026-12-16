-- Avis des parents (JP, 16 déc. 2026) : chaque parent donne son avis en quelques mots dans le sondage du bulletin et
-- choisit qui peut le lire (l'équipe seulement, le site, ou le site + Facebook / Google publié par lui-même).
alter table family_reviews add column if not exists site_quote text;
alter table family_reviews add column if not exists site_name text;
alter table family_reviews add column if not exists site_consent_at timestamptz;
