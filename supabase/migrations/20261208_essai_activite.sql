-- Essais (JP, 8 déc. 2026) : l'essai est relié à une activité précise (pratique ou match) ; la famille reçoit un
-- courriel à chaque date donnée ou changée et confirme sa présence par un lien personnel.
alter table registrations add column if not exists trial_activity_id uuid references coach_activities(id) on delete set null;
alter table registrations add column if not exists trial_token text;
alter table registrations add column if not exists trial_notice_at timestamptz;
alter table registrations add column if not exists trial_notice jsonb;
alter table registrations add column if not exists trial_confirmed_at timestamptz;
create unique index if not exists registrations_trial_token_key on registrations (trial_token) where trial_token is not null;
create index if not exists registrations_trial_activity_idx on registrations (trial_activity_id) where trial_activity_id is not null;
