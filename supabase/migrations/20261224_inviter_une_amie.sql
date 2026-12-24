-- Page d'une académie partenaire : une famille qui a réservé partage son lien, son amie vient au même essai (JP, 24 déc. 2026).
alter table public.trial_prospects add column if not exists invite_code text unique;
alter table public.trial_prospects add column if not exists invited_by uuid references public.trial_prospects(id) on delete set null;
