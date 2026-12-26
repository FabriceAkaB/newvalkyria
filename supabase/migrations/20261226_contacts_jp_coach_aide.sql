-- JP, 25 déc. 2026 : pas de plan de 7 jours pour le moment ; la page sert à aider les gens. Nouveau besoin : « aide ».
alter table public.jp_coach_contacts drop constraint if exists jp_coach_contacts_interest_check;
alter table public.jp_coach_contacts add constraint jp_coach_contacts_interest_check check (interest in ('aide', 'plan', 'un-a-un', 'groupe', 'collab'));
