-- Agent des courriels (JP, 21 déc. 2026) : combien de fois nous avons déjà répondu dans la conversation avant ce message
-- (0 = premier message : 5 minutes ; 1 : 3 minutes ; 2 et plus : tout de suite).
alter table public.inbox_messages add column if not exists reply_round integer not null default 0;
