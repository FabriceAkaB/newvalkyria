/** Maillot de la saison (JP, 4 déc. 2026, « hyper important ») : chaque fille inscrite reçoit un maillot de l'Académie
 *  à chaque saison, offert, jamais facturé aux parents. Une couleur l'été, une autre l'hiver : elle finit l'année avec
 *  deux maillots de l'Académie. Le maillot est le chandail du kit d'inscription (chandail + short + bas).
 *  Règles pures : réglages, saison d'une inscription, libellé du maillot, commandes à passer et leur tâche. */

export type JerseySeason = "ete" | "hiver";

export const JERSEY_RULE =
  "Chaque fille inscrite reçoit un maillot de l’Académie à chaque saison, offert, jamais facturé aux parents : une couleur l’été, une autre l’hiver. Elle finit l’année avec deux maillots de l’Académie.";

export const JERSEY_SEASONS: { kind: JerseySeason; label: string; name: string }[] = [
  { kind: "ete", label: "Été", name: "Maillot d’été" },
  { kind: "hiver", label: "Automne / Hiver", name: "Maillot d’hiver" }
];

export interface JerseySettings {
  /** Couleur du maillot de chaque saison (« bleu royal », « noir ») ; vide = à choisir. */
  colors: Record<JerseySeason, string>;
  /** Couleur des vêtements des coachs chaque saison (JP, 20 déc. 2026) ; vide = à choisir. */
  coachColors: Record<JerseySeason, string>;
  /** Coût d'un maillot pour l'académie (null = à préciser). */
  unitCostCents: number | null;
  /** Date limite pour commander chaque année, « MM-JJ » (ex. « 04-15 » = 15 avril). */
  orderBy: Record<JerseySeason, string>;
}

/** L'été commence en mai-juin, l'automne en septembre : de quoi recevoir des maillots faits sur mesure. */
export const DEFAULT_JERSEY_SETTINGS: JerseySettings = {
  colors: { ete: "", hiver: "" },
  coachColors: { ete: "", hiver: "" },
  unitCostCents: null,
  orderBy: { ete: "04-15", hiver: "07-15" }
};

/** La tâche « commander les maillots » apparaît dans la journée de JP ce nombre de jours avant la date limite. */
export const JERSEY_TASK_LEAD_DAYS = 45;
/** Marge commandée en plus du nombre de filles de la saison (nouvelles inscriptions, tailles). */
export const JERSEY_MARGIN = 0.1;

const MONTH_DAY = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isMonthDay(v: unknown): v is string {
  if (typeof v !== "string" || !MONTH_DAY.test(v)) return false;
  const [m, d] = v.split("-").map(Number);
  return d <= DAYS_IN_MONTH[m - 1];
}

const cleanColor = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 40) : "");

export function normalizeJerseySettings(raw: unknown): JerseySettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const colors = (r.colors && typeof r.colors === "object" ? r.colors : {}) as Record<string, unknown>;
  const coach = (r.coachColors && typeof r.coachColors === "object" ? r.coachColors : {}) as Record<string, unknown>;
  const orderBy = (r.orderBy && typeof r.orderBy === "object" ? r.orderBy : {}) as Record<string, unknown>;
  const cost = typeof r.unitCostCents === "number" && Number.isFinite(r.unitCostCents) && r.unitCostCents >= 0 ? Math.round(r.unitCostCents) : null;
  return {
    colors: { ete: cleanColor(colors.ete), hiver: cleanColor(colors.hiver) },
    coachColors: { ete: cleanColor(coach.ete), hiver: cleanColor(coach.hiver) },
    unitCostCents: cost,
    orderBy: {
      ete: isMonthDay(orderBy.ete) ? orderBy.ete : DEFAULT_JERSEY_SETTINGS.orderBy.ete,
      hiver: isMonthDay(orderBy.hiver) ? orderBy.hiver : DEFAULT_JERSEY_SETTINGS.orderBy.hiver
    }
  };
}

/** Saison du maillot d'une saison du site : « ete-2026 », « Saison Été 2026 » = été ; tout le reste (automne, hiver) = hiver. */
export function jerseySeasonOf(seasonKey: string, label = ""): JerseySeason {
  return /(^|[^a-z])(ete|été|summer)([^a-z]|$)/i.test(`${seasonKey} ${label}`.normalize("NFC")) ? "ete" : "hiver";
}

export const jerseyName = (kind: JerseySeason) => JERSEY_SEASONS.find((s) => s.kind === kind)!.name;

/** « Maillot d'été bleu royal », ou « Maillot d'été (couleur à choisir) ». Une saison terminée garde « Chandail » :
 *  les couleurs réglées sont celles d'aujourd'hui et ne doivent pas réécrire ce qui a été remis avant. */
