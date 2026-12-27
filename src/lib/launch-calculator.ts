/** Calculateur de lancement GO / NO-GO : la méthode du pilier 7 du Mandalart (P7.2, automatisation AU11).
 *
 *  F = coûts fixes (terrain, éducateurs, matériel, assurance, marketing, autres)
 *  V = coûts par participante (uniforme ou kit, frais Stripe de 2,9 % + 0,30 $ par paiement, autres)
 *  N = places, P = prix payé par la famille.
 *
 *  - Prix coûtant (groupe plein) : le prix qui couvre juste les coûts avec N inscrites.
 *  - Prix plancher de la méthode : 2 × (F ÷ (N × 80 %) + V), soit 50 % de marge à 80 % de remplissage.
 *  - Seuil de survie : le nombre minimal d'inscrites pour couvrir les coûts.
 *  - Seuil de 50 % : le nombre minimal d'inscrites pour 50 % de marge.
 *  - Scénario pessimiste : 70 % des places vendues. GO si la marge y est d'au moins 50 %,
 *    À RISQUE si elle est d'au moins 35 %, NO-GO sinon. Deux semaines avant le début, des préventes
 *    sous le seuil de survie font passer le lancement à NO-GO (reporter, fusionner ou annuler).
 *
 *  Financement (JP, 4 déc. 2026 : « si un programme est financé par autre chose, on doit le savoir ») : une ligne par
 *  source (subvention, commandite, école, ville, partenaire), avec son statut. Seul l'argent confirmé ou reçu compte.
 *  Trois façons de payer : un montant fixe (revenus = n × P + G ; les formules remplacent F par F − G × (1 − m)), un
 *  montant par inscrite (Fs, revenu par inscrite qui ne passe pas par Stripe), ou en nature (l'organisme fournit le
 *  terrain, le matériel… : ce coût tombe à 0). Un organisme peut tout payer : le prix aux familles peut alors être 0 $.
 *  L'argent espéré (à demander, demandé) donne un 2e verdict, « si c'est confirmé » (`ifFunded`).
 *
 *  Ce qui est inclus pour les familles (JP, 4 déc. 2026) : une ligne par article (maillot, ballon, bulletin…), pour
 *  chaque inscrite, chaque enfant une fois (camp), chaque nouvelle ou une fois pour le groupe, avec son coût pour
 *  l'académie. Une option payante (garde prolongée, kit de luxe) n'est pas incluse : elle se montre à part, avec ce
 *  qu'elle rapporterait, et ne compte pas dans le verdict (comme l'argent espéré, c'est une hypothèse).
 *  Coûts libres : une ligne par coût de plus (fixe, par séance ou par inscrite), et des imprévus en % des coûts fixes.
 *
 *  Vide n'est pas 0 $ (critique du 4 déc. 2026 : sinon tout sort GO) : tant que le terrain, les éducateurs, l'assurance,
 *  le marketing, le lieu ou les heures de JP sont vides, le verdict est « provisoire » (`gaps`). Un 0 $ voulu se
 *  confirme (`zeroOk`).
 *
 *  Éducateurs (JP, 26 nov. 2026) : une ligne par éducateur (nom, heures, taux) ; un budget salaires facultatif
 *  sert de cible (reste ou dépassement) et compte comme coût seulement quand aucune ligne n'a de montant.
 *
 *  Camps (JP, 26 nov. 2026) : format « camp » = des semaines, un maximum d'enfants par semaine et un prix par semaine ;
 *  N = semaines × places par semaine (une inscription = un enfant pour une semaine), séances = semaines × jours.
 *  Frais de versements : la famille qui paie en 2 ou 3 fois paie des frais en plus (revenu de plus par inscrite :
 *  frais × part des familles en versements) ; les formules utilisent alors P + X, et les prix planchers rendent P.
 *
 *  Les frais Stripe en pourcentage dépendent du prix : toutes les formules les gardent à part
 *  (V = Vbase + 2,9 % × P), ce qui donne des prix planchers exacts.
 *  Ce fichier est pur (aucun accès à la base) : la page, la route API et les tests l'utilisent tels quels. */

/** TPS 5 % + TVQ 9,975 % : perçues pour l'État dès l'inscription aux taxes, en plus du prix que l'académie garde. */
export const SALES_TAX_RATE = 0.14975;
export const STRIPE_PERCENT = 0.029;
export const STRIPE_FIXED_CENTS = 30;
/** Abonnement au mois : deux ans au plus. */
export const MAX_MONTHS = 24;
/** Ce que la famille paie chaque mois ; le prix du programme quand il n'est pas au mois. */
export const monthlyCents = (i: { priceCents: number; months: number }) => (i.months > 0 ? Math.round(i.priceCents / i.months) : i.priceCents);
export const TARGET_MARGIN = 0.5;
export const RISK_MARGIN = 0.35;
export const PESSIMISTIC_FILL = 0.7;
export const METHOD_FILL = 0.8;
export const PRESALES_CHECK_DAYS = 14;

export type FieldMode = "hourly" | "contract";
export type ProgramFormat = "program" | "camp";

/** Un éducateur du programme : son nom (ou son rôle), ses heures (null = heures du programme) et son taux. */
export interface CoachLine {
  name: string;
  hours: number | null;
  hourlyCents: number;
}

export const MAX_COACH_LINES = 20;

/** À qui va un article inclus : chaque inscrite (camp : chaque semaine), chaque enfant une seule fois (camp : divisé par
 *  ses semaines), chaque nouvelle (accueil), ou une fois pour tout le groupe. */
export type IncludedFor = "inscrite" | "enfant" | "nouvelle" | "groupe";
export const INCLUDED_FOR: { key: IncludedFor; label: string; short: string; campOnly?: boolean }[] = [
  { key: "inscrite", label: "Chaque inscrite", short: "par inscrite" },
  { key: "enfant", label: "Chaque enfant, une fois", short: "par enfant", campOnly: true },
  { key: "nouvelle", label: "Chaque nouvelle", short: "par nouvelle" },
  { key: "groupe", label: "Une fois pour le groupe", short: "pour le groupe" }
];
/** Libellé de « pour qui » selon le format : au camp, « chaque inscrite » veut dire chaque semaine vendue. */
export const includedForLabel = (k: IncludedFor, format: ProgramFormat) =>
  format === "camp" && k === "inscrite" ? "Chaque semaine d'inscription" : (INCLUDED_FOR.find((x) => x.key === k)?.label ?? k);

/** Ce qui est inclus pour les familles (JP, 4 déc. 2026) : maillot, ballon, bulletin, photo d'équipe… */
export interface IncludedItem {
  label: string;
  for: IncludedFor;
  /** Coût pour l'académie, par unité ; null = pas encore chiffré (compte 0 $, l'étape reste à compléter). */
  costCents: number | null;
  /** null = inclus dans le prix. Sinon option payante (pas incluse) : prix demandé à la famille, à part du verdict. */
  optionPriceCents: number | null;
  /** Part des familles qui prendraient l'option (0 à 1). */
  optionShare: number;
}
export const MAX_INCLUDED_ITEMS = 20;

/** Un coût de plus, avec son nom : arbitres, transport, permis de la ville, premiers soins… */
export type CostPer = "fixe" | "seance" | "inscrite";
export const COST_PER: { key: CostPer; label: string }[] = [
  { key: "fixe", label: "Une fois" },
  { key: "seance", label: "Par séance" },
  { key: "inscrite", label: "Par inscrite" }
];
export interface CostLine {
  label: string;
  cents: number;
  per: CostPer;
}
export const MAX_COST_LINES = 20;
/** Imprévus : au plus 50 % des coûts fixes. */
export const MAX_CONTINGENCY = 0.5;

