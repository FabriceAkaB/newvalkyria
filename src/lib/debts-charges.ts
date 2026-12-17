/** Dettes, charges et revenus de JP, perso et entreprise, rangés séparément (JP, appel du 16 déc. 2026 : « une vue
 *  d'ensemble de mes finances, personnelles et de l'entreprise, séparées ; je vais envoyer mes dettes et charges »).
 *  Règles pures. Gardé dans `app_settings` « dettes_charges » (admin seulement). Jamais de faux chiffre : un montant
 *  inconnu reste null et s'affiche « — » ; un total ne compte que les montants connus et dit combien manquent.
 *  Les deux côtés ne se mélangent jamais : chaque total est calculé pour un seul côté. */

export type MoneySide = "perso" | "entreprise";
export type MoneyKind = "dette" | "charge" | "revenu";

export const SIDES: { key: MoneySide; label: string; hint: string }[] = [
  { key: "perso", label: "Perso (JP)", hint: "Ton argent à toi : prêt auto, carte, loyer ou hypothèque, téléphone, ton salaire ou tes dividendes." },
  { key: "entreprise", label: "Entreprise (New Valkyria)", hint: "L'argent de l'académie : marge de crédit, prêt, carte de l'entreprise, abonnements, assurance, comptable." }
];

export const KINDS: { key: MoneyKind; label: string; plural: string; hint: string }[] = [
  { key: "dette", label: "Dette", plural: "Dettes", hint: "Ce qui reste à rembourser (solde) et le paiement par mois." },
  { key: "charge", label: "Charge", plural: "Charges", hint: "Ce qui revient chaque mois ou chaque année (loyer, abonnement, assurance)." },
  { key: "revenu", label: "Revenu", plural: "Revenus", hint: "Ce qui entre chaque mois de façon régulière (perso : ton salaire ou tes dividendes)." }
];

export type Frequency = "mensuel" | "annuel" | "hebdo" | "aux-2-semaines" | "unique";
export const FREQUENCIES: { key: Frequency; label: string; perMonth: number }[] = [
  { key: "mensuel", label: "par mois", perMonth: 1 },
  { key: "aux-2-semaines", label: "aux 2 semaines", perMonth: 26 / 12 },
  { key: "hebdo", label: "par semaine", perMonth: 52 / 12 },
  { key: "annuel", label: "par année", perMonth: 1 / 12 },
  { key: "unique", label: "une seule fois", perMonth: 0 }
];

export interface MoneyItem {
  id: string;
  side: MoneySide;
  kind: MoneyKind;
  label: string;
  /** À qui (banque, créancier, fournisseur) ou de qui. */
  who: string;
  /** Dette : solde restant. null = pas encore donné. */
  balanceCents: number | null;
  /** Paiement (ou revenu) à chaque échéance. null = pas encore donné. */
  amountCents: number | null;
  frequency: Frequency;
  /** Taux d'intérêt annuel en %, null = inconnu. */
  ratePct: number | null;
  /** Jour du mois du prélèvement (1 à 31), null = inconnu. */
  dueDay: number | null;
  /** Date de fin (dernier paiement, renouvellement), null = aucune ou inconnue. */
  endDate: string | null;
  note: string;
  updatedAt: string;
}

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const cents = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 ? Math.min(n, 100_000_000_000) : null;
};
const iso = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export function normalizeItem(raw: unknown, now = new Date().toISOString()): MoneyItem | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const label = str(r.label, 120);
  if (!label) return null;
  const side: MoneySide | null = r.side === "entreprise" || r.side === "perso" ? r.side : null;
  if (!side) return null;
  const kind: MoneyKind = KINDS.some((k) => k.key === r.kind) ? (r.kind as MoneyKind) : "charge";
  const rate = r.ratePct === null || r.ratePct === undefined || r.ratePct === "" ? null : Number(r.ratePct);
  const day = r.dueDay === null || r.dueDay === undefined || r.dueDay === "" ? null : Math.round(Number(r.dueDay));
  return {
    id: str(r.id, 40) || `m${Math.random().toString(36).slice(2, 10)}`,
    side,
    kind,
    label,
    who: str(r.who, 120),
    balanceCents: kind === "dette" ? cents(r.balanceCents) : null,
    amountCents: cents(r.amountCents),
    frequency: FREQUENCIES.some((f) => f.key === r.frequency) ? (r.frequency as Frequency) : "mensuel",
    ratePct: rate !== null && Number.isFinite(rate) && rate >= 0 && rate <= 100 ? Math.round(rate * 100) / 100 : null,
    dueDay: day !== null && Number.isFinite(day) && day >= 1 && day <= 31 ? day : null,
    endDate: iso(r.endDate),
    note: str(r.note, 500),
    updatedAt: str(r.updatedAt, 40) || now
  };
}

