-- Club de chaque joueuse hors de l'académie (JP, 26 déc. 2026) : un seul nom par club, pour bâtir l'horaire sans conflit.
alter table players add column if not exists home_club text;
alter table players add column if not exists home_club_team text;
