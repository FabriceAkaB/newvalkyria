-- Bulletins consultés par les familles (JP, 16 déc. 2026 : « je dois savoir combien de bulletins ont été consultés »).
create table if not exists bulletin_views (
  id uuid primary key default gen_random_uuid(),
  club_id text not null default 'new-valkyria',
  registration_id uuid not null,
  period text not null,
  user_id uuid not null,
  parent_email text,
  first_viewed_at timestamptz not null default now(),
  last_viewed_at timestamptz not null default now(),
  view_count integer not null default 1,
  unique (registration_id, period, user_id)
);
alter table bulletin_views enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'bulletin_views' and policyname = 'bulletin_views_service_role_all') then
    create policy bulletin_views_service_role_all on bulletin_views for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
  end if;
end $$;
