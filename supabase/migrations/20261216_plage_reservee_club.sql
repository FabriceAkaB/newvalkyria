-- « Réservée pour un club » (JP, 16 déc. 2026) : une plage promise à un club précis (planned_org_key = sa clé au
-- carnet). Tant que reserved_at est rempli, seul ce club peut la payer (page publique, lien direct, invitation).
-- Le statut tombe quand ce club paie ou quand Christine ou JP libèrent la plage. reserved_until = date limite
-- facultative pour payer ; reserved_reminder_at = rappel envoyé à Christine quand elle approche.
alter table match_slots add column if not exists reserved_at timestamptz;
alter table match_slots add column if not exists reserved_by text;
alter table match_slots add column if not exists reserved_until date;
alter table match_slots add column if not exists reserved_reminder_at timestamptz;
