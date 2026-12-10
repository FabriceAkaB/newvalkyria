-- Les 7 agents du contenu de la section 16 de la stratégie (JP, 10 déc. 2026), en mode assistant.

-- Monteur : sous-titres, légende de chaque réseau ; publicateur multi-réseaux : état par réseau.
alter table public.jp_video_shoots add column if not exists edit_kit jsonb;
alter table public.jp_video_shoots add column if not exists network_posts jsonb not null default '{}'::jsonb;

-- Vigie internationale : vidéos 5 fois la normale de leur compte, concepts proposés à JP.
create table if not exists public.content_watch (
  id uuid primary key default gen_random_uuid(),
  club_id text not null default 'newvalkyria',
  network text not null check (network in ('instagram', 'youtube')),
  country text not null,
  account text not null,
  external_id text not null,
  url text,
  title text,
  views bigint,
  normal_views bigint,
  times numeric,
  posted_at timestamptz,
  found_at timestamptz not null default now(),
  status text not null default 'propose' check (status in ('propose', 'retenu', 'ecarte')),
  concept jsonb,
  labo_format text,
  decided_by text,
  decided_at timestamptz,
  unique (club_id, network, external_id)
);
create index if not exists content_watch_status_idx on public.content_watch (club_id, status, found_at desc);

-- Pubs (dès le 1er févr. 2027) : une pub par gagnant, montant approuvé par JP, dépense et essais.
create table if not exists public.content_ads (
  id uuid primary key default gen_random_uuid(),
  club_id text not null default 'newvalkyria',
  shoot_id uuid,
  title text not null,
  network text not null default 'meta',
  daily_cents integer not null default 2000 check (daily_cents between 0 and 10000),
  approved_cents integer not null default 0 check (approved_cents >= 0),
  approved_by text,
  approved_at timestamptz,
  spent_cents integer not null default 0 check (spent_cents >= 0),
  trials integer not null default 0 check (trials >= 0),
  status text not null default 'propose' check (status in ('propose', 'approuve', 'en_cours', 'arrete')),
  started_on date,
  stopped_on date,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists content_ads_status_idx on public.content_ads (club_id, status, created_at desc);

do $$
begin
  execute 'alter table public.content_watch enable row level security';
  if not exists (select 1 from pg_policies where tablename = 'content_watch' and policyname = 'content_watch_service_role_all') then
    execute 'create policy content_watch_service_role_all on public.content_watch for all using (auth.role() = ''service_role'') with check (auth.role() = ''service_role'')';
  end if;
  execute 'alter table public.content_ads enable row level security';
  if not exists (select 1 from pg_policies where tablename = 'content_ads' and policyname = 'content_ads_service_role_all') then
    execute 'create policy content_ads_service_role_all on public.content_ads for all using (auth.role() = ''service_role'') with check (auth.role() = ''service_role'')';
  end if;
end $$;
