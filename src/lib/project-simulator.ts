import { TARGET_MARGIN, dollars, marginLabel, monthlyCents, normalizeInputs, roundMargin, type FillScenario, type GapKey, type LaunchInputs, type LaunchResults } from "@/lib/launch-calculator";

/** Simulateur de projet (JP, 24 déc. 2026 : « je donne le nom, le prix, le nombre que je veux, et le responsable financier
 *  valide les 50 % de marge »). Même fiche et même calcul que Lancer un projet, en version courte (pur). */

/** L'article que le simulateur propose ; tous les autres de la fiche se voient et se changent à côté de lui. */
const KIT = "Trousse";
const OTHER = "Autres coûts";

/** « mensuel » n'existe qu'ici : dans la fiche, c'est un programme avec un nombre de mois (`months`). */
export type SimFormat = "program" | "camp" | "mensuel";
type Item = LaunchInputs["includedItems"][number];
/** Un article remis aux joueuses, compris dans le prix ; les options payantes restent dans la fiche complète. */
export type SimItem = Pick<Item, "label" | "for" | "costCents">;

export interface SimForm {
  name: string;
  season: string;
  format: SimFormat;
  /** Pour tout le programme, pour une semaine de camp ou pour un mois. */
  priceCents: number;
  /** Programme et abonnement : joueuses en tout. */
  players: number;
  sessions: number;
  /** Durée d'une séance ; camp : heures par jour. */
  hours: number;
  weeks: number;
  perWeek: number;
  daysPerWeek: number;
  months: number;
  perMonth: number;
  fieldHourlyCents: number;
  /** Heures écrites à la main dans la fiche ; null = elles suivent les séances. */
  fieldHours: number | null;
  /** Donné par JP : aucun éducateur externe. */
  jpLed: boolean;
  coaches: { name: string; hourlyCents: number; hours: number | null }[];
  items: SimItem[];
  marketingCents: number;
  equipmentCents: number;
  insuranceCents: number;
  otherCents: number;
  /** 1 = lundi … 7 = dimanche. */
  days: number[];
  startTime: string | null;
  endTime: string | null;
  location: string;
}

const isOption = (x: Item) => x.optionPriceCents !== null;
const isOther = (x: LaunchInputs["costLines"][number]) => x.label === OTHER && x.per === "fixe";
const isJp = (name: string) => /^(jp|jean[- ]?paul)\b/i.test(name.trim());

/** Donné par JP : dit dans la fiche, ou une ancienne fiche où il est le seul éducateur, à 0 $. */
export const ledByJp = (i: Pick<LaunchInputs, "jpLed" | "coachLines">) => i.jpLed || (i.coachLines.length > 0 && i.coachLines.every((c) => c.hourlyCents === 0 && isJp(c.name)));
/** JP est sur le terrain : il le donne, ou il est dans la liste des coachs avec d'autres. */
export const jpOnField = (i: Pick<LaunchInputs, "jpLed" | "coachLines">) => ledByJp(i) || i.coachLines.some((c) => isJp(c.name));

export const EMPTY_ITEM: SimItem = { label: KIT, for: "inscrite", costCents: null };
export function formOf(name: string, i: LaunchInputs): SimForm {
  const jpLed = ledByJp(i);
  const coaches = i.coachLines.length ? i.coachLines.map((c) => ({ ...c })) : i.coachHourlyCents > 0 ? Array.from({ length: i.coachCount }, () => ({ name: "", hourlyCents: i.coachHourlyCents, hours: i.coachHours })) : [];
  return {
    name,
    season: i.season,
    format: i.format === "camp" ? "camp" : i.months > 0 ? "mensuel" : "program",
    priceCents: monthlyCents(i),
    players: i.capacity,
    sessions: i.sessions,
    hours: i.hoursPerSession,
    weeks: i.weeks,
    perWeek: i.perWeek,
    daysPerWeek: i.daysPerWeek,
    months: i.months,
    perMonth: i.months > 0 ? Math.round((i.sessions / i.months) * 100) / 100 : 0,
    fieldHourlyCents: i.fieldHourlyCents,
    fieldHours: i.fieldHours,
    jpLed,
    coaches: jpLed ? [] : coaches,
    items: i.includedItems.filter((x) => !isOption(x)).map(({ label, for: who, costCents }) => ({ label, for: who, costCents })),
    marketingCents: i.marketingCents,
    equipmentCents: i.equipmentCents,
    insuranceCents: i.insuranceCents,
    otherCents: i.costLines.find(isOther)?.cents ?? 0,
    days: i.days,
    startTime: i.startTime,
    endTime: i.endTime,
    location: i.location
  };
}

