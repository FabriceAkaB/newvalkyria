import { STRIPE_PERCENT, TARGET_MARGIN, type LaunchInputs, type LaunchResults } from "@/lib/launch-calculator";

/** Les budgets des programmes, additionnés poste par poste (JP, 27 déc. 2026 : « budget terrain, budget ballons, budget coachs »),
 *  d'après ce qu'il a rempli dans ses simulations. Rien n'est deviné : un coût pas écrit reste « à remplir ». Pur, testé. */

export type BudgetKind = "soir" | "camp";
export interface BudgetProgram {
  id: string;
  name: string;
  kind: BudgetKind;
  developing: boolean;
  capacity: number;
  priceCents: number;
  /** null = pas encore écrit. */
  field: { cents: number; hours: number; hourlyCents: number } | null;
  coaches: { cents: number; hours: number; people: number } | null;
  /** Filles que les coachs écrits peuvent encadrer (règle de JP) ; null = pas un programme du soir, ou coachs pas écrits. */
  covers: number | null;
  /** Coûts fixes écrits dans la fiche. */
  equipmentCents: number;
  marketingCents: number;
  otherCents: number;
  includedCents: number;
  /** Par inscrite : articles inclus et autres coûts de la fiche. */
  perSignupCents: number;
}

/** Ratio de JP, 27 déc. 2026, on n'y touche pas : 1 éducateur pour 6 filles ; l'élite (Académie), 3 coachs pour 20. Un bloc dure environ 1 h 30. */
export const PER_COACH = 6;
export const ELITE_PER_COACH = 20 / 3;
const blocksOf = (hours: number) => Math.max(1, Math.round(hours / 1.5));

export function budgetProgram(s: { id: string; name: string; inputs: LaunchInputs; results: LaunchResults }): BudgetProgram {
  const { inputs: i, results: r } = s;
  const fixed = (k: string) => r.fixedLines.find((l) => l.key === k)?.cents ?? 0;
  const pay = r.coachPay.filter((x) => x.hourlyCents > 0);
  const [field, coaches] = [fixed("field"), fixed("coaches")];
  return {
    id: s.id, name: s.name.replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")").trim(), kind: i.format === "camp" ? "camp" : "soir", developing: i.developing, capacity: i.capacity, priceCents: i.priceCents,
    field: field || i.zeroOk.includes("field") ? { cents: field, hours: i.fieldHours ?? r.programHours, hourlyCents: i.fieldMode === "contract" ? 0 : i.fieldHourlyCents } : null,
    coaches: coaches || i.zeroOk.includes("coaches") ? { cents: coaches, hours: pay.reduce((n, x) => n + x.hours, 0), people: pay.length || i.coachCount } : null,
    covers: i.format === "camp" || !pay.length ? null : Math.floor(pay.length * blocksOf(i.hoursPerSession) * (/^acad[ée]mie\b/i.test(s.name.trim()) ? ELITE_PER_COACH : PER_COACH) + 1e-9),
    equipmentCents: fixed("equipment"), marketingCents: fixed("marketing"), otherCents: fixed("insurance") + fixed("other") + fixed("contingency"), includedCents: fixed("included"),
    perSignupCents: r.includedPerSignupCents + r.otherPerSignupCents + (r.welcomeAvgCents ?? 0)
  };
}

export interface BudgetPart {
  id: string;
  name: string;
  /** null = à remplir dans la fiche. */
  cents: number | null;
  detail: string;
}
export interface BudgetRow {
  key: string;
  label: string;
  cents: number;
  /** Programmes dont ce coût n'est pas écrit. */
  missing: number;
  parts: BudgetPart[];
}
const n1 = (x: number) => x.toLocaleString("fr-CA", { maximumFractionDigits: 1 });
const usd = (c: number) => `${(c / 100).toLocaleString("fr-CA", { maximumFractionDigits: 2 })} $`;
export const signupsAt = (p: Pick<BudgetProgram, "capacity">, fill: number) => Math.floor(p.capacity * fill + 1e-9);

/** Un poste par ligne, avec la part de chaque programme. Terrain et coachs d'abord, toujours montrés ; les autres s'ils ont un montant. */
/** `skip` : postes déjà comptés dans les achats de la saison (la trousse remplace les articles des fiches). */
export function addBudgets(list: BudgetProgram[], fill: number, skip: string[] = []): BudgetRow[] {
  const row = (key: string, label: string, f: (p: BudgetProgram) => { cents: number | null; detail: string }): BudgetRow => {
    const parts = list.map((p) => ({ id: p.id, name: p.name, ...f(p) }));
    return { key, label, cents: parts.reduce((n, x) => n + (x.cents ?? 0), 0), missing: parts.filter((x) => x.cents === null).length, parts: parts.filter((x) => x.cents !== 0) };
  };
  const plain = (key: string, label: string, f: (p: BudgetProgram) => number) => row(key, label, (p) => ({ cents: Math.round(f(p)), detail: "" }));
  return [
    row("terrain", "Terrains", (p) => ({ cents: p.field?.cents ?? null, detail: p.field ? (p.field.hourlyCents ? `${n1(p.field.hours)} h à ${usd(p.field.hourlyCents)}` : "contrat") : "à remplir" })),
    row("coachs", "Coachs", (p) => ({ cents: p.coaches?.cents ?? null, detail: p.coaches ? `${p.coaches.people} coach${p.coaches.people > 1 ? "s" : ""}, ${n1(p.coaches.hours)} h en tout` : "à remplir" })),
    plain("materiel", "Matériel écrit dans les fiches", (p) => p.equipmentCents),
    plain("inclus", "Articles inclus, écrits dans les fiches", (p) => p.includedCents + p.perSignupCents * signupsAt(p, fill)),
    plain("pub", "Pub écrite dans les fiches", (p) => p.marketingCents),
    plain("autres", "Assurance et autres coûts des fiches", (p) => p.otherCents),
    plain("frais", "Frais de carte", (p) => p.priceCents * signupsAt(p, fill) * STRIPE_PERCENT)
  ].filter((r) => (r.cents || r.missing) && !skip.includes(r.key));
}

export interface ProgramMargin {
  id: string;
  signups: number;
  salesCents: number;
  leftCents: number;
  /** null = il manque le prix, les places, le terrain ou les coachs. */
  margin: number | null;
  ok: boolean;
  /** Places de la fiche que les coachs écrits ne peuvent pas encadrer ; 0 = le ratio tient. */
  short: number;
}
/** La règle de JP : chaque programme laisse 50 % après ses charges. `kitCents` : la trousse d'une fille, enlevée aussi (pas aux camps). */
export function marginOf(p: BudgetProgram, fill: number, kitCents: number): ProgramMargin {
  const signups = signupsAt(p, fill);
  const salesCents = p.priceCents * signups;
  // La trousse de la saison pas encore chiffrée au complet ne cache jamais un montant plus haut écrit dans la fiche.
  const kit = p.kind === "soir" && kitCents ? Math.max(kitCents, p.perSignupCents) : 0;
  const cost = addBudgets([p], fill, kit ? ["inclus"] : []).reduce((n, r) => n + r.cents, 0) + kit * signups;
  const known = salesCents > 0 && p.field !== null && p.coaches !== null;
  const margin = known ? (salesCents - cost) / salesCents : null;
  const short = p.covers === null ? 0 : Math.max(0, p.capacity - p.covers);
  return { id: p.id, short, signups, salesCents, leftCents: Math.round(salesCents - cost), margin, ok: margin !== null && !short && Math.round(margin * 1000) / 1000 >= TARGET_MARGIN };
}
