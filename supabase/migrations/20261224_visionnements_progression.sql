-- Visionnements des parents (JP, 24 déc. 2026) : les vidéos de progression comptent aussi, au même endroit que les matchs.
alter table match_video_views alter column video_id drop not null;
alter table match_video_views add column if not exists progress_video_id uuid references player_progress_videos(id) on delete cascade;
create index if not exists match_video_views_progress on match_video_views (progress_video_id);
create index if not exists match_video_views_viewed on match_video_views (viewed_at);