/** La fiche complète avec les chiffres du simulateur : dates, options payantes et financement déjà notés ne bougent pas. */
export function inputsOf(f: SimForm, base: LaunchInputs, simulation: boolean): LaunchInputs {
  const camp = f.format === "camp";
  const months = f.format === "mensuel" ? Math.max(1, f.months) : 0;
  // Un article vide que JP n'a jamais écrit ne devient pas un article « prix à trouver ».
  const kept = f.items.filter((x) => (x.costCents ?? 0) > 0 || base.includedItems.some((y) => !isOption(y) && y.label === x.label && y.for === x.for));
  return normalizeInputs({
    ...base,
    developing: simulation,
    season: f.season,
    format: camp ? "camp" : "program",
    priceCents: months ? f.priceCents * months : f.priceCents,
    months,
    // Un paiement par mois : les frais fixes de Stripe reviennent chaque mois.
    paymentsPerFamily: months || (base.months > 0 ? 1 : base.paymentsPerFamily),
    capacity: camp ? f.weeks * f.perWeek : f.players,
    sessions: camp ? f.weeks * f.daysPerWeek : months ? Math.round(f.perMonth * months) : f.sessions,
    hoursPerSession: f.hours,
    weeks: f.weeks,
    perWeek: f.perWeek,
    daysPerWeek: f.daysPerWeek,
    fieldHourlyCents: f.fieldHourlyCents,
    fieldHours: f.fieldHours,
    coachCount: 0,
    coachHours: null,
    coachHourlyCents: 0,
    jpLed: f.jpLed,
    coachLines: f.jpLed ? [] : f.coaches,
    coachBudgetCents: f.jpLed ? 0 : base.coachBudgetCents,
    zeroOk: f.jpLed ? [...new Set([...base.zeroOk, "coaches" as const])] : base.jpLed ? base.zeroOk.filter((k) => k !== "coaches") : base.zeroOk,
    marketingCents: f.marketingCents,
    equipmentCents: f.equipmentCents,
    insuranceCents: f.insuranceCents,
    includedItems: [...kept.map((x) => ({ ...x, optionPriceCents: null, optionShare: 0 })), ...base.includedItems.filter(isOption)],
    costLines: [...base.costLines.filter((x) => !isOther(x)), ...(f.otherCents > 0 ? [{ label: OTHER, cents: f.otherCents, per: "fixe" as const }] : [])],
    days: f.days,
    startTime: f.startTime,
    endTime: f.endTime,
    location: f.location
  });
}

const split = (total: number, by: number) => (by > 0 ? (total % by === 0 ? total / by : Math.max(1, Math.round(total / by))) : 0);
/** Change de type sans perdre les chiffres : 30 séances et 288 places deviennent 6 semaines de 5 jours et 48 places. */
export function switchFormat(f: SimForm, to: SimFormat): SimForm {
  if (to === f.format) return f;
  const p: SimForm = f.format === "camp" ? { ...f, format: "program", players: f.weeks * f.perWeek, sessions: Math.round(f.weeks * f.daysPerWeek) } : f.format === "mensuel" ? { ...f, format: "program", priceCents: f.priceCents * Math.max(1, f.months), sessions: Math.round(f.perMonth * Math.max(1, f.months)) } : f;
  if (to === "program") return p;
  if (to === "camp") {
    const daysPerWeek = p.daysPerWeek || 5;
    const weeks = split(p.sessions, daysPerWeek);
    return { ...p, format: to, daysPerWeek, weeks: weeks || p.weeks, perWeek: weeks && p.players ? Math.ceil(p.players / weeks) : p.perWeek };
  }
  const months = p.months || 4;
  return { ...p, format: to, months, priceCents: Math.round(p.priceCents / months), perMonth: Math.round((p.sessions / months) * 100) / 100 };
}

