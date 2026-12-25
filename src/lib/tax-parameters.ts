/** Barèmes de paie et d'impôt d'un résident du Québec, par année, avec leur source. Montants en cents, taux en fraction.
 *  Une année sans barème publié reprend la dernière connue et se dit « estimation » : on n'invente jamais un taux. */

export interface TaxParameters {
  year: number;
  version: string;
  sources: { label: string; url: string }[];
  /** Ce qui n'a pas pu être confirmé dans un document officiel de cette année. */
  carried: string[];
  /** Comparé à la main avec les calculateurs officiels ; null = pas encore. */
  checkedOn: string | null;
  federal: {
    /** Seuils et taux ; le premier commence à 0. */
    brackets: { from: number; rate: number }[];
    creditRate: number;
    basic: { max: number; min: number; from: number; to: number };
    employmentAmount: number;
    abatement: number;
  };
  quebec: {
    brackets: { from: number; rate: number }[];
    creditRate: number;
    basic: number;
    worker: { rate: number; max: number };
    /** Cotisation des particuliers au Fonds des services de santé, sur les revenus autres qu'un salaire (dont les dividendes). */
    health: { rate: number; first: number; second: number; firstMax: number; max: number };
  };
  rrq: { exemption: number; max: number; rate: number; baseRate: number; extraRate: number; secondMax: number; secondRate: number };
  rqap: { max: number; employee: number; employer: number };
  ei: { max: number; employee: number; employer: number };
  employer: { health: number; standards: { rate: number; max: number } };
  dividends: Record<DividendKind, { grossUp: number; federalOfGrossUp: number; quebec: number }>;
  company: { small: number; noHours: number };
}
/** Ordinaire = payé avec un profit imposé au taux des petites entreprises ; déterminé = profit imposé au taux général. */
export type DividendKind = "ordinaire" | "determine";

const Y2027: TaxParameters = {
  year: 2027,
  version: "2027.2 (25 décembre 2026)",
  sources: [
    { label: "Agence du revenu du Canada, T4127, 124e édition, 1er janvier 2027", url: "https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html" },
    { label: "Finances Québec, paramètres du régime d'imposition des particuliers 2027", url: "https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/parametres/AUTFR_RegimeImpot2027.pdf" },
    { label: "Revenu Québec, principaux changements pour 2027", url: "https://www.revenuquebec.ca/fr/entreprises/retenues-a-la-source-et-cotisations-de-lemployeur/employeur-principaux-changements-2027/" },
    { label: "Finances Québec, bulletin 2026-3 (petite entreprise et dividendes ordinaires)", url: "https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/Bulletins/FR/BULFR_2026-3.pdf" }
  ],
  carried: ["Normes du travail (0,06 %) : taux de 2026", "Crédit du Québec sur les dividendes déterminés (11,7 %) : taux de 2026"],
  checkedOn: "2026-12-25",
  federal: {
    brackets: [
      { from: 0, rate: 0.14 },
      { from: 6_004_400, rate: 0.205 },
      { from: 12_008_800, rate: 0.26 },
      { from: 18_615_700, rate: 0.29 },
      { from: 26_520_300, rate: 0.33 }
    ],
    creditRate: 0.14,
    basic: { max: 1_687_900, min: 1_521_400, from: 18_615_700, to: 26_520_300 },
    employmentAmount: 154_000,
    abatement: 0.165
  },
  quebec: {
    brackets: [
      { from: 0, rate: 0.14 },
      { from: 5_605_500, rate: 0.19 },
      { from: 11_210_500, rate: 0.24 },
      { from: 13_641_000, rate: 0.2575 }
    ],
    creditRate: 0.14,
    basic: 1_954_900,
    worker: { rate: 0.06, max: 149_500 },
    health: { rate: 0.01, first: 1_908_500, second: 6_638_000, firstMax: 15_000, max: 100_000 }
  },
  rrq: { exemption: 350_000, max: 7_670_000, rate: 0.063, baseRate: 0.053, extraRate: 0.01, secondMax: 8_740_000, secondRate: 0.04 },
  rqap: { max: 10_600_000, employee: 0.0043, employer: 0.00602 },
  ei: { max: 7_080_000, employee: 0.0129, employer: 0.01806 },
  employer: { health: 0.0165, standards: { rate: 0.0006, max: 10_600_000 } },
  dividends: {
    ordinaire: { grossUp: 0.15, federalOfGrossUp: 9 / 13, quebec: 0.0269 },
    determine: { grossUp: 0.38, federalOfGrossUp: 6 / 11, quebec: 0.117 }
  },
  company: { small: 0.112, noHours: 0.205 }
};

const PUBLISHED: Record<number, TaxParameters> = { 2027: Y2027 };
const LAST = Math.max(...Object.keys(PUBLISHED).map(Number));
export const PUBLISHED_YEARS = Object.keys(PUBLISHED).map(Number);

export function parametersFor(year: number): { p: TaxParameters; estimated: boolean } {
  return PUBLISHED[year] ? { p: PUBLISHED[year], estimated: false } : { p: PUBLISHED[LAST], estimated: true };
}
