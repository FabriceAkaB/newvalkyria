import { TARGET_MARGIN, dollars, marginLabel, normalizeInputs, roundMargin, type FillScenario, type GapKey, type LaunchInputs, type LaunchResults } from "@/lib/launch-calculator";

/** Simulateur de projet (JP, 24 déc. 2026 : « je donne le nom, le prix, le nombre que je veux, et le responsable financier
 *  valide les 50 % de marge »). Même fiche et même calcul que Lancer un projet, en version courte (pur). */

/** Le coût que le simulateur change ; les autres articles et coûts de la fiche restent tels quels. */
const KIT = "Trousse";
const OTHER = "Autres coûts";

export interface SimForm {
  name: string;
  season: string;
  format: LaunchInputs["format"];
  priceCents: number;
  /** Programme : joueuses en tout. */
  players: number;
  sessions: number;
  hours: number;
  weeks: number;
  perWeek: number;
  fieldHourlyCents: number;
  coaches: { name: string; hourlyCents: number; hours: number | null }[];
  kitCents: number;
  marketingCents: number;
  equipmentCents: number;
  insuranceCents: number;
  otherCents: number;
}

const isKit = (x: LaunchInputs["includedItems"][number]) => x.label === KIT && x.for === "inscrite" && x.optionPriceCents === null;
const isOther = (x: LaunchInputs["costLines"][number]) => x.label === OTHER && x.per === "fixe";

export function formOf(name: string, i: LaunchInputs): SimForm {
  const coaches = i.coachLines.length ? i.coachLines.map((c) => ({ ...c })) : i.coachHourlyCents > 0 ? Array.from({ length: i.coachCount }, () => ({ name: "", hourlyCents: i.coachHourlyCents, hours: i.coachHours })) : [];
  return {
    name,
    season: i.season,
    format: i.format,
    priceCents: i.priceCents,
    players: i.capacity,
    sessions: i.sessions,
    hours: i.hoursPerSession,
    weeks: i.weeks,
    perWeek: i.perWeek,
    fieldHourlyCents: i.fieldHourlyCents,
    coaches,
    kitCents: i.includedItems.find(isKit)?.costCents ?? 0,
    marketingCents: i.marketingCents,
    equipmentCents: i.equipmentCents,
    insuranceCents: i.insuranceCents,
    otherCents: i.costLines.find(isOther)?.cents ?? 0
  };
}

/** La fiche complète avec les chiffres du simulateur : lieu, dates, articles et financement déjà notés ne bougent pas. */
export function inputsOf(f: SimForm, base: LaunchInputs, simulation: boolean): LaunchInputs {
  const camp = f.format === "camp";
  return normalizeInputs({
    ...base,
    developing: simulation,
    season: f.season,
    format: f.format,
    priceCents: f.priceCents,
    capacity: camp ? f.weeks * f.perWeek : f.players,
    sessions: camp ? f.weeks * base.daysPerWeek : f.sessions,
    hoursPerSession: f.hours,
    weeks: f.weeks,
    perWeek: f.perWeek,
    fieldHourlyCents: f.fieldHourlyCents,
    coachCount: 0,
    coachHours: null,
    coachHourlyCents: 0,
    coachLines: f.coaches,
    marketingCents: f.marketingCents,
    equipmentCents: f.equipmentCents,
    insuranceCents: f.insuranceCents,
    includedItems: [...base.includedItems.filter((x) => !isKit(x)), ...(f.kitCents > 0 ? [{ label: KIT, for: "inscrite" as const, costCents: f.kitCents, optionPriceCents: null, optionShare: 0 }] : [])],
    costLines: [...base.costLines.filter((x) => !isOther(x)), ...(f.otherCents > 0 ? [{ label: OTHER, cents: f.otherCents, per: "fixe" as const }] : [])]
  });
}

/** Coûts déjà dans la fiche détaillée, que le simulateur compte sans les montrer comme champs. */
export function hiddenCosts(i: LaunchInputs): string[] {
  return [
    ...i.includedItems.filter((x) => !isKit(x) && x.optionPriceCents === null && (x.costCents ?? 0) > 0).map((x) => `${x.label} (${dollars(x.costCents ?? 0)})`),
    ...i.costLines.filter((x) => !isOther(x) && x.cents > 0).map((x) => `${x.label} (${dollars(x.cents)})`),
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
export function officerVerdict(r: LaunchResults): OfficerVerdict {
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
    r.goPriceCents !== null ? `Monter le prix à ${dollars(r.goPriceCents, true)}` : null,
    r.marginCount !== null && r.marginCount <= full.count ? `Avoir ${r.marginCount} inscriptions au lieu de ${at.count}` : null,
    cut > 0 && cut < at.costCents ? `Couper ${dollars(cut, true)} dans les coûts` : null
  ].filter((x): x is string => x !== null);
  return { ok: false, title: "Pas validé : sous les 50 % de marge", detail, fixes, missing };
}

