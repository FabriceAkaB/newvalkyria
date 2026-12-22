-- Montant ajouté à la paie d'un éducateur, approuvé par JP (22 déc. 2026), avec sa raison. Il suit la séance : même paie, même « payé ».
alter table coach_assignments add column if not exists extra_pay_cents integer not null default 0 check (extra_pay_cents >= 0);
alter table coach_assignments add column if not exists extra_pay_label text;
alter table coach_assignments add column if not exists extra_pay_by text;
alter table coach_assignments add column if not exists extra_pay_at timestamptz;