/** Qui d'autre paie : une ligne par source d'argent hors des inscriptions. */
export type FundingKind = "subvention" | "salariale" | "commandite" | "ecole" | "ville" | "partenaire" | "autre";
export const FUNDING_KINDS: { key: FundingKind; label: string }[] = [
  { key: "subvention", label: "Subvention" },
  { key: "salariale", label: "Subvention salariale" },
  { key: "commandite", label: "Commanditaire" },
  { key: "ecole", label: "École" },
  { key: "ville", label: "Ville" },
  { key: "partenaire", label: "Partenaire" },
  { key: "autre", label: "Autre" }
];
export type FundingStatus = "a_demander" | "demande" | "accorde" | "recu" | "refuse";
export const FUNDING_STATUSES: { key: FundingStatus; label: string }[] = [
  { key: "a_demander", label: "À demander" },
  { key: "demande", label: "Demandé" },
  // « Confirmé » vaut pour une subvention accordée comme pour un contrat signé (clé gardée : « accorde »).
  { key: "accorde", label: "Confirmé" },
  { key: "recu", label: "Reçu" },
  { key: "refuse", label: "Refusé" }
];
/** Comment l'organisme paie : un montant fixe, un montant par inscrite, ou en nature (il fournit un coût de la liste). */
export type FundingPer = "fixe" | "inscrite" | "nature";
export const FUNDING_PER: { key: FundingPer; label: string }[] = [
  { key: "fixe", label: "Montant fixe" },
  { key: "inscrite", label: "Par inscrite" },
  { key: "nature", label: "En nature (fournit un coût)" }
];
/** Coûts qu'un organisme peut fournir en nature, et ceux qui rendent le verdict provisoire tant qu'ils sont vides. */
export type CostKey = "field" | "coaches" | "equipment" | "insurance" | "marketing";
export const COST_KEYS: { key: CostKey; label: string }[] = [
  { key: "field", label: "Terrain" },
  { key: "coaches", label: "Éducateurs" },
  { key: "equipment", label: "Matériel" },
  { key: "insurance", label: "Assurance" },
  { key: "marketing", label: "Marketing" }
];
export const costKeyLabel = (k: CostKey) => COST_KEYS.find((x) => x.key === k)?.label ?? k;
/** Ce qui doit être rempli (ou confirmé à 0 $) pour un verdict qui n'est plus provisoire. */
export type GapKey = "field" | "coaches" | "insurance" | "marketing" | "location" | "jpHours";
export const GAP_LABEL: Record<GapKey, string> = {
  field: "le terrain",
  coaches: "les éducateurs",
  insurance: "l’assurance",
  marketing: "le marketing",
  location: "le lieu",
  jpHours: "tes heures"
};
/** « a, b et c » */
export function joinWords(words: string[]): string {
  return words.length > 1 ? `${words.slice(0, -1).join(", ")} et ${words[words.length - 1]}` : (words[0] ?? "");
}
const ZERO_OK_KEYS = new Set<string>(["field", "coaches", "insurance", "marketing"]);
/** Subvention salariale (Emplois d'été Canada) : au plus 50 % du salaire minimum pour une entreprise, 100 % pour un OBNL.
 *  Salaire minimum du Québec au 1er mai 2025 : à mettre à jour chaque printemps. */
export const MIN_WAGE_QC_CENTS = 1610;
export const MIN_WAGE_QC_SINCE = "1er mai 2025";
export const WAGE_SUBSIDY_SHARE = 0.5;
export const fundingLabel = (k: FundingKind) => FUNDING_KINDS.find((x) => x.key === k)?.label ?? k;
export const fundingStatusLabel = (k: FundingStatus) => FUNDING_STATUSES.find((x) => x.key === k)?.label ?? k;
/** Seul l'argent accordé ou reçu compte dans le verdict ; l'espéré se montre à part. */
export const fundingCounts = (s: FundingStatus) => s === "accorde" || s === "recu";
export const fundingExpected = (s: FundingStatus) => s === "a_demander" || s === "demande";

export interface FundingLine {
  /** Repère stable de la ligne (tâche de JP « financement:<scénario>:<id> »). */
  id: string;
  kind: FundingKind;
  /** Organisme ou programme : « Emplois d'été Canada », « École Hubert-Maisonneuve »… */
  name: string;
  /** Montant fixe, ou par inscrite ; en nature : valeur indicative (le coût fourni tombe à 0 $). */
  amountCents: number;
  per: FundingPer;
  /** En nature : le coût que l'organisme fournit. */
  covers: CostKey | null;
  status: FundingStatus;
  /** Date limite pour demander (ou date de réponse attendue). */
  deadline: string | null;
  /** Conditions, en nature, contact… */
  note: string;
}
export const MAX_FUNDING_LINES = 10;

/** Décision de JP sur le projet : on y va, plus tard, ou on laisse tomber (raison exigée seulement pour ce dernier). */
export type DecisionStatus = "go" | "reporte" | "annule";
export const DECISIONS: { key: DecisionStatus; label: string; done: string }[] = [
  { key: "go", label: "On y va", done: "On y va" },
  { key: "reporte", label: "Plus tard", done: "Reporté" },
  { key: "annule", label: "On laisse tomber", done: "Laissé tomber" }
];
export interface LaunchDecision {
  status: DecisionStatus;
  /** Jour de la décision (AAAA-MM-JJ). */
  date: string;
  note: string;
}

/** Qui fait une étape du plan de lancement (contrainte n°1 : une équipe qui livre sans JP). */
export type PlanWho = "JP" | "Christine";
export const PLAN_WHO: PlanWho[] = ["JP", "Christine"];

/** Le bilan après la fin : ce qui s'est vraiment passé, comparé au calcul. */
export interface LaunchActuals {
  signups: number | null;
  revenueCents: number | null;
  costCents: number | null;
  lesson: string;
}

export const MAX_SKIP_DATES = 60;

/** Périodes proposées en haut du calculateur (JP, 4 déc. 2026 : « hiver 27, été 27 ») ; on peut aussi en écrire une. */
export const SEASON_CHOICES = ["Hiver 2027", "Printemps 2027", "Été 2027", "Automne 2027", "Hiver 2027-2028", "Été 2028", "Hiver 2028-2029", "Été 2029", "Hiver 2029-2030"];

/** Titres proposés pour un projet (grille d'offres 2027, docs/strategie/offres-ete-2027-hiver-2028.md) ; on peut aussi en écrire un. */
export const PROGRAM_TITLES = [
  "Pré-académie",
  "Académie",
  "Camp de jour Valkyria",
  "Valkyria Été (soir)",
  "Semaine haute performance",
  "Semi-privé",
  "Privé (Solo)",
  "Parascolaire",
  "Camp de la relâche",
  "Sport-Études d'août",
  "Clinique avec les Roses",
  "Tournoi Valkyria"
];

export type Verdict = "go" | "risque" | "no-go";

export interface LaunchInputs {
  /** La promesse en une phrase, et pour qui (âges, niveau) : ce qu'on vend, dit simplement. */
  pitch: string;
  audience: string;
  /** Autre version d'un projet : l'id de la version retenue (null = c'est la version retenue, ou un projet seul). */
  variantOf: string | null;
  /** Projet en développement (JP, 22 déc. 2026) : on n'est pas sûr qu'il ouvre. Compté à part, jamais dans le résultat sûr. */
  developing: boolean;
  /** Programme (places, séances) ou camp à la semaine (semaines × places par semaine). */
  format: ProgramFormat;
  /** Saison du cumul, ex. « Été 2027 » ou « Hiver 2027-2028 » (vide = sans saison). */
  season: string;
  /** Horaire (JP, 4 déc. 2026) : du `startDate` au `endDate`, les jours cochés (1 = lundi … 7 = dimanche), de `startTime` à
   *  `endTime`, au `location`, sauf les `skipDates` (congés, relâche). Sert au calendrier des projets : conflits avec
   *  l'académie et entre projets, heures de terrain et réservations à faire (launch-schedule.ts). Vide = pas d'horaire. */
  endDate: string | null;
  days: number[];
  startTime: string | null;
  endTime: string | null;
  location: string;
  skipDates: string[];
  /** Part des inscrites qui sont nouvelles (0 à 1) : les articles « chaque nouvelle » coûtent part × total par inscrite.
   *  Camp : une inscription = une semaine d'une enfant, et une enfant ne reçoit son accueil qu'une fois ; le coût se divise
   *  donc par `weeksPerChild` (semaines par enfant en moyenne). */
  newShare: number;
  /** Ce qui est inclus pour les familles (remplace l'ancien « kit » et l'accueil des nouvelles). */
  includedItems: IncludedItem[];
  /** Camp seulement : semaines qu'une enfant fait en moyenne (1 à `weeks`) ; toujours 1 pour un programme. */
  weeksPerChild: number;
  /** Camp : nombre de semaines, maximum d'enfants par semaine et jours de camp par semaine. */
  weeks: number;
  perWeek: number;
  daysPerWeek: number;
  /** Prix payé par la famille pour le programme (camp : pour une semaine), en cents. Au mois : le total de tous les mois. */
  priceCents: number;
  /** Abonnement au mois (JP, 27 déc. 2026) : nombre de mois ; 0 = pas au mois. Le prix d'un mois = `priceCents` ÷ `months`, donc tous
   *  les autres écrans, qui lisent le total, restent justes. */
  months: number;
  /** Donné par JP lui-même : aucun éducateur externe à payer (0 $), et ses heures se voient au calendrier du simulateur. */
  jpLed: boolean;
  /** Nombre de places (N). */
  capacity: number;
  /** Nombre de séances du programme. */
  sessions: number;
  /** Durée d'une séance, en heures. */
  hoursPerSession: number;
  /** Terrain : à l'heure (heures × coût horaire) ou montant du contrat. */
  fieldMode: FieldMode;
  /** Heures de terrain ; null = les heures du programme (séances × durée). */
  fieldHours: number | null;
  fieldHourlyCents: number;
  fieldContractCents: number;
  coachCount: number;
  /** Heures payées à chaque éducateur ; null = les heures du programme. */
  coachHours: number | null;
  coachHourlyCents: number;
  /** Éducateurs un par un, chacun avec son taux ; quand la liste a une ligne, elle remplace Nombre × heures × taux. */
  coachLines: CoachLine[];
  /** Budget salaires des éducateurs (0 = aucun) : cible à respecter, coût utilisé seulement sans ligne chiffrée. */
  coachBudgetCents: number;
  equipmentCents: number;
  insuranceCents: number;
  marketingCents: number;
  /** Coûts de plus, chacun avec son nom (remplace « Autres coûts fixes » et « Autres coûts par inscrite »). */
  costLines: CostLine[];
  /** Imprévus, en part des coûts fixes (0 à 0,5) : le responsable financier conseille 5 %. */
  contingencyPct: number;
  /** Nombre moyen de paiements Stripe par famille (1 = paiement en une fois). */
  paymentsPerFamily: number;
  /** Frais ajoutés quand la famille paie en 2 ou 3 versements, en cents par inscription. */
  installmentFeeCents: number;
  /** Part des familles qui paient en versements (0 à 1). */
  installmentShare: number;
  /** Inscrites à ce jour (préventes) ; null = pas encore en vente. */
  presales: number | null;
  /** Date de début (AAAA-MM-JJ) ; null = pas encore fixée. */
  startDate: string | null;
  /** Heures de JP pour ce projet (préparation, vente, présence) : sert au bénéfice par heure de JP (page Projets). */
  jpHours: number;
  /** Qui d'autre paie (subvention, commandite, école…), avec le statut de chaque demande. */
  fundingLines: FundingLine[];
  /** true = JP a confirmé qu'aucun autre financement n'est possible : tout vient des familles. */
  fundingNone: boolean;
  /** Coûts confirmés à 0 $ (sinon un coût vide rend le verdict provisoire). */
  zeroOk: CostKey[];
  /** Qui fait chaque étape du plan de lancement (clé de l'étape → JP ou Christine) ; absent = le choix par défaut. */
  planWho: Record<string, PlanWho>;
  /** Décision de JP (null = pas encore décidé). */
  decision: LaunchDecision | null;
  /** Bilan après la fin (null = pas encore fait). */
  actuals: LaunchActuals | null;
}