export function jerseyLabel(kind: JerseySeason, s: JerseySettings, opts: { ended?: boolean } = {}): string {
  if (opts.ended) return "Chandail";
  const color = s.colors[kind];
  return color ? `${jerseyName(kind)} ${color}` : `${jerseyName(kind)} (couleur à choisir)`;
}

/** Saison terminée : sa date de fin est passée. Sans date de fin, on ne peut pas le dire (fausse). */
export const jerseySeasonEnded = (endsOn: string | null | undefined, today: string) => Boolean(endsOn) && String(endsOn).slice(0, 10) < today;

/** Le nombre de maillots à commander : les filles de la saison + la marge, arrondi à la dizaine supérieure. */
export function jerseyOrderQuantity(girls: number): number {
  if (girls <= 0) return 0;
  return Math.ceil(Math.round(girls * (1 + JERSEY_MARGIN) * 100) / 1000) * 10;
}

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export interface JerseyOrder {
  kind: JerseySeason;
  /** « Été 2027 », « Automne / Hiver 2027-2028 ». */
  seasonLabel: string;
  /** Date limite pour commander. */
  orderBy: string;
  /** La tâche apparaît dans la journée de JP à partir de cette date. */
  taskFrom: string;
  /** Référence de la tâche : une par saison et par année, jamais recréée une fois cochée. */
  ref: string;
}

/** Dernier mois où une commande sert encore la saison de la même année : l'été commence en juin, l'automne en
 *  septembre. Une commande passée après (ex. un 15 décembre) sert la saison de l'année suivante. */
const LAST_ORDER_MONTH: Record<JerseySeason, number> = { ete: 6, hiver: 9 };

/** Année de la saison servie par une commande à cette date (« 2026-12-15 » d'été = été 2027). */
export function jerseySeasonYear(kind: JerseySeason, orderBy: string): number {
  const y = Number(orderBy.slice(0, 4));
  return Number(orderBy.slice(5, 7)) > LAST_ORDER_MONTH[kind] ? y + 1 : y;
}

/** Les prochaines commandes de maillots (une par saison) : la date limite de cette année si elle n'est pas passée,
 *  sinon celle de l'an prochain. Le libellé et la référence suivent la saison servie, pas l'année de la commande :
 *  déplacer la date ne recrée jamais la tâche d'une saison déjà commandée. Triées par date. */
export function upcomingJerseyOrders(today: string, s: JerseySettings): JerseyOrder[] {
  const year = Number(today.slice(0, 4));
  return JERSEY_SEASONS.map(({ kind }) => {
    const y = `${year}-${s.orderBy[kind]}` >= today ? year : year + 1;
    const orderBy = `${y}-${s.orderBy[kind]}`;
    const sy = jerseySeasonYear(kind, orderBy);
    // La commande d'hiver sert la saison qui commence à l'automne et finit au printemps suivant.
    const seasonLabel = kind === "ete" ? `Été ${sy}` : `Automne / Hiver ${sy}-${sy + 1}`;
    return { kind, seasonLabel, orderBy, taskFrom: addDays(orderBy, -JERSEY_TASK_LEAD_DAYS), ref: `maillots:${kind}:${sy}` };
  }).sort((a, b) => a.orderBy.localeCompare(b.orderBy));
}

/** La tâche de JP pour une commande, ou null si ce n'est pas encore le moment. */
export function jerseyOrderTask(order: JerseyOrder, s: JerseySettings, girls: number, today: string): { title: string; details: string; due: string } | null {
  if (today < order.taskFrom) return null;
  const color = s.colors[order.kind];
  const qty = jerseyOrderQuantity(girls);
  const lines = [
    JERSEY_RULE,
    `Couleur : ${color || "à choisir (dans Inventaire du matériel), différente de l’autre saison"}.`,
    qty ? `Quantité : environ ${qty} maillots (${girls} filles inscrites cette saison, plus ${Math.round(JERSEY_MARGIN * 100)} % pour les nouvelles et les tailles).` : "Quantité : selon les inscriptions.",
    s.unitCostCents !== null && qty ? `Coût prévu : environ ${Math.round((qty * s.unitCostCents) / 100).toLocaleString("fr-CA")} $, payé par l’académie.` : null,
    "Remise : chaque maillot est coché dans Uniformes > Kit d’inscription."
  ].filter(Boolean);
  return {
    title: `Commander les maillots de la saison ${order.seasonLabel}${color ? ` (${color})` : ""}${qty ? ` : environ ${qty}` : ""}`,
    details: lines.join("\n"),
    due: order.orderBy
  };
}
