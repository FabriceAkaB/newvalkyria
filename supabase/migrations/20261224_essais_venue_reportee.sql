-- Résultat de chaque essai (JP, 24 déc. 2026) : « venue » et « reportée » s'ajoutent aux étapes du journal des relances.
alter table public.outreach_log drop constraint if exists outreach_log_trial_step_check;
alter table public.outreach_log add constraint outreach_log_trial_step_check check (
  trial_step is null or trial_step in ('contact', 'rappel', 'offre', 'relance-3', 'relance-7', 'relance-14', 'venue', 'absente', 'reportee', 'liste-chaude', 'refus')
);
