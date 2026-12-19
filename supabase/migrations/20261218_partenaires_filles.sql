-- Académies partenaires (JP, 18 déc. 2026) : une académie voisine qui a des filles, mais pas assez pour un groupe, nous
-- les réfère par son lien et garde une part de l'inscription pendant un an. Même ligne que le carnet des clubs.
alter table public.match_clubs add column if not exists logo_url text;
alter table public.match_clubs add column if not exists partner jsonb;
alter table public.match_clubs add column if not exists partner_code text;
alter table public.match_clubs add column if not exists partner_token text;
create unique index if not exists match_clubs_partner_code_key on public.match_clubs (partner_code) where partner_code is not null;
create unique index if not exists match_clubs_partner_token_key on public.match_clubs (partner_token) where partner_token is not null;
-- Le lien par lequel la famille est arrivée (vérifié par le serveur, jamais tapé par le parent).
alter table public.registrations add column if not exists partner_code text;
create index if not exists registrations_partner_code_idx on public.registrations (partner_code) where partner_code is not null;
