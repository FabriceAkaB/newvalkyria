-- Livraison à domicile d'une commande de la boutique (JP, 16 déc. 2026 : pratique annulée, on va porter le sac).
alter table shop_orders add column if not exists delivery_requested_at timestamptz;
