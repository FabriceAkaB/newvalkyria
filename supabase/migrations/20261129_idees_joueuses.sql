-- Boîte à idées : les suggestions dites par les joueuses (causeries, JP 29 nov. 2026) ont leur propre source.
alter table if exists idea_box drop constraint if exists idea_box_source_check;
alter table if exists idea_box add constraint idea_box_source_check check (source = any (array['site'::text, 'espace'::text, 'coach'::text, 'joueuse'::text]));
