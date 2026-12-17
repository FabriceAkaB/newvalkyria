import type { LaunchInputs, LaunchResults } from "@/lib/launch-calculator";
import type { ProjectEvaluation } from "@/lib/project-pipeline";
import type { ProjectDemand } from "@/lib/return-intents";

/** Le responsable financier (JP, 17 nov. 2026 ; agent A04) : il lit les projets et l'argent, et dit quoi faire.
 *  Règles pures : les conditions à remplir avant de lancer un projet, le seuil de la TPS/TVQ, la taxe à remettre.
 *  La page /admin/revenus/responsable les applique aux vraies données (finance-officer-repo.ts). */

export interface Requirement {
  key: string;
  label: string;
  /** Vérifié par le site (calculateur, sondage) ; sinon coché à la main. */
  auto: boolean;
  done: boolean;
  hint?: string;
}

/** Ce qu'on coche à la main : ce que le site ne peut pas savoir seul. */
export const MANUAL_REQUIREMENTS: { key: string; label: string; hint: string }[] = [
  { key: "lieu", label: "Lieu et heures réservés", hint: "Contrat ou confirmation écrite du gymnase ou du terrain." },
  { key: "educateurs", label: "Éducateurs confirmés (au moins 2 par groupe)", hint: "Règle de deux : jamais un adulte seul avec une mineure." },
  { key: "assurance", label: "Assurance qui couvre l'activité", hint: "Demander à l'assureur si le camp, le voyage ou le tournoi est couvert." },
  { key: "taxes", label: "Taxes validées avec le comptable", hint: "TPS/TVQ facturée ou exonérée pour ce projet." },
  { key: "page", label: "Page d'inscription et paiement prêts", hint: "Programme créé dans l'admin, prix et places, lien de paiement testé." }
];

export function projectRequirements(
  scenario: { inputs: LaunchInputs; results: LaunchResults; checks: Record<string, boolean> } | null,
  evaluation: ProjectEvaluation
): Requirement[] {
  const ready = !!scenario?.results.ready;
  const auto: Requirement[] = [
    { key: "chiffre", label: "Prix, places et coûts chiffrés", auto: true, done: ready, hint: ready ? undefined : "Calculateur : prix, places, terrain, éducateurs." },
    { key: "rentable", label: "Rentable : 50 % de marge à 70 % de remplissage", auto: true, done: scenario?.results.verdict === "go", hint: ready && scenario?.results.goPriceCents ? `Prix minimum : ${Math.ceil(scenario.results.goPriceCents / 100)} $` : undefined },
    { key: "interet", label: "Assez de familles intéressées", auto: true, done: evaluation.breakEven !== null && evaluation.probable >= evaluation.breakEven, hint: evaluation.breakEven !== null ? `${evaluation.probable} probables pour ${evaluation.breakEven} nécessaires` : undefined },
    { key: "date", label: "Date de début fixée", auto: true, done: !!scenario?.inputs.startDate },
    { key: "heures", label: "Tes heures comptées", auto: true, done: (scenario?.inputs.jpHours ?? 0) > 0, hint: "Pour savoir ce que rapporte une heure de ton temps." },
    // Lu dans « Qui d'autre paie ? » de la fiche : aucune demande encore « à demander », ou aucun financement possible.
    {
      key: "subvention",
      label: "Financement demandé (ou aucun possible)",
      auto: true,
      done: !!scenario && (scenario.inputs.fundingNone ? true : scenario.inputs.fundingLines.length > 0 && !scenario.inputs.fundingLines.some((f) => f.status === "a_demander")) || !!scenario?.checks?.subvention,
      hint: "Emplois d'été Canada, subvention salariale, école, commanditaire : dans « Qui d'autre paie ? » de la fiche."
    }
  ];
  const manual = MANUAL_REQUIREMENTS.map((m) => ({ key: m.key, label: m.label, auto: false, done: !!scenario?.checks?.[m.key], hint: m.hint }));
  return [...auto, ...manual];
}

export const requirementsDone = (items: Requirement[]) => items.filter((i) => i.done).length;

/** Seuil du petit fournisseur (TPS/TVQ) : 30 000 $ de ventes taxables dans un trimestre civil ou sur les 4 derniers trimestres. */
export const SMALL_SUPPLIER_CENTS = 3_000_000;

const quarterOf = (month: string) => `${month.slice(0, 4)}-T${Math.floor((Number(month.slice(5, 7)) - 1) / 3) + 1}`;

