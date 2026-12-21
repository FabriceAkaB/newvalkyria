-- Galerie photo de chaque joueuse (JP, 21 déc. 2026) : ses photos de la saison et ses affiches, verrouillée pour les
-- familles tant que JP ne l'ouvre pas pour elle (plus tard : au paiement). Fichiers en stockage privé seulement.
create table if not exists public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  club_id text not null default 'new-valkyria',
  player_key text not null,
  player_name text not null,
  season_label text,
  kind text not null default 'photo' check (kind in ('photo', 'affiche')),
  storage_path text not null unique,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists gallery_photos_player_idx on public.gallery_photos (club_id, player_key, created_at desc);
create table if not exists public.gallery_access (
  club_id text not null default 'new-valkyria',
  player_key text not null,
  opened_at timestamptz not null default now(),
  opened_by text,
  primary key (club_id, player_key)
);
alter table public.gallery_photos enable row level security;
alter table public.gallery_access enable row level security;
do $$ begin
  create policy gallery_photos_service_role_all on public.gallery_photos for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
exception when duplicate_object then null; end $$;
do $$ begin
  create policy gallery_access_service_role_all on public.gallery_access for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
exception when duplicate_object then null; end $$;
insert into storage.buckets (id, name, public, allowed_mime_types)
values ('galerie-joueuses', 'galerie-joueuses', false, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
