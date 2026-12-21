/** La boîte New Valkyria (JP, brainstorm du 20 déc. 2026) : le kit de la saison, mesuré un mois avant, imprimé à son nom,
 *  monté en boîte puis livré à la maison en main propre. Règles pures : étape de chaque fille, coût d'une boîte. */

export interface BoxInfo {
  shirtSize: string;
  shortSize: string;
  sockSize: string;
  shirtName: string;
  shirtNumber: string;
  address: string;
  note: string;
  ready: boolean;
  deliverOn: string | null;
  videoReceived: boolean;
}

export const EMPTY_BOX: BoxInfo = { shirtSize: "", shortSize: "", sockSize: "", shirtName: "", shirtNumber: "", address: "", note: "", ready: false, deliverOn: null, videoReceived: false };

export type BoxStep = "mesurer" | "nom" | "monter" | "planifier" | "livrer" | "video" | "fait";
export const BOX_STEPS: { id: BoxStep; label: string; todo: string }[] = [
  { id: "mesurer", label: "Mesures", todo: "à mesurer" },
  { id: "nom", label: "Nom et numéro", todo: "nom ou numéro à choisir" },
  { id: "monter", label: "Boîte", todo: "boîte à monter" },
  { id: "planifier", label: "Tournée", todo: "livraison à planifier" },
  { id: "livrer", label: "Livraison", todo: "à livrer" },
  { id: "video", label: "Vidéo", todo: "vidéo de l'ouverture à recevoir" },
  { id: "fait", label: "Terminé", todo: "terminé" }
];

/** La prochaine chose à faire pour cette fille. */
export function boxStep(b: BoxInfo, delivered: boolean): BoxStep {
  if (delivered) return b.videoReceived ? "fait" : "video";
  if (!b.shirtSize || !b.shortSize || !b.sockSize) return "mesurer";
  if (!b.shirtName || !b.shirtNumber) return "nom";
  if (!b.ready) return "monter";
  if (!b.deliverOn || !b.address) return "planifier";
  return "livrer";
}

export function countSteps(rows: { box: BoxInfo; delivered: boolean }[]): Record<BoxStep, number> {
  const out = Object.fromEntries(BOX_STEPS.map((s) => [s.id, 0])) as Record<BoxStep, number>;
  for (const r of rows) out[boxStep(r.box, r.delivered)] += 1;
  return out;
}

/** Combien commander de chaque taille (les filles mesurées seulement). */
export function sizeCounts(rows: { box: BoxInfo }[], field: "shirtSize" | "shortSize" | "sockSize"): { size: string; count: number }[] {
  const m = new Map<string, number>();
  for (const r of rows) if (r.box[field]) m.set(r.box[field].toUpperCase(), (m.get(r.box[field].toUpperCase()) ?? 0) + 1);
  return [...m.entries()].map(([size, count]) => ({ size, count })).sort((a, b) => a.size.localeCompare(b.size, "fr", { numeric: true }));
}

/** Deux filles du même groupe avec le même numéro : à corriger avant l'impression. */
export function duplicateNumbers(rows: { playerName: string; ageLabel: string; box: BoxInfo }[]): string[] {
  const m = new Map<string, string[]>();
  for (const r of rows) if (r.box.shirtNumber) m.set(`${r.ageLabel}|${r.box.shirtNumber}`, [...(m.get(`${r.ageLabel}|${r.box.shirtNumber}`) ?? []), r.playerName]);
  return [...m.entries()].filter(([, names]) => names.length > 1).map(([k, names]) => `n° ${k.split("|")[1]} (${k.split("|")[0]}) : ${names.join(", ")}`);
}

export const BOX_COST_ITEMS = [
  { id: "chandail", label: "Chandail vierge" },
  { id: "impression", label: "Impression du nom et du numéro" },
  { id: "short", label: "Short" },
  { id: "bas", label: "Bas" },
  { id: "cadeau", label: "Cadeau de la saison" },
  { id: "ballon", label: "Ballon" },
  { id: "affiche", label: "Affiche personnalisée" },
  { id: "carte", label: "Carte et mode d'emploi" },
  { id: "boite", label: "Boîte et emballage" },
  { id: "livraison", label: "Livraison (essence et temps, par boîte)" }
] as const;
export type BoxCostId = (typeof BOX_COST_ITEMS)[number]["id"];
export type BoxCosts = Record<BoxCostId, number | null>;

export function normalizeBoxCosts(raw: unknown): BoxCosts {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(BOX_COST_ITEMS.map(({ id }) => [id, typeof r[id] === "number" && Number.isFinite(r[id]) && (r[id] as number) >= 0 ? Math.round(r[id] as number) : null])) as BoxCosts;
}

/** Coût d'une boîte et de toutes ; `missing` = les prix qu'on n'a pas encore (le total est alors un minimum). */
export function boxCost(costs: BoxCosts, girls: number): { unitCents: number; totalCents: number; missing: string[] } {
  const unitCents = BOX_COST_ITEMS.reduce((s, { id }) => s + (costs[id] ?? 0), 0);
  return { unitCents, totalCents: unitCents * girls, missing: BOX_COST_ITEMS.filter(({ id }) => costs[id] === null).map((i) => i.label) };
}