/** Anciens champs (avant le 4 déc. 2026), repris à la lecture par `normalizeInputs` : rien ne se perd. */
export interface LegacyLaunchInputs {
  kitCents?: number;
  welcomeItems?: { label?: string; cents?: number }[];
  otherFixedCents?: number;
  otherVariableCents?: number;
  grantCents?: number;
  grantCounted?: boolean;
}

export const EMPTY_INPUTS: LaunchInputs = {
  pitch: "",
  audience: "",
  variantOf: null,
  developing: false,
  format: "program",
  season: "",
  endDate: null,
  days: [],
  startTime: null,
  endTime: null,
  location: "",
  skipDates: [],
  newShare: 0,
  includedItems: [],
  weeksPerChild: 1,
  weeks: 0,
  perWeek: 0,
  daysPerWeek: 5,
  priceCents: 0,
  months: 0,
  jpLed: false,
  capacity: 0,
  sessions: 0,
  hoursPerSession: 0,
  fieldMode: "hourly",
  fieldHours: null,
  fieldHourlyCents: 0,
  fieldContractCents: 0,
  coachCount: 1,
  coachHours: null,
  coachHourlyCents: 0,
  coachLines: [],
  coachBudgetCents: 0,
  equipmentCents: 0,
  insuranceCents: 0,
  marketingCents: 0,
  costLines: [],
  contingencyPct: 0,
  paymentsPerFamily: 1,
  installmentFeeCents: 0,
  installmentShare: 0,
  presales: null,
  startDate: null,
  jpHours: 0,
  fundingLines: [],
  fundingNone: false,
  zeroOk: [],
  planWho: {},
  decision: null,
  actuals: null
};

export interface FixedLine {
  key: "field" | "coaches" | "equipment" | "insurance" | "marketing" | "other" | "included" | "contingency";
  label: string;
  cents: number;
  /** Fourni en nature par un organisme (confirmé) : le coût saisi, et qui le fournit ; `cents` vaut alors 0. */
  coveredBy?: string;
  grossCents?: number;
}

/** Ce que chaque éducateur sera payé, et sa part du total des salaires. */
export interface CoachPay {
  name: string;
  hours: number;
  hourlyCents: number;
  cents: number;
  /** Part du total des salaires (0 à 1) ; null quand le total est nul. */
  share: number | null;
}

export interface CoachBudget {
  /** Total prévu des lignes (avant le budget). */
  plannedCents: number;
  budgetCents: number;
  /** Budget − prévu : positif = il reste, négatif = dépassement ; null sans budget. */
  leftCents: number | null;
  /** true quand le budget sert de coût (aucune ligne chiffrée). */
  budgetUsed: boolean;
}

export interface FillScenario {
  key: "presales" | "half" | "pessimistic" | "method" | "full";
  label: string;
  /** Taux de remplissage (null pour les préventes). */
  rate: number | null;
  count: number;
  revenueCents: number;
  costCents: number;
  profitCents: number;
  /** Profit ÷ revenus ; null quand il n'y a aucun revenu. */
  margin: number | null;
}

export interface MethodRule {
  key: "price" | "margin-count" | "pessimistic" | "presales";
  label: string;
  /** true = respectée, false = non respectée, null = pas encore vérifiable. */
  ok: boolean | null;
  detail: string;
}

export interface LaunchResults {
  /** false tant qu'il manque le prix, le nombre de places ou tout coût : aucun verdict à afficher. */
  ready: boolean;
  /** Ce qui manque pour donner un verdict : le prix ou les places, puis au moins un coût (sinon tout serait GO). */
  missing: "price-capacity" | "costs" | null;
  programHours: number;
  fixedLines: FixedLine[];
  fixedCents: number;
  /** Financement compté dans les revenus : accordé ou reçu (nom gardé pour les lecteurs du cumul et des projets). */
  grantCents: number;
  /** Financement par inscrite compté (confirmé ou reçu), en cents par inscrite. */
  fundingPerSignupCents: number;
  /** Financement espéré, pas encore compté (à demander ou demandé) : fixe + par inscrite × 70 % des places + coûts
   *  fournis en nature. Une estimation, pour montrer « si c'est confirmé ». */
  fundingExpectedCents: number;
  /** Le verdict si tout le financement espéré est confirmé (null sans financement espéré ou sans verdict). */
  ifFunded: { verdict: Verdict; margin70: number | null; profit70Cents: number; breakEvenCount: number | null } | null;
  /** Inclus dans le prix : coût par inscrite (articles d'inscrite et d'enfant). */
  includedPerSignupCents: number;
  /** Options payantes, à part du verdict : ce que paieraient les familles et le profit, en moyenne par inscrite. */
  optionRevenueCents: number;
  optionProfitPerSignupCents: number;
  /** Ce qui manque encore (vide, pas confirmé à 0 $) : le verdict est provisoire tant que la liste n'est pas vide. */
  gaps: GapKey[];
  provisional: boolean;
  /** Coûts libres « par inscrite ». */
  otherPerSignupCents: number;
  /** Articles inclus pas encore chiffrés. */
  unpricedItems: number;
  coachPay: CoachPay[];
  coachBudget: CoachBudget;
  stripeCents: number;
  /** Accueil d'une nouvelle joueuse (total des articles remis) et coût moyen par inscrite (part de nouvelles × total,
   *  divisé par les semaines par enfant pour un camp). */
  welcomePerNewCents: number;
  welcomeAvgCents: number;
  /** Frais de versements moyens par inscrite (frais × part des familles en versements). */
  installmentExtraCents: number;
  /** Ce que rapporte une inscrite : prix + frais de versements moyens + financement par inscrite confirmé. */
  revenuePerSignupCents: number;
  /** V au prix proposé (inclut les frais Stripe). */
  variableCents: number;
  /** Ce que chaque inscrite laisse pour payer les coûts fixes : P − V. */
  contributionCents: number;
  /** Prix coûtant à capacité pleine (aucun profit, groupe plein). */
  floorPriceCents: number | null;
  /** Prix plancher de la méthode : 50 % de marge à 80 % de remplissage. */
  methodFloorCents: number | null;
  /** Prix minimal pour un GO : 50 % de marge à 70 % de remplissage. */
  goPriceCents: number | null;
  /** Coûts fixes maximums pour un GO au prix proposé (null si impossible même sans coûts fixes). */
  maxFixedForGoCents: number | null;
  breakEvenCount: number | null;
  marginCount: number | null;
  pessimisticCount: number;
  methodCount: number;
  scenarios: FillScenario[];
  margin70: number | null;
  profit70Cents: number;
  /** Verdict économique (marge à 70 %), avant la vérification des préventes. */
  economicVerdict: Verdict;
  verdict: Verdict;
  /** true quand les préventes sous le seuil de survie, à moins de 2 semaines du début, imposent le NO-GO. */
  presalesBlock: boolean;
  /** Date de vérification des préventes (début − 14 jours). */
  presalesCheckDate: string | null;
  daysToStart: number | null;
  rules: MethodRule[];
  headline: string;
  sentence: string;
}

// ── Outils ──────────────────────────────────────────────────────

