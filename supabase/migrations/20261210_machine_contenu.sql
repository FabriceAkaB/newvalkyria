-- Machine à contenu et à premiers clients (JP, 10 déc. 2026 : méthode du reel de @neofromone + $100M Leads).
-- Les scripts du scénariste et la file du publicateur vivent dans jp_video_shoots (série « scenariste ») ;
-- les commentaires et messages lus par l'API dans social_inbox ; les vidéos montées dans le stockage privé
-- « reels-a-publier ». Rien ne se publie ni ne se répond sans le clic de JP ou de la gérante.

alter table public.jp_video_shoots add column if not exists agent text;
alter table public.jp_video_shoots add column if not exists inspiration jsonb;
alter table public.jp_video_shoots add column if not exists cta text;
alter table public.jp_video_shoots add column if not exists caption text;
alter table public.jp_video_shoots add column if not exists video_path text;
alter table public.jp_video_shoots add column if not exists publish_at timestamptz;
alter table public.jp_video_shoots add column if not exists trial_reel boolean not null default true;
alter table public.jp_video_shoots add column if not exists trial_strategy text not null default 'SS_PERFORMANCE';
alter table public.jp_video_shoots add column if not exists publish_state text;
alter table public.jp_video_shoots add column if not exists approved_by text;
alter table public.jp_video_shoots add column if not exists approved_at timestamptz;
alter table public.jp_video_shoots add column if not exists ig_container_id text;
alter table public.jp_video_shoots add column if not exists ig_media_id text;
alter table public.jp_video_shoots add column if not exists published_at timestamptz;
alter table public.jp_video_shoots add column if not exists publish_error text;
create index if not exists jp_video_shoots_agent_idx on public.jp_video_shoots (club_id, agent, created_at desc);
create index if not exists jp_video_shoots_publish_idx on public.jp_video_shoots (club_id, publish_state, publish_at);

create table if not exists public.social_inbox (
  id uuid primary key default gen_random_uuid(),
  club_id text not null default 'newvalkyria',
  network text not null,
  kind text not null check (kind in ('commentaire', 'message')),
  external_id text not null,
  thread_id text,
  media_permalink text,
  media_caption text,
  author text,
  author_id text,
  text text not null default '',
  received_at timestamptz,
  intent text,
  suggested_reply text,
  reply_text text,
  status text not null default 'a_valider' check (status in ('a_valider', 'envoye', 'ignore', 'erreur')),
  validated_by text,
  sent_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (club_id, network, external_id)
);
create index if not exists social_inbox_status_idx on public.social_inbox (club_id, status, received_at desc);

do $$
begin
  execute 'alter table public.social_inbox enable row level security';
  if not exists (select 1 from pg_policies where tablename = 'social_inbox' and policyname = 'social_inbox_service_role_all') then
    execute 'create policy social_inbox_service_role_all on public.social_inbox for all using (auth.role() = ''service_role'') with check (auth.role() = ''service_role'')';
  end if;
end $$;

insert into storage.buckets (id, name, public, allowed_mime_types)
values ('reels-a-publier', 'reels-a-publier', false, array['video/*'])
on conflict (id) do nothing;
