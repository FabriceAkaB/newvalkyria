-- Veille du matin (JP, 16 déc. 2026) : la vigie lit aussi TikTok et les pages web publiques qui suivent les
-- tendances ; les percées mesurées à 5 fois la normale y entrent avec leur sport et leur analyse.
-- Le rapport du jour lui-même vit dans app_settings « veille_rapports » (30 jours).
alter table public.content_watch drop constraint if exists content_watch_network_check;
alter table public.content_watch add constraint content_watch_network_check check (network in ('instagram', 'youtube', 'tiktok', 'web'));
alter table public.content_watch add column if not exists source text not null default 'vigie';
alter table public.content_watch add column if not exists sport text;
alter table public.content_watch add column if not exists analysis jsonb;