export interface TaxThreshold {
  /** Ventes des 4 derniers trimestres civils terminés et du trimestre en cours. */
  last4QuartersCents: number;
  overThreshold: boolean;
  /** Le premier trimestre où le seuil a été dépassé (seul ou sur 4 trimestres), ex. « 2026-T3 ». */
  firstOver: string | null;
}

export function taxThreshold(months: { month: string; revenueCents: number }[], today: string): TaxThreshold {
  const byQuarter = new Map<string, number>();
  for (const m of months) if (m.month <= today.slice(0, 7)) byQuarter.set(quarterOf(m.month), (byQuarter.get(quarterOf(m.month)) ?? 0) + m.revenueCents);
  const quarters = [...byQuarter.keys()].sort();
  let firstOver: string | null = null;
  for (let i = 0; i < quarters.length && !firstOver; i++) {
    const window = quarters.slice(Math.max(0, i - 3), i + 1).reduce((s, q) => s + (byQuarter.get(q) ?? 0), 0);
    if ((byQuarter.get(quarters[i]) ?? 0) > SMALL_SUPPLIER_CENTS || window > SMALL_SUPPLIER_CENTS) firstOver = quarters[i];
  }
  const last4QuartersCents = quarters.slice(-4).reduce((s, q) => s + (byQuarter.get(q) ?? 0), 0);
  return { last4QuartersCents, overThreshold: firstOver !== null, firstOver };
}

/** TPS/TVQ perçue (incluse dans les revenus) depuis l'inscription : l'argent à remettre à l'État. */
export function taxCollected(months: { month: string; revenueCents: number; revenueExTaxCents: number }[]): number {
  return months.reduce((s, m) => s + (m.revenueCents - m.revenueExTaxCents), 0);
}

/* ── Revenu promis par les sondages (JP, 16 déc. 2026) ─────────────────────────────────────────────────────────────
   Une PRÉVISION, jamais de l'encaissé : chaque fille « sûre » d'un projet × son prix (fiche du projet, grille d'offres ou
   prix de cette saison pour la réinscription). Prix inconnu = null (« — »), jamais 0 $. Programme par programme :
   une fille qui a choisi plusieurs plages compte une fois au total (son prix est partagé entre ses plages). */


export interface PromisedSlot {
  label: string;
  sure: number;
  probable: number;
  promisedCents: number | null;
  probableCents: number | null;
}

export interface PromisedRow {
  key: string;
  label: string;
  when: string;
  slotWord: string;
  sure: number;
  probable: number;
  /** Sûres + la moitié des probables (comme le verdict des fiches). */
  expected: number;
  promisedCents: number | null;
  probableCents: number | null;
  /** Sûres dont le prix est inconnu : le montant promis est incomplet. */
  unpricedSure: number;
  priceNote: string;
  slots: PromisedSlot[];
  headline: string;
}

const dollarsFr = (c: number) => `${Math.round(c / 100).toLocaleString("fr-CA")} $`;

export function promisedRevenue(demands: ProjectDemand[]): PromisedRow[] {
  return demands
    .map((d) => {
      const girls = d.families.flatMap((f) => f.girls);
      const sure = girls.filter((g) => g.bucket === "sure");
      const probable = girls.filter((g) => g.bucket === "probable");
      const sum = (list: typeof girls) => (list.some((g) => g.priceCents !== null) ? list.reduce((s, g) => s + (g.priceCents ?? 0), 0) : null);
      const slotMap = new Map<string, { sure: number; probable: number; sureC: number; probC: number; sureP: boolean; probP: boolean }>();
      for (const g of [...sure, ...probable]) {
        for (const label of g.slots) {
          const s = slotMap.get(label) ?? { sure: 0, probable: 0, sureC: 0, probC: 0, sureP: false, probP: false };
          const share = g.priceCents === null ? null : Math.round(g.priceCents / g.slots.length);
          if (g.bucket === "sure") {
            s.sure += 1;
            if (share !== null) (s.sureC += share), (s.sureP = true);
          } else {
            s.probable += 1;
            if (share !== null) (s.probC += share), (s.probP = true);
          }
          slotMap.set(label, s);
        }
      }
      const promisedCents = sum(sure);
      const unpricedSure = sure.filter((g) => g.priceCents === null).length;
      const headline =
        sure.length === 0
          ? `${d.label} : aucune sûre pour l'instant`
          : promisedCents === null
            ? `${d.label} : ${sure.length} sûre${sure.length > 1 ? "s" : ""}, prix à fixer`
            : `${d.label} : ${dollarsFr(promisedCents)} promis par ${sure.length} sûre${sure.length > 1 ? "s" : ""}`;
      return {
        key: d.key,
        label: d.label,
        when: d.when,
        slotWord: d.slotWord,
        sure: sure.length,
        probable: probable.length,
        expected: d.expected,
        promisedCents,
        probableCents: sum(probable),
        unpricedSure,
        priceNote: d.priceNote,
        slots: [...slotMap.entries()]
          .map(([label, s]) => ({ label, sure: s.sure, probable: s.probable, promisedCents: s.sureP ? s.sureC : null, probableCents: s.probP ? s.probC : null }))
          .sort((a, b) => b.sure - a.sure || b.probable - a.probable || a.label.localeCompare(b.label, "fr")),
        headline
      };
    })
    .sort((a, b) => (b.promisedCents ?? -1) - (a.promisedCents ?? -1) || b.sure - a.sure);
}

