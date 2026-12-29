import { SMALL_SUPPLIER_CENTS } from "@/lib/finance-officer";
import { addMonths } from "@/lib/launch-cash";
import { dollars } from "@/lib/launch-calculator";

/** Le dossier financier, la boussole de JP (25 déc. 2026 : « dis-moi ce qui manque pour que ce soit crédible, et code-le »).
 *  Il se lit comme une banque ou un comptable le ferait : l'argent vraiment là, ce qu'on doit pour de vrai, ce qui n'est
 *  écrit nulle part, ce qui arrive si ça va mal, et le prévu contre le réel. Pur, testé. Une estimation est toujours dite. */

export type Solidity = "solide" | "moyen" | "manque";
export interface FileCheck {
  key: string;
  label: string;
  state: Solidity;
  /** Ce que le site voit, en chiffres. */
  fact: string;
  /** Pourquoi ça compte. */
  why: string;
  action: { label: string; href: string } | null;
  /** JP le confirme lui-même (le site ne peut pas le voir). */
  manual?: boolean;
}

/* ── L'argent vraiment là ──────────────────────────────────── */

export interface PositionInput {
  bank: { cents: number; on: string } | null;
  incomingCents: number;
  /** Réserve gardée par Stripe. */
  heldCents?: number;
  billsCents: number;
  payrollCents: number;
  taxCents: number;
  /** Mois où JP prévoit payer la TPS et la TVQ (sa fin d'année fiscale), ex. « 2027-04 ». */
  taxPayMonth?: string | null;
  employerCents: number;
  debtsCents: number;
}
export interface PositionLine {
  label: string;
  cents: number;
  estimate?: string;
}
const MONTHS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
/** « 2027-04 » → « avril 2027 ». */
export const monthLabel = (m: string): string => `${MONTHS_FR[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
/** Ce qui resterait si tout se réglait aujourd'hui ; null = le solde en banque n'est pas noté. */
export function position(p: PositionInput): { lines: PositionLine[]; totalCents: number | null } {
  const lines: PositionLine[] = [
    { label: "Versements des familles à recevoir", cents: p.incomingCents },
    ...(p.heldCents ? [{ label: "Gardé en réserve par Stripe, à recevoir", cents: p.heldCents }] : []),
    { label: "Factures à payer", cents: -p.billsCents },
    { label: "Paie des coachs à verser", cents: -p.payrollCents },
    ...(p.debtsCents ? [{ label: "Dettes de l'entreprise", cents: -p.debtsCents }] : []),
    ...(p.taxCents ? [{ label: "TPS et TVQ peut-être dues", cents: -p.taxCents, estimate: `${p.taxPayMonth ? `à payer en ${monthLabel(p.taxPayMonth)}, montant ` : ""}à confirmer avec ton comptable` }] : []),
    ...(p.employerCents ? [{ label: "Charges sur la paie des coachs", cents: -p.employerCents, estimate: "à confirmer avec ton comptable" }] : [])
  ];
  return { lines, totalCents: p.bank ? p.bank.cents + lines.reduce((s, l) => s + l.cents, 0) : null };
}

/** Taxes comprises dans des ventes déjà encaissées. Règle officielle (lue le 27 déc. 2026) : 30 000 $ dépassés dans un seul trimestre =
 *  dès la vente qui dépasse, donc on compte ce trimestre au-delà de 30 000 $ ; dépassés sur quatre trimestres = un mois après le trimestre. */
export function hiddenTax(months: { month: string; revenueCents: number }[], firstOver: string | null, registered: boolean, today: string, rate: number): { cents: number; from: string } | null {
  const m = firstOver?.match(/^(\d{4})-T([1-4])$/);
  if (!m || registered) return null;
  const last = `${m[1]}-${String(Number(m[2]) * 3).padStart(2, "0")}`;
  const past = months.filter((x) => x.month <= today.slice(0, 7)).sort((a, b) => a.month.localeCompare(b.month));
  const sum = (l: typeof past) => l.reduce((s, x) => s + x.revenueCents, 0);
  const quarter = past.filter((x) => x.month >= addMonths(last, -2) && x.month <= last);
  const alone = sum(quarter) > SMALL_SUPPLIER_CENTS;
  const crossed = quarter.find((_, i) => sum(quarter.slice(0, i + 1)) > SMALL_SUPPLIER_CENTS);
  const from = alone && crossed ? crossed.month : addMonths(last, 2);
  const sales = alone ? sum(quarter) - SMALL_SUPPLIER_CENTS + sum(past.filter((x) => x.month > last)) : sum(past.filter((x) => x.month >= from));
  return { cents: Math.round((sales * rate) / (1 + rate)), from };
}

/* ── Les dépenses qui n'existent nulle part ────────────────── */

const EXPECTED: [string, RegExp][] = [
  ["Uniformes et chandails", /uniforme|chandail|maillot/i],
  ["Frais de Stripe", /stripe|frais de carte/i],
  ["Publicité", /\bpub|publicit|meta|facebook|google ads/i],
  ["Logiciels (Veo, MonClubSportif, Vercel, Claude…)", /veo|monclubsportif|vercel|supabase|claude|logiciel|canva|abonnement/i],
  ["Essence et transport", /essence|transport|kilom/i],
  ["Remboursements aux familles", /remboursement/i],
  ["L'argent que tu as pris pour toi", /(paie|salaire|retrait|virement).*(jean-paul|\bjp\b)|retrait|dividende/i]
];
export const missingCosts = (labels: string[]): string[] => EXPECTED.filter(([, re]) => !labels.some((l) => !/éducateur|coach/i.test(l) && re.test(l))).map(([name]) => name);

/* ── Les vérifications ─────────────────────────────────────── */

export interface CheckInput {
  today: string;
  bank: { cents: number; on: string } | null;
  /** Le solde que donnent les ventes moins les dépenses notées. */
  computedCents: number;
  expenseCount: number;
  missingCosts: string[];
  tax: { registered: boolean; over: boolean; salesCents: number };
  overdue: { count: number; cents: number };
  debts: number;
  /** Lancement de l'été. */
  missingAmounts: string[];
  unwritten: number;
  reserveCents: number | null;
  /** Inscriptions prévues, et celles que les sondages appuient. */
  planned: number;
  sure: number;
  probable: number;
  gaps: { name: string; what: string[] }[];
  manual: Record<string, string>;
  baselineOn: string | null;
}
export const MANUAL = ["incorporation", "retenues", "comptes"] as const;
export type ManualKey = (typeof MANUAL)[number];
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

export function fileChecks(i: CheckInput): FileCheck[] {
  const age = i.bank ? days(i.bank.on, i.today) : null;
  const gap = i.bank ? i.computedCents - i.bank.cents : null;
  const backed = i.sure + Math.floor(i.probable / 2);
  const manual = (key: ManualKey, label: string, fact: string, why: string): FileCheck => ({ key, label, state: i.manual[key] ? "solide" : "manque", fact: i.manual[key] ? `Confirmé par toi le ${i.manual[key]}.` : fact, why, action: null, manual: true });
  return [
    {
      key: "banque", label: "Ton solde en banque est à jour",
      state: age === null ? "manque" : age <= 14 ? "solide" : age <= 35 ? "moyen" : "manque",
      fact: i.bank ? `${dollars(i.bank.cents)}, noté il y a ${plural(age!, "jour")}.` : "Jamais noté.",
      why: "Tout part de là : ta paie, les mois difficiles, ce que tu peux signer.",
      action: { label: "Noter le solde", href: "#banque" }
    },
    {
      key: "trace", label: "Chaque dollar sorti a une trace",
      state: gap === null ? "manque" : Math.abs(gap) <= Math.max(50_000, i.computedCents * 0.02) ? "solide" : Math.abs(gap) <= i.computedCents * 0.1 ? "moyen" : "manque",
      fact: gap === null ? `${plural(i.expenseCount, "dépense notée", "dépenses notées")}. Note ton solde pour voir l'écart.` : `Le site calcule ${dollars(i.computedCents)}, ta banque dit ${dollars(i.bank!.cents)} : ${dollars(Math.abs(gap))} ${gap > 0 ? "sortis sans être notés" : "entrés sans être notés"}.${i.missingCosts.length ? ` Rien d'écrit pour : ${i.missingCosts.map((x) => x.charAt(0).toLowerCase() + x.slice(1)).join(", ").replace(/, ([^,]*)$/, " et $1")}.` : ""}`,
      why: "Sans ça, personne ne peut dire si l'académie est vraiment rentable. C'est la première chose qu'une banque regarde.",
      action: { label: "Ajouter les dépenses", href: "#regler" }
    },
    {
      key: "taxes", label: "TPS et TVQ réglées",
      state: i.tax.registered || !i.tax.over ? "solide" : "manque",
      fact: i.tax.registered ? "Inscrit." : i.tax.over ? `${dollars(i.tax.salesCents)} de ventes sur 4 trimestres, et le seuil est de 30 000 $.` : "Sous le seuil de 30 000 $.",
      why: "Si l'inscription était déjà obligatoire, une partie de tes ventes passées appartient à l'État.",
      action: { label: "Voir les taxes", href: "/admin/revenus/responsable" }
    },
    manual("retenues", "La paie des coachs est en règle", "Pas confirmé : bulletins de paie, retenues à la source et remises à l'État.", "Une paie sans retenues devient une dette de l'académie, avec pénalités."),
    manual("incorporation", "Tu sais comment te payer", "Pas confirmé : compagnie incorporée ou pas, salaire ou dividende, et le taux d'impôt.", "Sans compagnie, il n'y a ni salaire ni dividende : tout le profit est ton revenu."),
    manual("comptes", "L'argent de l'académie est séparé du tien", "Pas confirmé : un compte de banque et une carte seulement pour l'académie.", "C'est ce qui rend tes chiffres vérifiables."),
    {
      key: "retard", label: "Aucune facture en retard",
      state: i.overdue.count ? "manque" : "solide",
      fact: i.overdue.count ? `${plural(i.overdue.count, "facture")} en retard, ${dollars(i.overdue.cents)}. Si elles sont payées, marque-les.` : "Tout est payé à temps.",
      why: "Des factures déjà payées mais pas marquées gonflent tes dettes.",
      action: { label: "Dire lesquelles sont payées", href: "#regler" }
    },
    {
      key: "dettes", label: "Tes dettes et charges fixes sont écrites",
      state: i.debts ? "solide" : "manque",
      fact: i.debts ? `${plural(i.debts, "ligne")}.` : "Aucune ligne : prêts, cartes, abonnements.",
      why: "Une dette oubliée fausse tout ce que tu crois pouvoir te payer.",
      action: { label: "Écrire mes dettes", href: "/admin/revenus/dettes" }
    },
    {
      key: "montants", label: "Le budget de l'été est complet",
      state: !i.missingAmounts.length ? "solide" : i.missingAmounts.length <= 5 ? "moyen" : "manque",
      fact: i.missingAmounts.length ? `${plural(i.missingAmounts.length, "montant manquant", "montants manquants")} : ${i.missingAmounts.slice(0, 4).join(", ")}…` : "Tous les montants sont écrits.",
      why: "Chaque montant vide compte pour 0 $ : ton profit affiché est trop beau.",
      action: { label: "Remplir les montants", href: "/admin/lancement/saison#budget" }
    },
    {
      key: "ecrit", label: "Tes 3 plus grosses dépenses ont un prix écrit",
      state: i.unwritten === 0 ? "solide" : i.unwritten < 3 ? "moyen" : "manque",
      fact: i.unwritten ? `${i.unwritten} sur 3 sans soumission ni contrat.` : "Prix confirmés.",
      why: "Une estimation peut bouger de 20 %. Un prix écrit, non.",
      action: { label: "Confirmer les prix", href: "/admin/lancement/saison#budget" }
    },
    {
      key: "clientes", label: "Tes inscriptions prévues sont appuyées par des vraies filles",
      state: !i.planned ? "manque" : backed >= i.planned * 0.8 ? "solide" : backed >= i.planned * 0.4 ? "moyen" : "manque",
      fact: `${i.planned} inscriptions prévues. Les sondages en appuient ${backed} (${i.sure} sûres, ${i.probable} peut-être).`,
      why: "Le reste doit venir de nouvelles familles : c'est ton objectif de vente, pas de l'argent sûr.",
      action: { label: "Voir les programmes", href: "/admin/lancement/saison#offres" }
    },
    {
      key: "programmes", label: "Chaque programme compté a un lieu, des dates et des coachs",
      state: !i.gaps.length ? "solide" : i.gaps.length === 1 ? "moyen" : "manque",
      fact: i.gaps.length ? `Il manque quelque chose à ${plural(i.gaps.length, "programme")} : ${i.gaps.slice(0, 3).map((g) => `${g.name} (${g.what.join(", ")})`).join(" ; ")}.` : "Tout est complet.",
      why: "Un programme sans terrain ne peut pas rapporter un dollar.",
      action: { label: "Compléter", href: "/admin/lancement/saison#programmes" }
    },
    {
      key: "reserve", label: "Une réserve est protégée",
      state: i.reserveCents === null ? "manque" : i.reserveCents > 0 ? "solide" : "moyen",
      fact: i.reserveCents ? `${dollars(i.reserveCents)} à ne jamais toucher.` : "Pas choisie.",
      why: "Un mois difficile ne doit jamais toucher la paie des coachs.",
      action: { label: "Choisir la réserve", href: "/admin/lancement/salaire" }
    },
    {
      key: "prevision", label: "Ta prévision est figée, pour la comparer au réel",
      state: i.baselineOn ? "solide" : "manque",
      fact: i.baselineOn ? `Figée le ${i.baselineOn}.` : "Pas encore figée.",
      why: "Une prévision qu'on change après coup ne prouve rien.",
      action: { label: "Voir prévu et réel", href: "#prevu-reel" }
    }
  ];
}

