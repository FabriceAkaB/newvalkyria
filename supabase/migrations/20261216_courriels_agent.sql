-- Agent administratif des courriels (JP, 16 déc. 2026 ; Mandalart P8.5.01, agent A01, AU16).
-- Chaque heure, les courriels de familles, d'éducateurs et de partenaires sans réponse dans info@ sont rangés ici,
-- classés (information que la base connaît, ou argent / plainte / santé / sécurité / pas certain), et reçoivent un
-- brouillon relu deux fois. Mode assistant d'abord : rien ne part sans le clic de JP, sauf les réponses d'information
-- une fois l'interrupteur « Envoi automatique » allumé par JP (app_settings « agent_courriels »).
-- Loi 25 : le texte des courriels est effacé 120 jours après réception (purge dans le cron « courriels »).
create table if not exists public.inbox_messages (
  id uuid primary key default gen_random_uuid(),
  club_id text not null,
  message_id text not null,
  gmail_id text,
  thread_id text,
  from_email text not null,
  from_name text,
  subject text,
  received_at timestamptz not null,
  in_reply_to text,
  references_header text,
  body_text text,
  quoted_text text,
  sender_kind text not null default 'inconnu' check (sender_kind in ('famille', 'educateur', 'partenaire', 'prospect', 'inconnu')),
  sender jsonb,
  category text,
  route text check (route in ('information', 'jp', 'sans_reponse')),
  reason text,
  status text not null default 'nouveau' check (status in ('nouveau', 'a_rediger', 'a_approuver', 'attend_jp', 'pret', 'envoye', 'sans_reponse', 'repondu_ailleurs', 'remplace', 'ignore', 'erreur')),
  draft_subject text,
  draft_body text,
  draft_facts jsonb,
  draft_check jsonb,
  drafted_by text,
  drafted_at timestamptz,
  approved_by text,
  approved_at timestamptz,
  sent_at timestamptz,
  sent_by text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (club_id, message_id)
);
create index if not exists inbox_messages_status_idx on public.inbox_messages (club_id, status, received_at desc);
create index if not exists inbox_messages_thread_idx on public.inbox_messages (club_id, thread_id);
alter table public.inbox_messages enable row level security;
do $$ begin
  create policy inbox_messages_service_role_all on public.inbox_messages for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
exception when duplicate_object then null; end $$;

-- Déclencheur de secours de la nouvelle tâche (même règle que 20261135_cron_secours.sql, 20 min après Vercel).
select cron.unschedule('nv-courriels') where exists (select 1 from cron.job where jobname = 'nv-courriels');
select cron.schedule('nv-courriels', '55 * * * *', $job$ select net.http_get(url := 'https://www.newvalkyria.com/api/cron/courriels', headers := jsonb_build_object('Authorization', 'Bearer ' || (select secret from public.cron_backup_config where id = 1)), timeout_milliseconds := 300000) $job$);
