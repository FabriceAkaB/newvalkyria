-- Un montant ajouté (bonus) peut se verser plus tard que la séance : null = suit la séance, false = encore à verser.
alter table coach_assignments add column if not exists extra_pay_paid boolean;
