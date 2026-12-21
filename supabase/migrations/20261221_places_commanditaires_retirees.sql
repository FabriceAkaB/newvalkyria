-- JP, 21 déc. 2026 : une place du chandail peut être retirée de la vente (haut et bas du dos pour 2027).
alter table sponsor_slots_2027 drop constraint if exists sponsor_slots_2027_status_check;
alter table sponsor_slots_2027 add constraint sponsor_slots_2027_status_check check (status = any (array['available'::text, 'reserved'::text, 'sold'::text, 'retired'::text]));
