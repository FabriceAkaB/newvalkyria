-- Avis aux parents : la vidéo d'un match en ligne (JP, 16 déc. 2026) ajoute le type « match ».
alter table parent_notices drop constraint if exists parent_notices_kind_check;
alter table parent_notices add constraint parent_notices_kind_check check (kind in ('bulletin', 'video', 'champion', 'match'));
