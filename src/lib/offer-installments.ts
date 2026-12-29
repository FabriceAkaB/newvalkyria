import { formatPlanSchedule } from "@/lib/payment-plan";

/** Versements d'une offre personnelle (JP, 29 déc. 2026) : règles pures, testées.
 *  Le 1er versement se paie tout de suite (dueDate null), les suivants à leur date, sans frais. */
export interface OfferInstallment {
  amountCents: number;
  dueDate: string | null;
}

/** Lit le calendrier de l'offre. Null (donc paiement unique seulement) s'il manque, s'il est invalide, si le total
 *  n'est pas exactement celui de l'offre, ou si une date de prélèvement est déjà arrivée. */
export function readOfferInstallments(raw: unknown, amountCents: number, today: string): OfferInstallment[] | null {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > 12) return null;
  const out: OfferInstallment[] = [];
  for (const [i, x] of raw.entries()) {
    const cents = Number(x?.amountCents);
    if (!Number.isInteger(cents) || cents <= 0) return null;
    if (i === 0) {
      if (x?.dueDate) return null;
      out.push({ amountCents: cents, dueDate: null });
      continue;
    }
    const due = typeof x?.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.dueDate) && !Number.isNaN(Date.parse(`${x.dueDate}T12:00:00Z`)) ? x.dueDate : null;
    if (!due || due <= (out[i - 1].dueDate ?? today)) return null;
    out.push({ amountCents: cents, dueDate: due });
  }
  return out.reduce((t, x) => t + x.amountCents, 0) === amountCents ? out : null;
}

/** « 10780@2026-12-30,10780@2027-02-01,… » : ce que porte la session Stripe (lu par parsePlanSchedule). */
export function offerPlanSchedule(items: OfferInstallment[], today: string): string {
  return formatPlanSchedule(items.map((i) => ({ amountCents: i.amountCents, dueDate: i.dueDate ?? today })));
}

/** Le même calendrier, partagé entre les joueuses de l'offre (deux sœurs = un plan chacune) : au cent près. */
export function splitSchedule(schedule: { amountCents: number; dueDate: string }[], players: number): { amountCents: number; dueDate: string }[][] {
  const n = Math.max(1, players);
  return Array.from({ length: n }, (_, p) =>
    schedule.map((s) => {
      const base = Math.floor(s.amountCents / n);
      return { amountCents: base + (p < s.amountCents - base * n ? 1 : 0), dueDate: s.dueDate };
    })
  );
}

/** « 3 versements de 107,80 $ », ou « 3 versements » quand les montants diffèrent. */
export function installmentsLabel(items: OfferInstallment[], money: (cents: number) => string): string {
  const same = items.every((i) => i.amountCents === items[0].amountCents);
  return same ? `${items.length} versements de ${money(items[0].amountCents)}` : `${items.length} versements`;
}

/** Places gardées dans chaque groupe : une par joueuse d'une offre « place gardée » pas encore payée ni expirée.
 *  `except` = les inscriptions de l'offre qu'on regarde : sa propre place gardée ne la bloque jamais. */
export function heldPlaces(offers: { registrations: { registrationId: string; timeSlotTemplateId: string }[] | null }[], except: string[] = []): Map<string, number> {
  const seen = new Set(except);
  const out = new Map<string, number>();
  for (const o of offers)
    for (const r of o.registrations ?? []) {
      if (!r.timeSlotTemplateId || seen.has(r.registrationId)) continue;
      seen.add(r.registrationId);
      out.set(r.timeSlotTemplateId, (out.get(r.timeSlotTemplateId) ?? 0) + 1);
    }
  return out;
}
