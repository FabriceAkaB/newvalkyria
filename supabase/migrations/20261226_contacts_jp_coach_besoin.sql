-- JP, 25 déc. 2026 : « son nom, numéro et email d'abord, et après on l'oriente selon ce qu'il a besoin ». Une personne peut donc
-- être gardée avant d'avoir un canal (« a-trier »), et l'accord pour les envois de groupe se donne à la fin (« Avertis-moi »).
alter table public.jp_coach_contacts drop constraint if exists jp_coach_contacts_segment_check;
alter table public.jp_coach_contacts add constraint jp_coach_contacts_segment_check check (segment in ('a-trier', 'filles-academie', 'garcons', 'juveniles', 'adultes', 'autres', 'collab'));
alter table public.jp_coach_contacts drop constraint if exists jp_coach_contacts_interest_check;
alter table public.jp_coach_contacts alter column interest drop not null;
alter table public.jp_coach_contacts alter column interest drop default;
alter table public.jp_coach_contacts add constraint jp_coach_contacts_interest_check check (interest in ('plan', 'un-a-un', 'groupe', 'collab'));
alter table public.jp_coach_contacts drop constraint if exists jp_coach_contacts_accord;
alter table public.jp_coach_contacts add constraint jp_coach_contacts_accord check (draft or (contact_name is not null and email is not null));
