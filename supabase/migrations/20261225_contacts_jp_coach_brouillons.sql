-- JP, 25 déc. 2026 : « prendre le contact même s'il n'a pas fini d'écrire ». Une réponse commencée est gardée dès qu'il y a
-- un courriel ou un cellulaire ; la case d'accord n'est pas encore cochée, donc jamais dans un envoi de groupe.
alter table public.jp_coach_contacts add column if not exists draft boolean not null default false;
alter table public.jp_coach_contacts alter column consent_at drop not null;
alter table public.jp_coach_contacts alter column contact_name drop not null;
alter table public.jp_coach_contacts alter column email drop not null;
alter table public.jp_coach_contacts drop constraint if exists jp_coach_contacts_joignable;
alter table public.jp_coach_contacts add constraint jp_coach_contacts_joignable check (email is not null or phone is not null);
alter table public.jp_coach_contacts drop constraint if exists jp_coach_contacts_accord;
alter table public.jp_coach_contacts add constraint jp_coach_contacts_accord check (draft or (consent_at is not null and contact_name is not null and email is not null));