const num = (x: unknown, fallback = 0): number => {
  const n = typeof x === "number" ? x : typeof x === "string" ? Number(x.replace(",", ".").replace(/\s|\$/g, "")) : NaN;
  return Number.isFinite(n) ? n : fallback;
};
const nonNeg = (x: unknown) => Math.max(0, num(x));
const cents = (x: unknown) => Math.round(nonNeg(x));

/** Vraie date AAAA-MM-JJ (« 2026-13-45 » ou « 2026-02-30 » sont refusées, sinon les calculs de dates planteraient). */
export function isIsoDate(x: unknown): x is string {
  if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const d = new Date(`${x}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x;
}

/** Jour (AAAA-MM-JJ) d'un horodatage à l'heure de Montréal : « 2026-11-07T02:30Z » est encore le 6 nov. au Québec. */
export function torontoDay(ts: string | Date): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return typeof ts === "string" ? ts.slice(0, 10) : "";
  return d.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
}

/** Heure « HH:MM » valide (00:00 à 23:59), sinon null. */
export function cleanTime(x: unknown): string | null {
  if (typeof x !== "string") return null;
  const m = x.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h <= 23 && min <= 59 ? `${String(h).padStart(2, "0")}:${m[2]}` : null;
}

const text = (x: unknown, max: number) => String(x ?? "").trim().replace(/\s+/g, " ").slice(0, max);
const share = (x: unknown) => Math.min(1, nonNeg(x));

function cleanIncluded(list: unknown[]): IncludedItem[] {
  return list.slice(0, MAX_INCLUDED_ITEMS).map((raw) => {
    const w = (raw ?? {}) as Record<string, unknown>;
    const who: IncludedFor = w.for === "nouvelle" || w.for === "groupe" || w.for === "enfant" ? w.for : "inscrite";
    const optionPrice = (who === "inscrite" || who === "enfant") && w.optionPriceCents !== null && w.optionPriceCents !== undefined && w.optionPriceCents !== "" ? cents(w.optionPriceCents) : null;
    return {
      label: text(w.label, 60),
      for: who,
      costCents: w.costCents === null || w.costCents === undefined || w.costCents === "" ? null : cents(w.costCents),
      optionPriceCents: optionPrice,
      optionShare: optionPrice === null ? 0 : share(w.optionShare)
    };
  });
}

function cleanCosts(list: unknown[]): CostLine[] {
  return list.slice(0, MAX_COST_LINES).map((raw) => {
    const c = (raw ?? {}) as Record<string, unknown>;
    return { label: text(c.label, 60), cents: cents(c.cents), per: c.per === "seance" || c.per === "inscrite" ? c.per : "fixe" };
  });
}

const FUNDING_KIND_KEYS = new Set(FUNDING_KINDS.map((k) => k.key));
const FUNDING_STATUS_KEYS = new Set(FUNDING_STATUSES.map((k) => k.key));

const COST_KEY_SET = new Set<string>(COST_KEYS.map((k) => k.key));
export const FUNDING_ID = /^[a-z0-9-]{1,24}$/;

function cleanFunding(list: unknown[]): FundingLine[] {
  const rows = list.slice(0, MAX_FUNDING_LINES).map((raw) => (raw ?? {}) as Record<string, unknown>);
  // Repère de chaque ligne : celui du navigateur (aléatoire, créé à l'ajout) ; jamais la position, pour qu'une nouvelle
  // ligne ne reprenne pas la tâche d'une ligne supprimée. Repère manquant ou en double : le premier « fN » libre.
  const given = rows.map((f) => String(f.id ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24));
  const taken = new Set<string>();
  const ids = given.map((id) => (id && !taken.has(id) ? (taken.add(id), id) : ""));
  return rows.map((f, idx) => {
    let id = ids[idx];
    for (let k = 1; !id; k++) if (!taken.has(`f${k}`)) taken.add((id = `f${k}`));
    const per: FundingPer = f.per === "inscrite" || f.per === "nature" ? f.per : "fixe";
    return {
      id,
      kind: FUNDING_KIND_KEYS.has(f.kind as FundingKind) ? (f.kind as FundingKind) : "subvention",
      name: text(f.name, 80),
      amountCents: cents(f.amountCents),
      per,
      covers: per === "nature" && COST_KEY_SET.has(String(f.covers)) ? (f.covers as CostKey) : null,
      status: FUNDING_STATUS_KEYS.has(f.status as FundingStatus) ? (f.status as FundingStatus) : "a_demander",
      deadline: isIsoDate(f.deadline) ? f.deadline : null,
      note: text(f.note, 300)
    };
  });
}

function cleanDecision(x: unknown): LaunchDecision | null {
  const d = (x ?? null) as Record<string, unknown> | null;
  if (!d || (d.status !== "go" && d.status !== "reporte" && d.status !== "annule")) return null;
  return { status: d.status, date: isIsoDate(d.date) ? d.date : "", note: text(d.note, 300) };
}

function cleanActuals(x: unknown): LaunchActuals | null {
  const a = (x ?? null) as Record<string, unknown> | null;
  if (!a) return null;
  const opt = (v: unknown) => (v === null || v === undefined || v === "" ? null : cents(v));
  const out = { signups: a.signups === null || a.signups === undefined || a.signups === "" ? null : Math.floor(nonNeg(a.signups)), revenueCents: opt(a.revenueCents), costCents: opt(a.costCents), lesson: text(a.lesson, 600) };
  return out.signups === null && out.revenueCents === null && out.costCents === null && !out.lesson ? null : out;
}

/** Les anciens champs deviennent des lignes, sans changer un seul chiffre : le kit et l'accueil deviennent des articles
 *  inclus, les « autres » coûts des lignes libres, la subvention une ligne de financement « à demander » (son statut
 *  réel n'était pas connu : elle ne compte plus dans le verdict tant qu'elle n'est pas accordée). */
function legacyIncluded(r: LegacyLaunchInputs): IncludedItem[] {
  const out: IncludedItem[] = [];
  if (cents(r.kitCents) > 0) out.push({ label: "Kit remis à chaque inscrite", for: "inscrite", costCents: cents(r.kitCents), optionPriceCents: null, optionShare: 0 });
  for (const w of Array.isArray(r.welcomeItems) ? r.welcomeItems : []) out.push({ label: text(w?.label, 60) || "Accueil", for: "nouvelle", costCents: cents(w?.cents), optionPriceCents: null, optionShare: 0 });
  return out;
}
function legacyCosts(r: LegacyLaunchInputs): CostLine[] {
  const out: CostLine[] = [];
  if (cents(r.otherFixedCents) > 0) out.push({ label: "Autres coûts fixes", cents: cents(r.otherFixedCents), per: "fixe" });
  if (cents(r.otherVariableCents) > 0) out.push({ label: "Autres coûts par inscrite", cents: cents(r.otherVariableCents), per: "inscrite" });
  return out;
}
function legacyFunding(r: LegacyLaunchInputs): FundingLine[] {
  return cents(r.grantCents) > 0 ? [{ id: "f1", kind: "subvention", name: "Subvention (à préciser)", amountCents: cents(r.grantCents), per: "fixe", covers: null, status: "a_demander", deadline: null, note: "" }] : [];
}

/** Les lignes enregistrées ; sinon (absentes, ou vides alors que d'anciens champs ont des montants) les anciens champs. */
function pick<T>(list: unknown, clean: (l: unknown[]) => T[], legacy: T[]): T[] {
  return Array.isArray(list) && (list.length > 0 || legacy.length === 0) ? clean(list) : legacy;
}

/** Ramène des entrées venues d'un formulaire ou de la base à des valeurs sûres (jamais négatives, entiers où il faut). */
export function normalizeInputs(raw: (Partial<LaunchInputs> & LegacyLaunchInputs) | null | undefined): LaunchInputs {
  const legacy = (raw ?? {}) as LegacyLaunchInputs;
  const r = { ...EMPTY_INPUTS, ...(raw ?? {}) };
  const optHours = (x: unknown) => (x === null || x === undefined || x === "" ? null : nonNeg(x));
  const presales = r.presales === null || r.presales === undefined || (r.presales as unknown) === "" ? null : Math.floor(nonNeg(r.presales));
  const startDate = isIsoDate(r.startDate) ? r.startDate : null;
  const format: ProgramFormat = r.format === "camp" ? "camp" : "program";
  const weeks = Math.floor(nonNeg(r.weeks));
  const perWeek = Math.floor(nonNeg(r.perWeek));
  const daysPerWeek = Math.min(7, nonNeg(r.daysPerWeek ?? 5));
  const camp = format === "camp";
  return {
    pitch: text(r.pitch, 200),
    audience: text(r.audience, 120),
    variantOf: typeof r.variantOf === "string" && /^[0-9a-f-]{36}$/i.test(r.variantOf) ? r.variantOf.toLowerCase() : null,
    developing: r.developing === true,
    format,
    season: String(r.season ?? "").trim().slice(0, 40),
    endDate: isIsoDate(r.endDate) ? r.endDate : null,
    days: [...new Set((Array.isArray(r.days) ? r.days : []).map((d) => Math.floor(num(d))).filter((d) => d >= 1 && d <= 7))].sort((a, b) => a - b),
    startTime: cleanTime(r.startTime),
    endTime: cleanTime(r.endTime),
    location: String(r.location ?? "").trim().slice(0, 120),
    skipDates: [...new Set((Array.isArray(r.skipDates) ? r.skipDates : []).filter(isIsoDate))].sort().slice(0, MAX_SKIP_DATES),
    newShare: Math.min(1, nonNeg(r.newShare)),
    includedItems: pick(raw?.includedItems, cleanIncluded, legacyIncluded(legacy)),
    weeksPerChild: camp ? Math.round(Math.min(Math.max(1, weeks), Math.max(1, num(r.weeksPerChild ?? 1))) * 100) / 100 : 1,
    weeks,
    perWeek,
    daysPerWeek,
    priceCents: cents(r.priceCents),
    months: camp ? 0 : Math.min(MAX_MONTHS, Math.floor(nonNeg(r.months))),
    jpLed: r.jpLed === true,
    capacity: camp ? weeks * perWeek : Math.floor(nonNeg(r.capacity)),
    sessions: camp ? Math.round(weeks * daysPerWeek) : Math.floor(nonNeg(r.sessions)),
    hoursPerSession: nonNeg(r.hoursPerSession),
    fieldMode: r.fieldMode === "contract" ? "contract" : "hourly",
    fieldHours: optHours(r.fieldHours),
    fieldHourlyCents: cents(r.fieldHourlyCents),
    fieldContractCents: cents(r.fieldContractCents),
    coachCount: Math.floor(nonNeg(r.coachCount)),
    coachHours: optHours(r.coachHours),
    coachHourlyCents: cents(r.coachHourlyCents),
    coachLines: (Array.isArray(r.coachLines) ? r.coachLines : []).slice(0, MAX_COACH_LINES).map((l) => ({
      name: String(l?.name ?? "").trim().slice(0, 80),
      hours: optHours(l?.hours),
      hourlyCents: cents(l?.hourlyCents)
    })),
    coachBudgetCents: cents(r.coachBudgetCents),
    equipmentCents: cents(r.equipmentCents),
    insuranceCents: cents(r.insuranceCents),
    marketingCents: cents(r.marketingCents),
    costLines: pick(raw?.costLines, cleanCosts, legacyCosts(legacy)),
    contingencyPct: Math.min(MAX_CONTINGENCY, nonNeg(r.contingencyPct)),
    paymentsPerFamily: nonNeg(r.paymentsPerFamily),
    installmentFeeCents: cents(r.installmentFeeCents),
    installmentShare: Math.min(1, nonNeg(r.installmentShare)),
    presales,
    startDate,
    jpHours: nonNeg(r.jpHours),
    fundingLines: pick(raw?.fundingLines, cleanFunding, legacyFunding(legacy)),
    fundingNone: r.fundingNone === true,
    zeroOk: [...new Set((Array.isArray(r.zeroOk) ? r.zeroOk : []).map(String).filter((k) => ZERO_OK_KEYS.has(k)))] as CostKey[],
    planWho: Object.fromEntries(
      Object.entries(r.planWho && typeof r.planWho === "object" ? (r.planWho as Record<string, unknown>) : {})
        .filter(([k, v]) => /^[a-z0-9:-]{1,40}$/.test(k) && (v === "JP" || v === "Christine"))
        .slice(0, 30)
    ) as Record<string, PlanWho>,
    decision: cleanDecision(r.decision),
    actuals: cleanActuals(r.actuals)
  };
}

/** Nombre d'inscrites à un taux de remplissage (arrondi vers le bas : on ne vend pas une demi-place). */
export function fillCount(capacity: number, rate: number): number {
  return Math.max(0, Math.floor(capacity * rate + 1e-9));
}

/** Marge arrondie au dixième de point : le verdict et l'affichage utilisent la même valeur. */
export function roundMargin(m: number): number {
  return Math.round(m * 1000) / 1000;
}

/** Pourcentage affiché (tronqué : 49,9 % s'affiche 49 %, jamais 50 % sous le seuil). */
export function marginLabel(m: number | null): string {
  if (m === null) return "—";
  const v = Math.trunc(Math.round(m * 1000) / 10);
  return v < 0 ? `−${-v} %` : `${v === 0 ? 0 : v} %`;
}

/** Montant arrondi au dollar ; `up` arrondit vers le haut (prix planchers : jamais sous le seuil). */
export function dollars(c: number, up = false): string {
  const d = up ? Math.ceil(c / 100 - 1e-9) : Math.round(c / 100);
  const sign = d < 0 ? "−" : "";
  return `${sign}${Math.abs(d).toLocaleString("fr-CA")} $`;
}

export function verdictFromMargin(margin: number | null): Verdict {
  if (margin === null) return "no-go";
  const m = roundMargin(margin);
  if (m >= TARGET_MARGIN) return "go";
  if (m >= RISK_MARGIN) return "risque";
  return "no-go";
}

export const VERDICT_LABEL: Record<Verdict, string> = { go: "GO", risque: "À RISQUE", "no-go": "NO-GO" };

/** Un projet compte (calendrier, conflits, alertes, cumul de saison) tant qu'il n'est ni reporté ni laissé tomber, et
 *  que c'est la version retenue. */
export const projectIsLive = (i: Pick<LaunchInputs, "decision" | "variantOf">) => i.decision?.status !== "annule" && i.decision?.status !== "reporte" && !i.variantOf;
/** « il manque l'assurance, le marketing et le lieu » : ce qui rend le verdict provisoire. */
export function gapsSentence(gaps: GapKey[]): string {
  const words = gaps.map((g) => GAP_LABEL[g]);
  if (!words.length) return "";
  return `il manque ${joinWords(words)}`;
}
export const VERDICT_TONE: Record<Verdict, "good" | "warn" | "bad"> = { go: "good", risque: "warn", "no-go": "bad" };

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T12:00:00Z`) - Date.parse(`${fromIso}T12:00:00Z`)) / 86_400_000);
}

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d === 1 ? "1er" : d} ${MONTHS[m - 1]} ${y}`;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("fr-CA")} ${n > 1 ? many : one}`;

