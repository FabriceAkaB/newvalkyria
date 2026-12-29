-- Offre personnelle payable en versements (JP, 29 déc. 2026) : calendrier facultatif [{ amountCents, dueDate }], le 1er versement
-- (dueDate null) est payé tout de suite, les suivants sont prélevés par /api/cron/charge-installments. Vide = paiement unique, comme avant.
alter table special_offers add column if not exists installments jsonb;
-- Combien d'articles offerts au paiement (deux sœurs = 2 sacs).
alter table special_offers add column if not exists bonus_quantity integer not null default 1;
