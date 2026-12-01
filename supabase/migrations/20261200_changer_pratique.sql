-- Changer une pratique depuis l'admin (JP, 30 nov. 2026) : l'ancienne (diapos et plan bloc par bloc) est gardée ici et
-- peut être remise. Rien n'est effacé : les anciennes diapos restent dans documents, catégorie « Ancienne pratique ».
alter table public.coach_activities add column if not exists practice_versions jsonb not null default '[]'::jsonb;
-- Championnes publiées depuis la borne : un renvoi de la tablette ne publie jamais deux fois (JP, 30 nov. 2026).
alter table public.champion_posts add column if not exists client_id text;
create unique index if not exists champion_posts_client_id_key on public.champion_posts (client_id) where client_id is not null;
