-- Suivis de Christine (JP, 22 déc. 2026) : un fil de nouvelles datées sur chaque tâche confiée.
alter table team_tasks add column if not exists notes jsonb not null default '[]'::jsonb;