// ── Calcul ──────────────────────────────────────────────────────

/** Calcule tout le tableau de bord du lancement. `today` (AAAA-MM-JJ) sert à la règle des préventes. */
export function computeLaunch(raw: Partial<LaunchInputs> & LegacyLaunchInputs, today?: string): LaunchResults {
  const i = normalizeInputs(raw);
  const results = computeCore(i, today);
  // Le verdict « si c'est confirmé » : le même calcul avec tout l'argent espéré compté.
  if (results.fundingExpectedCents > 0 && results.ready) {
    const funded = computeCore({ ...i, fundingLines: i.fundingLines.map((f) => (fundingExpected(f.status) ? { ...f, status: "accorde" as const } : f)) }, today);
    results.ifFunded = { verdict: funded.economicVerdict, margin70: funded.margin70, profit70Cents: funded.profit70Cents, breakEvenCount: funded.breakEvenCount };
  }
  return results;
}

/** Inclus pour les familles et coûts libres, ramenés aux montants du calcul. Les options payantes restent à part. */
export function includedTotals(i: LaunchInputs) {
  let perSignup = 0;
  let optionRevenue = 0;
  let optionProfit = 0;
  let perNew = 0;
  let group = 0;
  let unpriced = 0;
  // Camp : un article « chaque enfant, une fois » se répartit sur les semaines que fait une enfant.
  const perChild = (c: number) => (i.format === "camp" ? c / i.weeksPerChild : c);
  for (const it of i.includedItems) {
    const c = it.costCents ?? 0;
    if (it.costCents === null) unpriced++;
    if (it.for === "nouvelle") perNew += c;
    else if (it.for === "groupe") group += c;
    else if (it.optionPriceCents !== null) {
      const unit = it.for === "enfant" ? perChild : (x: number) => x;
      optionRevenue += unit(it.optionPriceCents) * it.optionShare;
      optionProfit += unit(it.optionPriceCents * (1 - STRIPE_PERCENT) - c) * it.optionShare;
    } else perSignup += it.for === "enfant" ? perChild(c) : c;
  }
  let otherFixed = 0;
  let otherPerSignup = 0;
  for (const l of i.costLines) {
    if (l.per === "inscrite") otherPerSignup += l.cents;
    else if (l.per === "seance") otherFixed += l.cents * i.sessions;
    else otherFixed += l.cents;
  }
  return { perSignup, optionRevenue, optionProfit, perNew, group, unpriced, otherFixed, otherPerSignup };
}

/** Ce qu'un organisme fournit en nature (coûts confirmés), et l'argent compté : fixe et par inscrite. */
function countedFunding(i: LaunchInputs) {
  const covered = new Map<CostKey, string>();
  let fixed = 0;
  let perSignup = 0;
  for (const f of i.fundingLines) {
    if (!fundingCounts(f.status)) continue;
    if (f.per === "nature") {
      if (f.covers && !covered.has(f.covers)) covered.set(f.covers, f.name || fundingLabel(f.kind));
    } else if (f.per === "inscrite") perSignup += f.amountCents;
    else fixed += f.amountCents;
  }
  return { covered, fixed, perSignup };
}