/** Ce qu'une joueuse coûte en articles : à chacune, et ce qu'une nouvelle reçoit de plus. Un camp partage « chaque enfant » sur ses semaines. */
export function perGirl(items: SimItem[], weeksPerChild = 1): { each: number; newcomer: number; group: number } {
  const sum = (who: Item["for"]) => items.filter((x) => x.for === who).reduce((n, x) => n + (x.costCents ?? 0), 0);
  return { each: sum("inscrite") + Math.round(sum("enfant") / Math.max(1, weeksPerChild)), newcomer: sum("nouvelle"), group: sum("groupe") };
}
const looksKit = (x: SimItem) => x.for === "inscrite" && /\b(trousse|kit)\b/i.test(x.label);
/** Deux lignes qui ressemblent à la même trousse : elles comptent toutes les deux, on le dit. */
export const doubleKit = (items: SimItem[]) => {
  const l = items.filter((x) => looksKit(x) && (x.costCents ?? 0) > 0);
  return l.length > 1 ? l : null;
};
/** Une seule ligne « Trousse », au même total : aucun montant ne bouge. */
export function mergeKits(items: SimItem[]): SimItem[] {
  const l = doubleKit(items);
  if (!l) return items;
  const one: SimItem = { label: KIT, for: "inscrite", costCents: l.reduce((n, x) => n + (x.costCents ?? 0), 0) };
  return items.flatMap((x) => (x === l[0] ? [one] : l.includes(x) ? [] : [x]));
}

/** Coûts de la fiche détaillée que le simulateur compte sans les montrer comme champs. */
export function hiddenCosts(i: LaunchInputs): string[] {
  return [
    ...i.costLines.filter((x) => !isOther(x) && x.cents > 0).map((x) => `${x.label} (${dollars(x.cents)}${x.per === "seance" ? " par séance" : x.per === "inscrite" ? " par inscrite" : ""})`),
    ...(i.fieldMode === "contract" && i.fieldContractCents > 0 ? [`Contrat de terrain (${dollars(i.fieldContractCents)})`] : [])
  ];
}

export const FILL_ROWS: FillScenario["key"][] = ["pessimistic", "method", "full"];
const COST_WORDS: Partial<Record<GapKey, string>> = { field: "le terrain", coaches: "les coachs", insurance: "l'assurance", marketing: "la pub" };

export interface OfficerVerdict {
  /** null = pas assez de chiffres. */
  ok: boolean | null;
  title: string;
  detail: string;
  /** Façons d'arriver à 50 %, chacune suffit seule. */
  fixes: string[];
  /** Coûts encore vides : la vraie marge sera plus basse. */
  missing: string[];
}

/** La réponse du responsable financier : la règle des 50 % se vérifie avec 70 % des places remplies. */
export function officerVerdict(r: LaunchResults, months = 0): OfficerVerdict {
  const missing = r.gaps.flatMap((g) => COST_WORDS[g] ?? []);
  if (!r.ready || r.margin70 === null) {
    return { ok: null, title: "Il me manque des chiffres", detail: r.missing === "costs" ? "Entre au moins un coût : le terrain ou un coach." : "Entre le prix et le nombre de joueuses.", fixes: [], missing };
  }
  const at = r.scenarios.find((s) => s.key === "pessimistic")!;
  const full = r.scenarios.find((s) => s.key === "full")!;
  const detail = `Avec ${at.count} inscriptions (70 % des places), il te reste ${dollars(at.profitCents)}, soit ${marginLabel(r.margin70)} de marge.`;
  if (roundMargin(r.margin70) >= TARGET_MARGIN) return { ok: true, title: "Validé : la marge de 50 % est respectée", detail, fixes: [], missing };
  // Ce qu'il faut couper pour que le profit fasse la moitié des revenus, aux mêmes inscriptions.
  const cut = Math.ceil(at.costCents - at.revenueCents * (1 - TARGET_MARGIN));
  const fixes = [
    r.goPriceCents !== null ? months ? `Monter le prix à ${dollars(r.goPriceCents / months, true)} par mois` : `Monter le prix à ${dollars(r.goPriceCents, true)}` : null,
    r.marginCount !== null && r.marginCount <= full.count ? `Avoir ${r.marginCount} inscriptions au lieu de ${at.count}` : null,
    cut > 0 && cut < at.costCents ? `Couper ${dollars(cut, true)} dans les coûts` : null
  ].filter((x): x is string => x !== null);
  return { ok: false, title: "Pas validé : sous les 50 % de marge", detail, fixes, missing };
}