const WEIGHT: Record<Solidity, number> = { solide: 1, moyen: 0.5, manque: 0 };
export function fileScore(checks: FileCheck[]): { solid: number; total: number; percent: number; word: string } {
  const percent = Math.round((checks.reduce((s, c) => s + WEIGHT[c.state], 0) / Math.max(1, checks.length)) * 100);
  return { solid: checks.filter((c) => c.state === "solide").length, total: checks.length, percent, word: percent >= 85 ? "Béton" : percent >= 60 ? "Presque béton" : percent >= 35 ? "Encore fragile" : "Pas encore crédible" };
}

/* ── Prévu contre réel ─────────────────────────────────────── */

export interface ForecastMonth {
  month: string;
  inCents: number;
  outCents: number;
}
export interface Baseline {
  on: string;
  months: ForecastMonth[];
}
export interface CompareRow {
  month: string;
  plan: ForecastMonth | null;
  real: ForecastMonth | null;
  /** Le mois est fini : l'écart veut dire quelque chose. */
  done: boolean;
}
export function compareMonths(plan: ForecastMonth[], real: ForecastMonth[], today: string, past = 3, ahead = 6): CompareRow[] {
  const now = today.slice(0, 7);
  return Array.from({ length: past + 1 + ahead }, (_, k) => addMonths(now, k - past)).map((month) => ({ month, plan: plan.find((p) => p.month === month) ?? null, real: month <= now ? (real.find((p) => p.month === month) ?? { month, inCents: 0, outCents: 0 }) : null, done: month < now }));
}