function computeCore(i: LaunchInputs, today?: string): LaunchResults {
  const P = i.priceCents;
  const N = i.capacity;
  const r = STRIPE_PERCENT;
  const programHours = i.sessions * i.hoursPerSession;

  const fieldCents = i.fieldMode === "contract" ? i.fieldContractCents : (i.fieldHours ?? programHours) * i.fieldHourlyCents;
  const lines: CoachLine[] = i.coachLines.length
    ? i.coachLines
    : Array.from({ length: i.coachCount }, (_, k) => ({ name: i.coachCount > 1 ? `Éducateur ${k + 1}` : "Éducateur", hours: i.coachHours, hourlyCents: i.coachHourlyCents }));
  const plannedCoach = lines.map((l) => {
    const hours = l.hours ?? programHours;
    return { name: l.name, hours, hourlyCents: l.hourlyCents, cents: Math.round(hours * l.hourlyCents) };
  });
  const plannedCents = plannedCoach.reduce((s, l) => s + l.cents, 0);
  const budgetUsed = plannedCents === 0 && i.coachBudgetCents > 0;
  const coachesCents = budgetUsed ? i.coachBudgetCents : plannedCents;
  const coachPay: CoachPay[] = plannedCoach.map((l) => ({ ...l, share: plannedCents > 0 ? l.cents / plannedCents : null }));
  const coachBudget: CoachBudget = {
    plannedCents,
    budgetCents: i.coachBudgetCents,
    leftCents: i.coachBudgetCents > 0 ? i.coachBudgetCents - plannedCents : null,
    budgetUsed
  };
  const inc = includedTotals(i);
  const funded = countedFunding(i);
  const base: FixedLine[] = [
    { key: "field", label: "Terrain", cents: Math.round(fieldCents) },
    { key: "coaches", label: "Éducateurs", cents: Math.round(coachesCents) },
    { key: "equipment", label: "Matériel", cents: i.equipmentCents },
    { key: "insurance", label: "Assurance", cents: i.insuranceCents },
    { key: "marketing", label: "Marketing", cents: i.marketingCents },
    { key: "other", label: "Autres coûts fixes", cents: Math.round(inc.otherFixed) },
    { key: "included", label: "Inclus pour le groupe", cents: Math.round(inc.group) }
  ];
  // En nature : le coût fourni par un organisme (confirmé) tombe à 0 $, on garde le montant saisi pour l'afficher.
  const fixedLines: FixedLine[] = base.map((l) => {
    const by = funded.covered.get(l.key as CostKey);
    return by ? { ...l, cents: 0, coveredBy: by, grossCents: l.cents } : l;
  });
  const beforeContingency = fixedLines.reduce((s, l) => s + l.cents, 0);
  fixedLines.push({ key: "contingency", label: `Imprévus (${Math.round(i.contingencyPct * 1000) / 10} %)`.replace(".", ","), cents: Math.round(beforeContingency * i.contingencyPct) });
  const F = fixedLines.reduce((s, l) => s + l.cents, 0);
  // Financement : seul l'argent confirmé ou reçu compte ; l'espéré donne le verdict « si c'est confirmé ».
  const G = funded.fixed;
  const Fs = funded.perSignup;
  /** Coûts fixes « à couvrir » pour la marge m une fois la subvention comptée : F − G × (1 − m). */
  const fixedToCover = (m: number) => F - G * (1 - m);

  // Ce que paie la famille : P + Xi (frais de versements moyens) ; seul cet argent passe par Stripe. Ce que rapporte une
  // inscrite : Pe = P + Xi + Fs (financement par inscrite).
  const Xi = i.installmentFeeCents * i.installmentShare;
  const Pfam = P + Xi;
  const Pe = Pfam + Fs;
  // Accueil des nouvelles : ce qu'on remet à une nouvelle × la part de nouvelles = coût moyen par inscrite.
  const welcomePerNewCents = Math.round(inc.perNew);
  // Camp : chaque semaine vendue n'est pas une nouvelle enfant ; l'accueil se répartit sur ses semaines.
  const welcomeAvgCents = Math.round((welcomePerNewCents * i.newShare) / (i.format === "camp" ? i.weeksPerChild : 1));
  // V = Vbase + r × (P + Xi) : la part fixe des frais Stripe (0,30 $ par paiement) va dans Vbase, seulement si la famille paie.
  const stripeFixed = STRIPE_FIXED_CENTS * i.paymentsPerFamily;
  const Vcore = inc.perSignup + inc.otherPerSignup + welcomeAvgCents;
  const Vbase = Vcore + (Pfam > 0 ? stripeFixed : 0);
  const stripe = r * Pfam + (Pfam > 0 ? stripeFixed : 0);
  const V = Vbase + r * Pfam;
  const contribution = Pe - V;

  const scenarioAt = (key: FillScenario["key"], label: string, rate: number | null, n: number): FillScenario => {
    const revenue = n * Pe + G;
    const cost = F + n * V;
    const profit = revenue - cost;
    return { key, label, rate, count: n, revenueCents: Math.round(revenue), costCents: Math.round(cost), profitCents: Math.round(profit), margin: revenue > 0 ? profit / revenue : null };
  };

  /** Prix qui donne la marge m avec n inscrites, jamais sous 0 :
   *  P = ((F − G(1 − m)) ÷ n + Vbase) ÷ (1 − m − r) − Xi − Fs × (1 − m) ÷ (1 − m − r). Un prix suppose un paiement :
   *  la part fixe de Stripe y est toujours. */
  const priceFor = (m: number, n: number): number | null => {
    if (n <= 0) return null;
    const d = 1 - m - r;
    if (d <= 0) return null;
    return Math.max(0, Math.ceil((fixedToCover(m) / n + Vcore + stripeFixed - Fs * (1 - m)) / d - Xi - 1e-9));
  };
  /** Nombre minimal d'inscrites pour la marge m au prix P. */
  const countFor = (m: number): number | null => {
    const toCover = fixedToCover(m);
    // La subvention couvre déjà tout : aucune inscrite nécessaire pour cette marge.
    if (toCover <= 0 && G > 0) return 0;
    const c = Pfam * (1 - m - r) + Fs * (1 - m) - Vbase;
    if (c <= 1e-9) return null;
    return Math.max(m > 0 ? 1 : 0, Math.ceil(toCover / c - 1e-9));
  };

  const n70 = fillCount(N, PESSIMISTIC_FILL);
  const n80 = fillCount(N, METHOD_FILL);
  const pessimistic = scenarioAt("pessimistic", "Scénario pessimiste", PESSIMISTIC_FILL, n70);
  const scenarios: FillScenario[] = [
    scenarioAt("half", "Moitié des places", 0.5, fillCount(N, 0.5)),
    pessimistic,
    scenarioAt("method", "Remplissage visé par la méthode", METHOD_FILL, n80),
    scenarioAt("full", "Groupe plein", 1, N)
  ];
  if (i.presales !== null) scenarios.unshift(scenarioAt("presales", "Inscrites à ce jour", null, i.presales));

  const floorPriceCents = priceFor(0, N);
  const methodFloorCents = priceFor(TARGET_MARGIN, n80);
  const goPriceCents = priceFor(TARGET_MARGIN, n70);
  const breakEvenCount = countFor(0);
  const marginCount = countFor(TARGET_MARGIN);
  // Coûts fixes maximums pour 50 % de marge à 70 % : n70 × ((P + Xi)(1 − 0,5 − r) + Fs × 0,5 − Vbase) + G × 0,5.
  const maxFixed = n70 * (Pfam * (1 - TARGET_MARGIN - r) + Fs * (1 - TARGET_MARGIN) - Vbase) + G * (1 - TARGET_MARGIN);
  const maxFixedForGoCents = n70 > 0 && maxFixed > 0 ? Math.floor(maxFixed) : null;

  // Sans aucun coût saisi (terrain, éducateurs, kit…), tout programme serait GO : on attend au moins un coût,
  // ou une vraie réponse « rien à payer » pour le terrain et pour les éducateurs (ex. un partenaire fournit tout).
  const answered = (k: CostKey) => i.zeroOk.includes(k) || funded.covered.has(k) || (k === "coaches" && i.jpLed);
  const costsEntered = F > 0 || inc.perSignup + inc.otherPerSignup + welcomeAvgCents > 0 || (answered("field") && answered("coaches"));
  // Un organisme peut tout payer : le prix aux familles peut être 0 $ dès qu'une ligne de financement existe.
  const someoneElsePays = i.fundingLines.some((f) => f.status !== "refuse" && f.per !== "nature");
  const missing: LaunchResults["missing"] = !(N > 0 && (P > 0 || someoneElsePays)) ? "price-capacity" : !costsEntered ? "costs" : null;
  const ready = missing === null;

  // Vide n'est pas 0 $ : ce qui manque encore rend le verdict provisoire.
  const lineCents = (k: CostKey) => base.find((l) => l.key === k)?.cents ?? 0;
  const gaps: GapKey[] = [];
  for (const k of ["field", "coaches", "insurance", "marketing"] as const) if (lineCents(k) <= 0 && !answered(k)) gaps.push(k);
  if (!i.location.trim()) gaps.push("location");
  if (!(i.jpHours > 0)) gaps.push("jpHours");
  // Financement espéré (estimation) : fixe + par inscrite × 70 % des places + coûts fournis en nature. Deux demandes
  // en nature pour le même coût (ex. l'école ou la ville pour le terrain) ne le comptent qu'une fois.
  const expectedCovers = new Set<CostKey>();
  const fundingExpectedCents = i.fundingLines
    .filter((f) => fundingExpected(f.status))
    .reduce((s, f) => {
      if (f.per === "nature") {
        if (!f.covers || funded.covered.has(f.covers) || expectedCovers.has(f.covers)) return s;
        expectedCovers.add(f.covers);
        return s + lineCents(f.covers);
      }
      return s + (f.per === "inscrite" ? f.amountCents * fillCount(N, PESSIMISTIC_FILL) : f.amountCents);
    }, 0);
  const margin70 = pessimistic.margin;
  const economicVerdict = ready ? verdictFromMargin(margin70) : "no-go";

  // Préventes : vérification 14 jours avant le début.
  const presalesCheckDate = i.startDate ? addDays(i.startDate, -PRESALES_CHECK_DAYS) : null;
  const daysToStart = i.startDate && today ? daysBetween(today, i.startDate) : null;
  const checkDue = presalesCheckDate !== null && today !== undefined && today >= presalesCheckDate;
  const presalesShort = i.presales !== null && (breakEvenCount === null || i.presales < breakEvenCount);
  const presalesBlock = ready && checkDue && presalesShort;
  const verdict: Verdict = presalesBlock ? "no-go" : economicVerdict;

  const rules: MethodRule[] = [
    {
      key: "price",
      label: "Le prix est au-dessus du prix plancher",
      ok: ready ? methodFloorCents !== null && P >= methodFloorCents : null,
      detail:
        methodFloorCents === null
          ? "Prix plancher impossible à calculer : il faut au moins une place."
          : `Prix plancher : 2 × (coûts fixes ÷ ${plural(n80, "inscrite")} + coût par inscrite) = ${dollars(methodFloorCents, true)} (50 % de marge à 80 % de remplissage).`
    },
    {
      key: "margin-count",
      label: "Le seuil de 50 % de marge tient dans les places",
      ok: ready ? marginCount !== null && marginCount <= N : null,
      detail: marginCount === null ? "Au prix proposé, la marge n'atteint jamais 50 %, peu importe le nombre d'inscrites." : `Il faut ${plural(marginCount, "inscrite")} pour 50 % de marge, sur ${plural(N, "place")}.`
    },
    {
      key: "pessimistic",
      label: "Le scénario pessimiste ne perd pas d'argent",
      ok: ready ? n70 > 0 && pessimistic.profitCents >= 0 : null,
      detail: n70 === 0 ? "À 70 % de remplissage, il n'y aurait aucune inscrite." : `Avec ${plural(n70, "inscrite")} (70 %) : ${pessimistic.profitCents >= 0 ? "profit" : "perte"} de ${dollars(Math.abs(pessimistic.profitCents))}.`
    },
    {
      key: "presales",
      label: "Les préventes atteignent le seuil de survie 2 semaines avant",
      ok: !ready || i.presales === null ? null : !presalesShort ? true : checkDue ? false : null,
      detail:
        i.presales === null
          ? `Entrez les inscrites à ce jour${presalesCheckDate ? ` ; vérification le ${shortDate(presalesCheckDate)}` : ""}.`
          : breakEvenCount === null
            ? `${plural(i.presales, "inscrite")} à ce jour, mais le prix ne couvre jamais les coûts.`
            : `${plural(i.presales, "inscrite")} à ce jour sur ${plural(breakEvenCount, "nécessaire")}${presalesCheckDate ? ` · vérification le ${shortDate(presalesCheckDate)}` : " · fixez la date de début pour la vérification"}.`
    }
  ];

  const { headline, sentence } = describe({
    ready,
    missing,
    N,
    P,
    F,
    n70,
    margin70,
    profit70: pessimistic.profitCents,
    economicVerdict,
    presalesBlock,
    presales: i.presales,
    breakEvenCount,
    marginCount,
    goPriceCents,
    maxFixedForGoCents,
    daysToStart,
    grant: G
  });

  // Camp : une inscription = un enfant pour une semaine ; les phrases parlent d'inscriptions, pas d'inscrites.
  const words = (t: string) => (i.format === "camp" ? t.replace(/inscrites/g, "inscriptions").replace(/inscrite/g, "inscription") : t);
  for (const rule of rules) rule.detail = words(rule.detail);

  return {
    ready,
    missing,
    programHours,
    fixedLines,
    fixedCents: F,
    grantCents: G,
    fundingPerSignupCents: Fs,
    fundingExpectedCents,
    ifFunded: null,
    includedPerSignupCents: Math.round(inc.perSignup),
    optionRevenueCents: Math.round(inc.optionRevenue),
    optionProfitPerSignupCents: Math.round(inc.optionProfit),
    gaps,
    provisional: ready && gaps.length > 0,
    otherPerSignupCents: Math.round(inc.otherPerSignup),
    unpricedItems: inc.unpriced,
    coachPay,
    coachBudget,
    stripeCents: Math.round(stripe),
    welcomePerNewCents,
    welcomeAvgCents,
    installmentExtraCents: Math.round(Xi),
    revenuePerSignupCents: Math.round(Pe),
    variableCents: Math.round(V),
    contributionCents: Math.round(contribution),
    floorPriceCents,
    methodFloorCents,
    goPriceCents,
    maxFixedForGoCents,
    breakEvenCount,
    marginCount,
    pessimisticCount: n70,
    methodCount: n80,
    scenarios,
    margin70,
    profit70Cents: pessimistic.profitCents,
    economicVerdict,
    verdict,
    presalesBlock,
    presalesCheckDate,
    daysToStart,
    rules,
    headline: words(headline),
    sentence: words(sentence)
  };
}

