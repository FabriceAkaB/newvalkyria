-- Tableau de bord de la création de contenu (JP, 9 déc. 2026, « Hook Board ») : les publications lues chaque matin
-- dans Instagram, Facebook, YouTube et TikTok vont dans marketing_posts (une ligne par réseau, comme la saisie à la main),
-- avec leur identifiant chez le réseau pour ne jamais les compter deux fois. Abonnés du jour : marketing_channel_stats.
alter table public.marketing_posts add column if not exists external_id text;
alter table public.marketing_posts add column if not exists source text not null default 'manuel';
alter table public.marketing_posts add column if not exists caption text;
alter table public.marketing_posts add column if not exists thumbnail_url text;
alter table public.marketing_posts add column if not exists duration_seconds numeric;
alter table public.marketing_posts add column if not exists avg_watch_seconds numeric;
alter table public.marketing_posts add column if not exists retention_pct numeric;
alter table public.marketing_posts add column if not exists reach integer;
alter table public.marketing_posts add column if not exists posted_at timestamptz;
create unique index if not exists marketing_posts_external_uidx on public.marketing_posts (club_id, network, external_id) where external_id is not null;

-- Secours de la lecture du matin (7 h à Montréal = 12 h UTC chez Vercel, secours 20 min plus tard).
select cron.schedule('nv-reseaux', '20 12 * * *', $job$ select net.http_get(url := 'https://www.newvalkyria.com/api/cron/reseaux', headers := jsonb_build_object('Authorization', 'Bearer ' || (select secret from public.cron_backup_config where id = 1)), timeout_milliseconds := 300000) $job$);
