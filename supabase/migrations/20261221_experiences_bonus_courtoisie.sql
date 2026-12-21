-- JP, 20 et 21 déc. 2026 : expériences client par public, bonus des coachs, anniversaires fêtés à la pratique (gâteau),
-- boîte de chandails livrée à la maison, remerciement des terrains, jeunes pris en charge en début de saison.

-- Expériences client : un arbre par public (parent, enfant, coach, partenaire…) et la saison où le point s'améliore.
alter table public.customer_journey_nodes add column if not exists audience text not null default 'parent';
alter table public.customer_journey_nodes add column if not exists improve_for text;
create index if not exists customer_journey_nodes_audience_idx on public.customer_journey_nodes (club_id, audience);

-- Anniversaire d'un éducateur : le jour et le mois seulement (« MM-JJ »), jamais l'année.
alter table public.coaches add column if not exists birthday text;
alter table public.coaches add column if not exists birthday_sent_year int;

-- La fille est fêtée à la pratique la plus proche, avec un gâteau : une fois par année.
alter table public.birthday_messages add column if not exists cake_year int;
alter table public.birthday_messages add column if not exists celebrated_year int;

-- Terrains : à qui dire merci, et quand le contrat finit. Le courriel part une seule fois.
alter table public.venue_rentals add column if not exists contact_name text;
alter table public.venue_rentals add column if not exists contact_email text;
alter table public.venue_rentals add column if not exists ends_on date;
alter table public.venue_rentals add column if not exists thanks_sent_at timestamptz;

-- Boîte de chandails : tailles prises à la journée de mesures, nom et numéro choisis, boîte prête, tournée, vidéo.
alter table public.registration_uniform_kits add column if not exists shirt_size text;
alter table public.registration_uniform_kits add column if not exists short_size text;
alter table public.registration_uniform_kits add column if not exists sock_size text;
alter table public.registration_uniform_kits add column if not exists shirt_name text;
alter table public.registration_uniform_kits add column if not exists shirt_number text;
alter table public.registration_uniform_kits add column if not exists box_ready_at timestamptz;
alter table public.registration_uniform_kits add column if not exists deliver_on date;
alter table public.registration_uniform_kits add column if not exists video_received_at timestamptz;

-- Jeunes pris en charge : chaque coach choisit 1 ou 2 jeunes en référence aux premières séances de la saison.
create table if not exists public.coach_player_care (
  id uuid primary key default gen_random_uuid(),
  club_id text not null default 'new-valkyria',
  season_id text not null,
  coach_id uuid not null references public.coaches(id) on delete cascade,
  registration_id uuid not null references public.registrations(id) on delete cascade,
  goals text,
  wants_to_work text,
  would_like text,
  my_plan text,
  updates jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (season_id, registration_id)
);
create index if not exists coach_player_care_coach_idx on public.coach_player_care (coach_id, season_id);
alter table public.coach_player_care enable row level security;
do $$ begin
  create policy coach_player_care_service_role_all on public.coach_player_care for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
exception when duplicate_object then null; end $$;

-- Fins de contrat connues (tirées de la période écrite dans chaque contrat).
update public.venue_rentals set ends_on = '2026-09-18' where ends_on is null and venue ilike '%Maisonneuve%';
update public.venue_rentals set ends_on = '2027-01-01' where ends_on is null and venue ilike '%Voltige%';
update public.venue_rentals set ends_on = '2027-04-01' where ends_on is null and venue ilike '%Chamb%';
update public.venue_rentals set ends_on = '2027-04-18' where ends_on is null and venue ilike '%Terrebonne%';
update public.venue_rentals set ends_on = '2027-03-27' where ends_on is null and venue ilike '%Rosem%';
update public.venue_rentals set ends_on = '2027-02-13' where ends_on is null and venue ilike '%Recrues%';

-- Le parent est prévenu que sa fille sera fêtée à la pratique (si JP l'a activé) : une fois par année.
alter table public.birthday_messages add column if not exists notice_year int;

-- Anniversaire des éducateurs : tiré du contrat d'embauche signé (écrit JJ/MM/AAAA), jour et mois seulement.
update public.coaches c set birthday = split_part(e.employee_data->>'birthDate', '/', 2) || '-' || split_part(e.employee_data->>'birthDate', '/', 1)
from public.employee_contracts e
where c.birthday is null and e.status = 'signed' and lower(e.employee_email) = lower(c.email)
  and e.employee_data->>'birthDate' ~ '^(0[1-9]|[12]\d|3[01])/(0[1-9]|1[0-2])/\d{4}$';

-- Boîte livrée à la maison : l'adresse où la remettre en main propre et une note pour la tournée.
alter table public.registration_uniform_kits add column if not exists address text;
alter table public.registration_uniform_kits add column if not exists box_note text;