function describe(x: {
  ready: boolean;
  missing: LaunchResults["missing"];
  N: number;
  P: number;
  F: number;
  n70: number;
  margin70: number | null;
  profit70: number;
  economicVerdict: Verdict;
  presalesBlock: boolean;
  presales: number | null;
  breakEvenCount: number | null;
  marginCount: number | null;
  goPriceCents: number | null;
  maxFixedForGoCents: number | null;
  daysToStart: number | null;
  grant: number;
}): { headline: string; sentence: string } {
  if (x.missing === "costs") {
    return {
      headline: "Entre les coûts du projet",
      sentence: "Le prix et les places sont là. Ajoute le terrain, les éducateurs ou ce qui est inclus : le verdict apparaît dès le premier coût."
    };
  }
  if (!x.ready) {
    return {
      headline: "Entre un prix et un nombre de places",
      sentence: "Pars d'un programme existant ou entre tes chiffres : le verdict se calcule à mesure que tu tapes. Si un organisme paie tout, dis-le à l'étape 5."
    };
  }
  const withGrant = x.grant > 0 ? ` (financement confirmé de ${dollars(x.grant)} compris)` : "";
  const survival =
    x.breakEvenCount === null
      ? "À ce prix, chaque inscrite coûte plus qu'elle ne rapporte."
      : x.breakEvenCount === 0
        ? x.grant > 0
          ? "Le financement confirmé couvre déjà les coûts fixes : chaque inscrite est du profit."
          : "Sans coûts fixes, chaque inscrite couvre déjà ses coûts."
        : `Il faut ${plural(x.breakEvenCount, "inscrite")} pour couvrir les coûts${x.marginCount !== null ? ` et ${x.marginCount.toLocaleString("fr-CA")} pour 50 % de marge` : ""}.`;

  // Sans seuil de survie (le prix ne couvre jamais les coûts), le NO-GO économique ci-dessous l'explique mieux.
  if (x.presalesBlock && x.breakEvenCount !== null) {
    const when = x.daysToStart === null ? "" : x.daysToStart > 0 ? `, à ${plural(x.daysToStart, "jour")} du début` : x.daysToStart === 0 ? ", le jour du début" : ", après la date de début";
    return {
      headline: `NO-GO : ${plural(x.presales ?? 0, "prévente")} sur ${plural(x.breakEvenCount, "nécessaire")}${when}`,
      sentence: `Les préventes n'atteignent pas le seuil de survie à moins de 2 semaines du début : reporter, fusionner avec un autre groupe ou annuler. ${survival}`
    };
  }

  if (x.n70 === 0) {
    return {
      headline: "NO-GO : trop peu de places pour le scénario pessimiste",
      sentence: `À 70 % de remplissage, ${plural(x.N, "place")} donne${x.N > 1 ? "nt" : ""} moins d'une inscrite. Ajoutez des places ou regroupez avec un autre programme.`
    };
  }

  const at70 = `à 70 % de remplissage`;
  const who = `${plural(x.n70, "inscrite")} sur ${x.N.toLocaleString("fr-CA")}`;
  const levers: string[] = [];
  if (x.goPriceCents !== null && x.goPriceCents > x.P) levers.push(`un prix d'au moins ${dollars(x.goPriceCents, true)}`);
  if (x.maxFixedForGoCents !== null && x.maxFixedForGoCents < x.F) levers.push(`des coûts fixes d'au plus ${dollars(x.maxFixedForGoCents)} (−${dollars(x.F - x.maxFixedForGoCents, true)})`);
  if (x.maxFixedForGoCents === null) levers.push("des coûts par inscrite plus bas (ce qui est inclus, autres)");
  const toGo = levers.length ? ` Pour passer GO : ${levers.join(", ou ")}.` : "";

  if (x.economicVerdict === "go") {
    return {
      headline: `GO : ${marginLabel(x.margin70)} de marge même ${at70}`,
      sentence: `Même avec ${who}, le programme dégage ${dollars(x.profit70)} de profit${withGrant}. ${survival}`
    };
  }
  if (x.economicVerdict === "risque") {
    return {
      headline: `À risque : ${marginLabel(x.margin70)} de marge ${at70}`,
      sentence: `Avec ${who}, la marge est sous l'objectif de 50 % (profit de ${dollars(x.profit70)}${withGrant}).${toGo} ${survival}`
    };
  }
  if (x.profit70 < 0) {
    return {
      headline: `NO-GO : perte de ${dollars(-x.profit70)} ${at70}`,
      sentence: `Avec ${who}, le programme coûte plus qu'il ne rapporte${withGrant}.${toGo} ${survival}`
    };
  }
  return {
    headline: `NO-GO : seulement ${marginLabel(x.margin70)} de marge ${at70}`,
    sentence: `Avec ${who}, la marge est sous 35 % (profit de ${dollars(x.profit70)}${withGrant}).${toGo} ${survival}`
  };
}

