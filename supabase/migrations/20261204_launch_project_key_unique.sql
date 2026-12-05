-- Lancer un projet (JP, 4 déc. 2026) : une seule fiche par projet du sondage d'intérêt.
-- L'index simple devient unique (seul Camp des Fêtes a une clé aujourd'hui : aucun doublon).
drop index if exists public.launch_scenarios_project;
create unique index if not exists launch_scenarios_project_unique
  on public.launch_scenarios (club_id, project_key)
  where project_key is not null;