export function promisedTotals(rows: PromisedRow[]): { promisedCents: number; probableCents: number; sure: number; probable: number; unpriced: number } {
  return {
    promisedCents: rows.reduce((s, r) => s + (r.promisedCents ?? 0), 0),
    probableCents: rows.reduce((s, r) => s + (r.probableCents ?? 0), 0),
    sure: rows.reduce((s, r) => s + r.sure, 0),
    probable: rows.reduce((s, r) => s + r.probable, 0),
    unpriced: rows.filter((r) => r.sure > 0 && r.promisedCents === null).length
  };
}

/* ── Tournois dans les finances (JP, 16 déc. 2026 : « le suivi des paiements des tournois va au responsable financier ») ──
   Entrées : les places payées par les familles (encaissé) et les places offertes pas encore payées (attendu).
   Sorties : l'inscription de l'équipe à l'organisateur (payée quand l'étape « paiement » du suivi est cochée) et le
   salaire du coach (payé par la paie des éducateurs). Frais pas encore saisis = null (« — »), jamais 0 $. */

export interface TournamentMoneyInput {
  slug: string;
  name: string;
  dates: string[];
  entryFeeCents: number;
  coachFeeCents: number;
  teams: number;
  /** Prix par joueuse figé au go (null = pas de go). */
  goPriceCents: number | null;
  goDeadline: string | null;
  offered: number;
  paid: number;
  /** Somme réellement payée par les familles (inscriptions payées). */
  collectedCents: number;
  organizerPaidAt: string | null;
  test: boolean;
}

export interface TournamentMoney {
  slug: string;
  name: string;
  firstDate: string | null;
  priceCents: number | null;
  places: number;
  paid: number;
  waiting: number;
  collectedCents: number;
  /** Places offertes pas encore payées × prix (null sans go). */
  expectedCents: number | null;
  deadline: string | null;
  organizerCents: number | null;
  organizerPaid: boolean;
  coachCents: number | null;
  /** Ce qui reste à sortir : organisateur pas payé + coach (null si un des deux frais manque). */
  toPayCents: number | null;
  missing: string[];
}

export function tournamentMoney(t: TournamentMoneyInput): TournamentMoney {
  const teams = Math.max(1, t.teams);
  const organizerCents = t.entryFeeCents > 0 ? t.entryFeeCents * teams : null;
  const coachCents = t.coachFeeCents > 0 ? t.coachFeeCents * teams : null;
  const organizerPaid = !!t.organizerPaidAt;
  const missing = [...(organizerCents === null ? ["inscription de l'équipe"] : []), ...(coachCents === null ? ["salaire du coach"] : [])];
  const toPayCents = organizerCents === null || coachCents === null ? null : (organizerPaid ? 0 : organizerCents) + coachCents;
  return {
    slug: t.slug,
    name: t.name,
    firstDate: [...t.dates].sort()[0] ?? null,
    priceCents: t.goPriceCents,
    places: t.offered + t.paid,
    paid: t.paid,
    waiting: t.offered,
    collectedCents: t.collectedCents,
    expectedCents: t.goPriceCents === null ? null : t.offered * t.goPriceCents,
    deadline: t.goDeadline,
    organizerCents,
    organizerPaid,
    coachCents,
    toPayCents,
    missing
  };
}
