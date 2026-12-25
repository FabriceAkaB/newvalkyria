-- Page d'une académie partenaire (JP, 24 déc. 2026) : les coordonnées d'abord, chaque réponse gardée même si la famille
-- ne finit pas, et l'entonnoir de chaque partenaire.
alter table public.trial_prospects add column if not exists partner_code text;
alter table public.trial_prospects add column if not exists draft jsonb;
alter table public.trial_prospects add column if not exists draft_token text unique;
alter table public.trial_prospects add column if not exists draft_at timestamptz;
create index if not exists trial_prospects_partner_idx on public.trial_prospects (partner_code) where partner_code is not null;
alter table public.match_clubs add column if not exists partner_visits jsonb not null default '{}'::jsonb;
create or replace function public.count_partner_visit(p_code text, p_day text) returns void language sql as $$
  update public.match_clubs set partner_visits = jsonb_set(partner_visits, array[p_day], to_jsonb(coalesce((partner_visits ->> p_day)::int, 0) + 1)) where partner_code = p_code;
$$;
revoke all on function public.count_partner_visit(text, text) from public, anon, authenticated;
grant execute on function public.count_partner_visit(text, text) to service_role;
