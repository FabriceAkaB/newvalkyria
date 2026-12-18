-- Agent des courriels, suite (JP, 18 déc. 2026) : thème de chaque courriel (étiquette Gmail « NV/<thème> »), dernier
-- envoi de notre part dans le fil avant le message (conversation en cours = réponse sans délai), suivi pour JP après
-- une réponse délicate envoyée seule, et un passage rapide toutes les 2 minutes (réponse 2 minutes après le message).
alter table public.inbox_messages add column if not exists theme text;
alter table public.inbox_messages add column if not exists labeled_at timestamptz;
alter table public.inbox_messages add column if not exists prev_outbound_at timestamptz;
create index if not exists inbox_messages_label_idx on public.inbox_messages (club_id, labeled_at) where labeled_at is null;

select cron.unschedule('nv-courriels-rapide') where exists (select 1 from cron.job where jobname = 'nv-courriels-rapide');
select cron.schedule('nv-courriels-rapide', '*/2 * * * *', $job$ select net.http_get(url := 'https://www.newvalkyria.com/api/cron/courriels-rapide', headers := jsonb_build_object('Authorization', 'Bearer ' || (select secret from public.cron_backup_config where id = 1)), timeout_milliseconds := 120000) $job$);
