-- « Trouver son groupe » (JP, 22 déc. 2026) : niveau, adresse postale et réponses du quiz gardés avec l'essai.
-- mail_consent_at : la famille a accepté de recevoir une lettre (Loi 25) ; sans date, aucune lettre.
alter table public.registrations add column if not exists player_level text;
alter table public.registrations add column if not exists postal_address text;
alter table public.registrations add column if not exists postal_code text;
alter table public.registrations add column if not exists mail_consent_at timestamptz;
alter table public.registrations add column if not exists trial_quiz jsonb;