// ── Préremplissage ──────────────────────────────────────────────

/** Programme existant qui peut servir de point de départ (saison filles ou programme à dates fixes). */
export interface ProgramSource {
  kind: "saison" | "session";
  id: string;
  /** Clé unique « saison:automne-hiver-2026:TV » ou « session:garcons-2014 ». */
  key: string;
  label: string;
  group: string;
  priceCents: number;
  capacity: number | null;
  sessions: number | null;
  hoursPerSession: number | null;
  presales: number;
  otherFixedCents: number;
  startDate: string | null;
  note: string | null;
}

/** Contrat de terrain ou de gymnase (venue_rentals). */
export interface VenueSource {
  id: string;
  label: string;
  period: string;
  hours: number;
  totalCents: number;
  hourlyCents: number;
  taxIncluded: boolean;
}

/** Taux horaire d'un éducateur (coach_type_rates), pour remplir le taux en un geste. */
export interface CoachRateSource {
  label: string;
  hourlyCents: number;
}

export interface PrefillSources {
  programs: ProgramSource[];
  venues: VenueSource[];
  coachRates: CoachRateSource[];
}

/** Applique un programme existant : prix, places, séances, préventes, date de début et coûts déjà saisis. */
export function applyProgram(inputs: LaunchInputs, p: ProgramSource): LaunchInputs {
  return normalizeInputs({
    ...inputs,
    format: "program",
    priceCents: p.priceCents,
    capacity: p.capacity ?? inputs.capacity,
    sessions: p.sessions ?? inputs.sessions,
    hoursPerSession: p.hoursPerSession ?? inputs.hoursPerSession,
    presales: p.presales,
    startDate: p.startDate ?? inputs.startDate,
    costLines:
      p.otherFixedCents > 0
        ? [...inputs.costLines.filter((l) => l.label !== PROGRAM_COSTS_LABEL), { label: PROGRAM_COSTS_LABEL, cents: p.otherFixedCents, per: "fixe" as const }]
        : inputs.costLines
  });
}

/** Ligne de coûts reprise d'un programme existant (coûts déjà saisis dans Garçons privés). */
export const PROGRAM_COSTS_LABEL = "Coûts déjà saisis du programme";

/** Applique un contrat de terrain : coût horaire du contrat (montant ÷ heures) et montant complet. */
export function applyVenue(inputs: LaunchInputs, v: VenueSource): LaunchInputs {
  return normalizeInputs({ ...inputs, fieldHourlyCents: v.hourlyCents, fieldContractCents: v.totalCents });
}

/** Coût horaire d'un contrat, arrondi au cent. */
export function venueHourlyCents(totalCents: number, hours: number): number {
  return hours > 0 ? Math.round(totalCents / hours) : 0;
}

/** Durée moyenne d'une séance, en heures, à partir des heures « 18:30 » / « 19:45 ». */
export function averageSessionHours(slots: { start: string | null; end: string | null }[]): number | null {
  const toMin = (t: string | null) => {
    const m = t?.trim().match(/^(\d{1,2})\s*(?:[:h]\s*)?(\d{2})?/);
    return m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : null;
  };
  const durations = slots
    .map((s) => {
      const a = toMin(s.start);
      const b = toMin(s.end);
      return a !== null && b !== null && b > a ? (b - a) / 60 : null;
    })
    .filter((d): d is number => d !== null);
  if (!durations.length) return null;
  return Math.round((durations.reduce((s, d) => s + d, 0) / durations.length) * 100) / 100;
}

// ── Comparaison des scénarios et alerte des préventes ───────────

export interface ScenarioSummary {
  verdict: Verdict;
  margin70: number | null;
  profit70Cents: number;
  floorPriceCents: number | null;
  methodFloorCents: number | null;
  breakEvenCount: number | null;
  marginCount: number | null;
  fixedCents: number;
  variableCents: number;
}

/** Le meilleur scénario d'une liste : la plus forte marge à 70 % (null si aucun n'a de marge). */
export function bestScenarioIndex(list: { margin70: number | null }[]): number | null {
  let best: number | null = null;
  list.forEach((s, idx) => {
    if (s.margin70 === null) return;
    if (best === null || (list[best].margin70 ?? -Infinity) < s.margin70) best = idx;
  });
  return best;
}

export interface PresalesWatch {
  startDate: string;
  presales: number;
  breakEvenCount: number | null;
}

/** Un lancement à signaler : début dans 14 jours ou moins (pas encore commencé) et préventes sous le seuil de survie. */
export function needsPresalesAlert(w: PresalesWatch, today: string): boolean {
  const days = daysBetween(today, w.startDate);
  if (days < 0 || days > PRESALES_CHECK_DAYS) return false;
  return w.breakEvenCount === null || w.presales < w.breakEvenCount;
}

/** Scénario enregistré, vu par l'alerte des préventes. `sourceKey` = « saison:automne-hiver-2026:TV » ou « session:garcons-2014 ». */
export interface WatchedScenario {
  id: string;
  name: string;
  sourceKey: string | null;
  startDate: string | null;
  updatedAt: string;
  inputs: LaunchInputs;
}

export interface LaunchAlert {
  scenarioId: string;
  name: string;
  startDate: string;
  daysToStart: number;
  /** null = préventes inconnues (scénario non relié à un programme et préventes non saisies). */
  presales: number | null;
  breakEvenCount: number | null;
  /** true = préventes comptées en direct dans les inscriptions payées du programme relié. */
  linked: boolean;
}

/** Lancements à signaler dans Aujourd'hui. Seul le scénario le plus récent de chaque programme compte (un lancement
 *  reporté à plus tard dans un nouveau scénario n'alerte plus à l'ancienne date) ; un scénario sans prix, places ou coûts
 *  n'a pas de seuil de survie et n'alerte pas. `livePresales` donne les inscrites payées d'un programme relié (null si inconnu). */
export function selectLaunchAlerts(list: WatchedScenario[], livePresales: (sourceKey: string) => number | null, today: string): LaunchAlert[] {
  const latest = new Map<string, WatchedScenario>();
  // Une autre version partage le programme de la version retenue : elle ne doit pas cacher l'alerte de celle-ci.
  for (const s of list.filter((x) => !x.inputs.variantOf).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const key = s.sourceKey ?? `scenario:${s.id}`;
    if (!latest.has(key)) latest.set(key, s);
  }
  const alerts: LaunchAlert[] = [];
  for (const s of latest.values()) {
    if (!s.startDate || !projectIsLive(s.inputs)) continue;
    const days = daysBetween(today, s.startDate);
    if (days < 0 || days > PRESALES_CHECK_DAYS) continue;
    const live = s.sourceKey ? livePresales(s.sourceKey) : null;
    const presales = live ?? s.inputs.presales;
    const r = computeLaunch({ ...s.inputs, presales }, today);
    if (!r.ready) continue;
    if (presales !== null && !needsPresalesAlert({ startDate: s.startDate, presales, breakEvenCount: r.breakEvenCount }, today)) continue;
    alerts.push({ scenarioId: s.id, name: s.name, startDate: s.startDate, daysToStart: days, presales, breakEvenCount: r.breakEvenCount, linked: live !== null });
  }
  return alerts.sort((a, b) => a.startDate.localeCompare(b.startDate));
}