export function normalizeItems(raw: unknown): MoneyItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: MoneyItem[] = [];
  for (const r of raw.slice(0, 500)) {
    const item = normalizeItem(r);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

/** Ajoute ou remplace une ligne (par son id). */
export function upsertItem(list: MoneyItem[], raw: unknown, now = new Date().toISOString()): MoneyItem[] {
  const item = normalizeItem({ ...(raw as object), updatedAt: now }, now);
  if (!item) throw new Error("Donne au moins un nom et un côté (perso ou entreprise).");
  return list.some((i) => i.id === item.id) ? list.map((i) => (i.id === item.id ? item : i)) : [...list, item];
}

/** Montant ramené au mois (null si inconnu ; « une seule fois » = 0 par mois). */
export function monthlyOf(item: Pick<MoneyItem, "amountCents" | "frequency">): number | null {
  if (item.amountCents === null) return null;
  const f = FREQUENCIES.find((x) => x.key === item.frequency) ?? FREQUENCIES[0];
  return Math.round(item.amountCents * f.perMonth);
}

export interface SideSummary {
  side: MoneySide;
  lines: number;
  /** Solde total des dettes connues ; null s'il n'y a aucune dette connue. */
  debtCents: number | null;
  /** Sorties par mois (paiements des dettes + charges) ; null si aucune n'est connue. */
  outPerMonthCents: number | null;
  /** Revenus réguliers par mois ; null si aucun n'est connu. */
  inPerMonthCents: number | null;
  /** Revenus − sorties par mois ; null tant qu'un des deux manque. */
  leftPerMonthCents: number | null;
  /** Lignes dont un montant manque. */
  missing: number;
  /** La dette au taux le plus haut (à rembourser d'abord). */
  costliest: { label: string; ratePct: number } | null;
}

const sumKnown = (vals: (number | null)[]) => (vals.some((v) => v !== null) ? vals.reduce<number>((s, v) => s + (v ?? 0), 0) : null);

/** Résumé d'UN côté : la liste est filtrée sur ce côté avant tout calcul (jamais de mélange). */
export function summarizeSide(all: MoneyItem[], side: MoneySide, extraOutPerMonthCents = 0): SideSummary {
  const list = all.filter((i) => i.side === side);
  const debts = list.filter((i) => i.kind === "dette");
  const outs = list.filter((i) => i.kind !== "revenu");
  const ins = list.filter((i) => i.kind === "revenu");
  const outKnown = sumKnown(outs.map(monthlyOf));
  const outPerMonthCents = outKnown === null && !extraOutPerMonthCents ? null : (outKnown ?? 0) + extraOutPerMonthCents;
  const inPerMonthCents = sumKnown(ins.map(monthlyOf));
  const costly = debts.filter((d) => d.ratePct !== null).sort((a, b) => (b.ratePct ?? 0) - (a.ratePct ?? 0))[0];
  return {
    side,
    lines: list.length,
    debtCents: sumKnown(debts.map((d) => d.balanceCents)),
    outPerMonthCents,
    inPerMonthCents,
    leftPerMonthCents: outPerMonthCents === null || inPerMonthCents === null ? null : inPerMonthCents - outPerMonthCents,
    missing: list.filter((i) => i.amountCents === null || (i.kind === "dette" && i.balanceCents === null)).length,
    costliest: costly ? { label: costly.label, ratePct: costly.ratePct ?? 0 } : null
  };
}

/** Charges récurrentes déjà entrées dans Revenus → dépenses (entreprise), ramenées au mois. */
export function recurringExpensesPerMonth(rows: { amount_cents: number; is_recurring: boolean; recurrence_end_date: string | null }[], today: string): number {
  return rows.filter((r) => r.is_recurring && (!r.recurrence_end_date || String(r.recurrence_end_date).slice(0, 10) >= today)).reduce((s, r) => s + (Number(r.amount_cents) || 0), 0);
}

/** La tâche de JP tant que rien n'est noté. */
export const DEBTS_TASK_REF = "finances:dettes-charges";
export const DEBTS_TASK_TITLE = "Envoyer la liste des dettes et charges (perso et entreprise)";
