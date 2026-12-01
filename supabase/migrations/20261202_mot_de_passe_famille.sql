-- Mot de passe oublié de l'espace famille (JP, 1er déc. 2026) : un lien de 2 heures, haché, qui sert une seule fois.
create table if not exists parent_password_resets (
  token_hash text primary key,
  user_id uuid not null,
  email text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists parent_password_resets_user on parent_password_resets (user_id, created_at);
alter table parent_password_resets enable row level security;
drop policy if exists "service role" on parent_password_resets;
create policy "service role" on parent_password_resets for all to service_role using (true) with check (true);
