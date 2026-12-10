-- Loi 25 (JP, 10 déc. 2026) : presque aucune fille n'a l'autorisation photo. JP confirme, en approuvant chaque reel,
-- qu'aucune fille sans autorisation n'y est reconnaissable ; toute modification du reel efface cette confirmation.
alter table jp_video_shoots add column if not exists consent_checked_at timestamptz;
