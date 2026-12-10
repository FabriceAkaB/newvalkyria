-- Avant-après (stratégie du 10 déc. 2026) : touches propres comptées en 30 secondes à chaque prise.
alter table public.player_progress_videos add column if not exists touches_30s smallint check (touches_30s is null or (touches_30s >= 0 and touches_30s <= 300));

-- Labo des formats : les mesures d'une publication lues 72 h après sa sortie (gardées telles quelles pour les verdicts).
alter table public.marketing_posts add column if not exists metrics_72h jsonb;