export interface FileStore {
  manual: Record<string, string>;
  baseline: Baseline | null;
  /** Quand JP prévoit payer la TPS et la TVQ (JP, 29 déc. 2026 : à sa fin d'année fiscale). La date d'inscription, elle, n'en dépend pas. */
  taxPayMonth?: string;
}
export function normalizeStore(raw: unknown): FileStore {
  let r: any = raw;
  if (typeof r === "string") {
    try {
      r = JSON.parse(r);
    } catch {
      r = null;
    }
  }
  const date = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : 0);
  const months = Array.isArray(r?.baseline?.months) ? r.baseline.months.filter((m: any) => /^\d{4}-\d{2}$/.test(m?.month)).slice(0, 40).map((m: any) => ({ month: m.month, inCents: n(m.inCents), outCents: n(m.outCents) })) : [];
  return {
    manual: Object.fromEntries(MANUAL.flatMap((k) => (date(r?.manual?.[k]) ? [[k, r.manual[k]]] : []))),
    baseline: date(r?.baseline?.on) && months.length ? { on: r.baseline.on, months } : null,
    ...(/^\d{4}-(0[1-9]|1[0-2])$/.test(String(r?.taxPayMonth ?? "")) ? { taxPayMonth: String(r.taxPayMonth) } : {})
  };
}
