-- Le club qui a confirmé un match avant de payer (JP, 1er déc. 2026) : le match est relié à son compte (nom et logo
-- partout), la plage reste « En attente » et rien n'est noté comme payé.
alter table match_slots add column if not exists planned_org_key text;
