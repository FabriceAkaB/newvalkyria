-- Un lien par moyen (courriel, texto, photo, site) : on voit lequel amène des filles (JP, 24 déc. 2026).
alter table public.trial_prospects add column if not exists channel text;
alter table public.match_clubs add column if not exists partner_channels jsonb not null default '{}'::jsonb;
create or replace function public.count_partner_channel(p_code text, p_day text, p_channel text) returns void language sql as $$
  update public.match_clubs set
    partner_visits = jsonb_set(partner_visits, array[p_day], to_jsonb(coalesce((partner_visits ->> p_day)::int, 0) + 1)),
    partner_channels = partner_channels || jsonb_build_object(p_channel, coalesce(partner_channels -> p_channel, '{}'::jsonb) || jsonb_build_object(p_day, coalesce((partner_channels -> p_channel ->> p_day)::int, 0) + 1))
  where partner_code = p_code;
$$;
revoke all on function public.count_partner_channel(text, text, text) from public, anon, authenticated;
grant execute on function public.count_partner_channel(text, text, text) to service_role;
