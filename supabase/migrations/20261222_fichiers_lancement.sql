-- Fichiers d'une saison à lancer (JP, 22 déc. 2026) : devis, dessins, images et stratégies au même endroit.
alter table documents drop constraint if exists documents_entity_type_check;
alter table documents add constraint documents_entity_type_check
  check (entity_type = any (array['registration','lead','coach','coach_activity','sponsor','expense','season_launch']));
