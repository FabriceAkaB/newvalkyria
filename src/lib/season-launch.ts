/** Lancement de la prochaine saison (JP, 21 déc. 2026) : tout ce qu'il faut avoir établi avant d'ouvrir une saison, au
 *  même endroit. Les programmes (lieu, dates, coachs, prix) viennent des fiches de « Lancer un projet » : jamais recopiés.
 *  Ici s'ajoutent la trousse, le chandail, la livraison, l'expérience, les rabais et la pub, le matériel et les charges.
 *
 *  Pas de double compte : quand un poste est chiffré ici (trousse, pub, matériel, charges), il REMPLACE ce que les fiches
 *  avaient mis pour ce poste. Un prix inconnu reste `null`, s'affiche « — » et rend le total « au moins ».
 *  Règles pures, testées (season-launch.test.ts). */

import { normalizeDeals, type Deals } from "@/lib/launch-budget";
import { commissionCents, DEFAULT_CHANNELS, normalizeChannels, type ChannelPlan } from "@/lib/launch-channels";
import { DEFAULT_CASH, normalizeCash, planFees, presaleShare, type CashSettings } from "@/lib/launch-cash";
import { DEFAULT_GROUPS, defaultMilestones, normalizeGroups, normalizeMilestones, type GroupPlan, type Milestone } from "@/lib/launch-groups";
import { DEFAULT_CONCEPTS, normalizeConcepts, type Concept } from "@/lib/launch-concepts";
import { defaultTeam, normalizeTeam, teamGaps, teamMoney, type TeamPlan } from "@/lib/launch-team";
import { SALES_TAX_RATE, STRIPE_PERCENT, type LaunchInputs } from "@/lib/launch-calculator";
import { DEFAULT_LOYALTY, loyaltyCost, normalizeLoyalty, type LoyaltyBox } from "@/lib/loyalty-box";
import { catchUpMoney, type CatchUpChoice, type CatchUpFacts, type CatchUpMoney } from "@/lib/season-catch-up";
import { jerseyOrderQuantity } from "@/lib/season-jersey";
import type { SeasonTotals } from "@/lib/season-budget";
import { landed, type BuyLine } from "@/lib/supplier-options";

export const DEFAULT_LAUNCH_SEASON = "Été 2027";

/** TPS et TVQ (JP, 22 déc. 2026) : en plus du prix (la famille les paie, l'académie les met de côté) ou déjà dans le
 *  prix (elles sortent de ce qui rentre). Les fiches sont en prix avant taxes : « en plus » par défaut. */
export type TaxMode = "ajoutees" | "comprises";

export type SectionKey = "vecu" | "salaire" | "clients" | "coachs" | "voyage" | "budget" | "projets" | "trousse" | "chandail" | "livraison" | "experience" | "acquisition" | "materiel" | "charges" | "rattrapage" | "argent";
export const SECTIONS: { key: SectionKey; title: string; question: string }[] = [
  { key: "clients", title: "Clients", question: "Est-ce qu'on a réglé ce qui les dérange ?" },
  { key: "vecu", title: "Expérience client", question: "Qu'est-ce que chacun va vivre de mieux cette saison ?" },
  { key: "coachs", title: "Coachs", question: "Qui, à quelle paie, et comment on les garde ?" },
  { key: "voyage", title: "Voyage et financement", question: "Comment on paie la France ?" },
  { key: "budget", title: "Budget à négocier", question: "Jusqu'où aller pour chaque dépense ?" },
  { key: "salaire", title: "Ton salaire et la banque", question: "Combien par mois, sans jamais vider la compagnie ?" },
  { key: "projets", title: "Programmes", question: "Où, quand, avec qui, à quel prix ?" },
  { key: "trousse", title: "Trousse et articles", question: "Qu'est-ce que chacune reçoit, et combien ça coûte ?" },
  { key: "chandail", title: "Chandail", question: "À quoi il ressemble, et combien de chaque taille ?" },
  { key: "livraison", title: "Boîte et livraison", question: "Comment la boîte arrive à la maison ?" },
  { key: "experience", title: "Expérience et bonus", question: "Qu'est-ce qu'on offre en plus, et à qui ?" },
  { key: "acquisition", title: "Rabais et pub", question: "Combien on met pour aller chercher des familles ?" },
  { key: "materiel", title: "Matériel", question: "Qu'est-ce qu'on doit acheter pour le terrain ?" },
  { key: "charges", title: "Charges et réserve", question: "Que paie l'entreprise, avec ou sans élèves ?" },
  { key: "rattrapage", title: "Rattrapage", question: "Qu'est-ce que la dernière saison laisse à payer ?" },
  { key: "argent", title: "Résultat", question: "Est-ce que la saison tient debout ?" }
];

/* ── Données ─────────────────────────────────────────────── */

export type ProductFor = "joueuse" | "nouvelle" | "camp" | "coach" | "vente";
export const PRODUCT_FOR: { key: ProductFor; label: string }[] = [
  { key: "joueuse", label: "Chaque joueuse" },
  { key: "nouvelle", label: "Chaque nouvelle" },
  { key: "camp", label: "Chaque enfant au camp" },
  { key: "coach", label: "Chaque coach" },
  { key: "vente", label: "À vendre en plus" }
];
export type SampleState = "aucun" | "demande" | "recu" | "valide";
export const SAMPLE_STATES: { key: SampleState; label: string }[] = [
  { key: "aucun", label: "Pas d'échantillon" },
  { key: "demande", label: "Échantillon demandé" },
  { key: "recu", label: "Échantillon reçu" },
  { key: "valide", label: "Qualité validée" }
];

export interface LaunchProduct {
  id: string;
  name: string;
  for: ProductFor;
  /** Coût d'une unité, livraison du fournisseur comprise ; null = pas encore chiffré. */
  unitCents: number | null;
  /** Prix public trouvé en ligne, pas encore confirmé par une soumission. */
  estimate: boolean;
  /** Quantité écrite à la main ; null = calculée d'après les inscriptions. */
  qty: number | null;
  /** « À vendre » : prix demandé et part des joueuses qui en prendraient (0 à 1). */
  sellCents: number | null;
  take: number;
  quality: string;
  supplier: string;
  url: string;
  sample: SampleState;
  note: string;
  /** Détail de l'achat (supplier-options.ts) ; présent, il donne `unitCents` : achat, transport, douane et taxes. */
  buy?: BuyLine | null;
}

export interface MoneyLine {
  id: string;
  label: string;
  /** null = pas encore chiffré (0 = confirmé à rien). */
  cents: number | null;
  estimate: boolean;
  url: string;
  note: string;
}
export type LinePer = "saison" | "joueuse" | "coach";
export interface ExperienceLine extends MoneyLine {
  per: LinePer;
}
/** « ventes », « coachs », « jp » : un pourcentage (540 = 5,4 %) des ventes, de la paie des coachs ou du salaire de JP,
 *  recalculé quand la saison change (remboursements, charges de l'employeur). */
export type ChargeEvery = "mois" | "an" | "saison" | "ventes" | "coachs" | "jp";
export const CHARGE_EVERY: { key: ChargeEvery; label: string }[] = [
  { key: "mois", label: "Par mois" },
  { key: "an", label: "Par an" },
  { key: "saison", label: "Pour la saison" },
  { key: "ventes", label: "% des ventes" },
  { key: "coachs", label: "% de la paie des coachs" },
  { key: "jp", label: "% de ton salaire" }
];
export const isPercent = (e: ChargeEvery) => e === "ventes" || e === "coachs" || e === "jp";
export interface ChargeBase {
  ventes: number;
  coachs: number;
  jp: number;
}
export interface ChargeLine extends MoneyLine {
  every: ChargeEvery;
}
export interface DiscountLine {
  id: string;
  label: string;
  /** Rabais moyen en $ par famille ; null = pas encore décidé. */
  cents: number | null;
  families: number;
  note: string;
}

/** Les places des commanditaires sur le chandail (JP, 21 déc. 2026 : la poitrine et les deux manches ; le dos est réservé
 *  au prénom et au numéro). Mêmes clés que `sponsor_slots_2027`. */
export const SPONSOR_PLACES = [
  { slot: "titre", label: "Poitrine, centre avant" },
  { slot: "manche-gauche", label: "Manche gauche" },
  { slot: "manche-droite", label: "Manche droite" }
] as const;

export type JerseyFont = "oswald" | "rune" | "inter" | "bloc";
export interface JerseyDesign {
  body: string;
  accent: string;
  ink: string;
  shorts: string;
  socks: string;
  font: JerseyFont;
  name: string;
  number: string;
  sponsors: string[];
  /** Motif du tissu : uni, bande de côté, pointes. */
  pattern: "uni" | "cotes" | "pointes";
}

export type DeliveryMode = "maison" | "postes" | "pratique";
export const DELIVERY_MODES: { key: DeliveryMode; label: string; hint: string }[] = [
  { key: "maison", label: "Livrée par nous", hint: "En main propre, avec la vidéo d'ouverture." },
  { key: "postes", label: "Par la poste", hint: "Un numéro de suivi pour chaque famille, dans son espace." },
  { key: "pratique", label: "Remise à la pratique", hint: "Rien à payer, mais pas de surprise à la maison." }
];

/** Média day (JP, 21 déc. 2026) : une journée photo et vidéo pour les filles des groupes de l'académie, offerte avec
 *  l'inscription ou proposée en option payante. Les photos vont dans la galerie de chaque fille et sur son affiche. */
export type MediaDayMode = "non" | "groupe" | "offert" | "option";
export const MEDIA_DAY_MODES: { key: MediaDayMode; label: string; hint: string }[] = [
  { key: "groupe", label: "Groupe choisi", hint: "Une partie élite, une partie des autres groupes, offert." },
  { key: "option", label: "En option", hint: "La famille choisit et paie en plus." },
  { key: "offert", label: "Offert à toutes", hint: "Compris dans l'inscription : un vrai cadeau." },
  { key: "non", label: "Pas cette saison", hint: "Rien n'est compté." }
];
export interface MediaDay {
  mode: MediaDayMode;
  on: string | null;
  place: string;
  photographerCents: number | null;
  placeCents: number | null;
  /** Retouche, impression et remise, pour une fille. */
  perGirlCents: number | null;
  sellCents: number | null;
  /** Part des joueuses qui le prendraient (0 à 1), en option. */
  take: number;
  /** Groupe choisi (JP, 22 déc. 2026) : combien de filles invitées, et la part qui vient des groupes élite (0 à 1). */
  chosen: number | null;
  eliteShare: number;
  /** Comment on choisit les filles, en mots. Jamais un nom d'enfant ici. */
  pick: string;
  /** Ce que chaque fille reçoit. */
  gets: string;
}

export interface LaunchData {
  mediaDay: MediaDay;
  opensOn: string | null;
  startsOn: string | null;
  endsOn: string | null;
  coaches: number;
  /** Part de nouvelles joueuses (0 à 1). */
  newShare: number;
  /** Projet (fiche) → demande des sondages : « clé du projet » ou « clé du projet|plage ». */
  demand: Record<string, string>;
  /** Objectif de joueuses pour commander les trousses (JP, 22 déc. 2026 : 200) ; null = les inscriptions prévues.
   *  Le résultat de la saison reste sur les inscriptions prévues : pas de dépense sans le revenu qui va avec. */
  goalPlayers: number | null;
  products: LaunchProduct[];
  sizes: { size: string; qty: number }[];
  jersey: JerseyDesign;
  workshop: { minutes: number; people: number; hourlyCents: number };
  delivery: { mode: DeliveryMode; perBoxCents: number | null; estimate: boolean };
  experience: ExperienceLine[];
  discounts: DiscountLine[];
  taxes: TaxMode;
  /** Rabais ou box de Noël (loyalty-box.ts). */
  loyalty: LoyaltyBox;
  ads: { adsCents: number | null; retargetCents: number | null };
  /** Le reste du marketing : tournage, affiches, outils de contenu. */
  marketing: MoneyLine[];
  /** Garder, trouver, former et évaluer les coachs (launch-team.ts). */
  team: TeamPlan;
  /** Poste → maximum à négocier et prix confirmé (launch-budget.ts). */
  deals: Deals;
  /** La même pratique sert dans toutes les villes : une seule à monter. */
  sharedPractices: boolean;
  /** L'argent mois par mois, versements des familles et compte des employés (launch-cash.ts). */
  cash: CashSettings;
  /** Canaux d'acquisition : objectifs, commission des employés et leurs références (launch-channels.ts). */
  channels: ChannelPlan;
  /** Groupes de la saison et leur objectif (launch-groups.ts). */
  groups: GroupPlan;
  milestones: Milestone[];
  /** Ce que JP veut se payer sur un an, toutes les saisons ensemble ; null = pas choisi. */
  yearSalaryCents: number | null;
  /** Concepts de JP à essayer (launch-concepts.ts) : calculés, jamais dans le résultat. */
  concepts: Concept[];
  equipment: MoneyLine[];
  charges: ChargeLine[];
  months: number;
  /** Le minimum qui doit rester dans la compagnie. */
  reserveCents: number | null;
  /** Ce que la dernière saison laisse à payer (season-catch-up.ts) : compté ici ou pas, et les lignes écartées. */
  catchUp: CatchUpChoice;
  /** Section → date de validation par JP. Un changement dans la section l'efface. */
  validated: Partial<Record<SectionKey, string>>;
}

const FONTS: JerseyFont[] = ["oswald", "rune", "inter", "bloc"];
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const centsOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), 1_000_000_000) : null);
const num = (v: unknown, min: number, max: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const color = (v: unknown, d: string) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);
/** Lien d'un fournisseur : http(s) seulement, jamais un autre protocole. */
const link = (v: unknown) => (typeof v === "string" && /^https?:\/\//i.test(v.trim()) ? v.trim().slice(0, 500) : "");
const arr = (v: unknown, max: number): any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object").slice(0, max) : []);
const idOf = (v: unknown, i: number) => str(v, 40) || `l${i}`;

/** Le point de départ d'une saison : la liste de JP. Les prix marqués « estimation » viennent de pages publiques lues le
 *  21 déc. 2026 (dollars US convertis à environ 1,40) ; tout le reste attend un vrai prix. */
export function defaultLaunch(season: string): LaunchData {
  const summer = /été|ete/i.test(season);
  const year = Number(season.match(/20\d\d/)?.[0] ?? 2027);
  const p = (id: string, name: string, f: ProductFor, extra: Partial<LaunchProduct> = {}): LaunchProduct => ({ id, name, for: f, unitCents: null, estimate: false, qty: null, sellCents: null, take: 0, quality: "", supplier: "", url: "", sample: "aucun", note: "", ...extra });
  const l = (id: string, label: string, extra: Partial<MoneyLine> = {}): MoneyLine => ({ id, label, cents: null, estimate: false, url: "", note: "", ...extra });
  return {
    mediaDay: { mode: "groupe", chosen: null, eliteShare: 0.5, pick: "La diversité d'abord (âges, groupes, origines, postes), et nos joueuses vedettes.", on: null, place: "", photographerCents: null, placeCents: null, perGirlCents: null, sellCents: null, take: 0.5, gets: "5 photos retouchées, 1 courte vidéo verticale, 1 photo d'équipe" },
    opensOn: summer ? `${year}-02-01` : null,
    startsOn: summer ? `${year}-05-01` : null,
    endsOn: summer ? `${year}-08-31` : null,
    coaches: 5,
    newShare: 0.3,
    demand: {},
    goalPlayers: null,
    products: [
      p("chandail", "Chandail de saison (logo et commanditaires déjà posés)", "joueuse", { unitCents: 1330, estimate: true, quality: "Polyester sublimé", url: "https://www.alibaba.com/product-detail/Custom-Soccer-Jersey-Uniform-Polyester-Sublimation_1601110042537.html", note: "9,50 $ US pièce de 50 à 499 ; échantillon 25 $ US ; transport en plus." }),
      p("impression", "Nom et numéro imprimés chez nous", "joueuse", { unitCents: 750, estimate: true, quality: "Transfert DTF", supplier: "Blankgarment (Calgary)", url: "https://www.blankgarment.ca/dtf", note: "7,50 $ du pied carré ; environ un pied carré par chandail." }),
      p("short", "Short", "joueuse"),
      p("bas", "Bas", "joueuse"),
      p("cadeau", "Cadeau de la saison", "joueuse"),
      p("affiche", "Affiche personnalisée et carte", "joueuse"),
      p("boite", "Boîte et emballage", "joueuse", { unitCents: 300, estimate: true, quality: "Carton 14 × 10 × 4 po", url: "https://www.ucanpack.com/mailer-boxes-14x10x4.html", note: "1,97 à 2,16 $ US pièce par paquet de 50, sans impression." }),
      p("camp-chandail", "Chandail du camp", "camp"),
      p("coach-vetements", "Vêtements des coachs", "coach"),
      p("extra-chandail", "Deuxième chandail (l'autre couleur)", "vente")
    ],
    sizes: ["Jeune P", "Jeune M", "Jeune G", "Jeune TG", "Adulte P", "Adulte M"].map((size) => ({ size, qty: 0 })),
    jersey: { body: summer ? "#FFFFFF" : "#09070E", accent: "#5B2A86", ink: summer ? "#09070E" : "#FFFFFF", shorts: summer ? "#5B2A86" : "#09070E", socks: summer ? "#FFFFFF" : "#5B2A86", font: "rune", name: "VALKYRIA", number: "10", sponsors: SPONSOR_PLACES.map(() => ""), pattern: "cotes" },
    workshop: { minutes: 6, people: 4, hourlyCents: 0 },
    delivery: { mode: "maison", perBoxCents: null, estimate: false },
    experience: [
      { ...l("bonus-coachs", "Bonus de fin de saison des coachs"), per: "saison" },
      { ...l("gateaux", "Gâteaux d'anniversaire"), per: "saison" },
      { ...l("prets", "Chandails prêtés aux essais"), per: "saison" }
    ],
    discounts: [
      { id: "parrainage", label: "Parrainage (amie et famille)", cents: null, families: 0, note: "Offre écrite : 25 % pour l'amie, 25 % pour la famille." },
      { id: "membre", label: "Prix des membres avant le 31 mars", cents: null, families: 0, note: "" },
      { id: "fratrie", label: "Fratrie", cents: null, families: 0, note: "" }
    ],
    taxes: "ajoutees",
    loyalty: DEFAULT_LOYALTY,
    ads: { adsCents: null, retargetCents: null },
    marketing: [l("tournage", "Tournage (caméra et montage)"), l("affiches", "Affiches, dépliants et lettres")],
    team: defaultTeam(summer ? `${year}-05-01` : null, summer ? `${year}-08-31` : null),
    deals: {},
    sharedPractices: true,
    cash: DEFAULT_CASH,
    channels: DEFAULT_CHANNELS,
    groups: DEFAULT_GROUPS,
    milestones: defaultMilestones(summer ? `${year}-02-01` : null, summer ? `${year}-05-01` : null),
    yearSalaryCents: null,
    concepts: DEFAULT_CONCEPTS,
    equipment: [
      l("presse", "Presse à chaud pour les noms et numéros", { cents: 86900, estimate: true, url: "https://www.dtfsuppliescanada.ca/en/pages/heat-presses", note: "16 × 20 po, ouverture automatique ; de 220 $ à 2 155 $ selon le modèle." }),
      l("ballons", "Ballons"),
      l("terrain", "Matériel de terrain (cônes, dossards, mini-buts)")
    ],
    charges: [
      { ...l("comptable", "Comptable"), every: "an" },
      { ...l("veo", "Abonnement Veo"), every: "an" },
      { ...l("analyse", "Application d'analyse vidéo"), every: "mois" },
      { ...l("alex", "Consultation d'Alex"), every: "saison" },
      { ...l("logiciels", "Autres logiciels (Canva, montage)"), every: "mois" },
      // Ce qu'on oublie (JP, 22 déc. 2026 : « je veux qu'on n'oublie rien »).
      { ...l("assurance", "Assurance de l'académie et des camps"), every: "an" },
      { ...l("remboursements", "Remboursements aux familles"), every: "ventes" },
      { ...l("employeur", "Charges de l'employeur et vacances des coachs"), every: "coachs" },
      { ...l("employeur-jp", "Charges de l'employeur sur ton salaire"), every: "jp" },
      { ...l("gerante", "Paie de Christine"), every: "mois" },
      { ...l("arbitres", "Arbitres et matchs"), every: "saison" },
      { ...l("premiers-soins", "Premiers soins, glace et formation"), every: "saison" },
      { ...l("camps", "Collations, jeux et médailles des camps"), every: "saison" },
      { ...l("mcs", "MonClubSportif"), every: "an" },
      { ...l("site", "Site : Vercel et nom de domaine"), every: "mois" },
      { ...l("supabase", "Site : base de données et vidéos"), every: "mois" },
      { ...l("google", "Courriel Google"), every: "mois" },
      { ...l("claude", "Claude"), every: "mois" },
      { ...l("quickbooks", "QuickBooks"), every: "mois" },
      { ...l("telephone", "Téléphone"), every: "mois" },
      { ...l("deplacements", "Essence et transport du matériel"), every: "mois" },
      { ...l("banque", "Frais de banque"), every: "an" }
    ],
    months: 4,
    reserveCents: null,
    catchUp: { count: season === DEFAULT_LAUNCH_SEASON, skip: [] },
    validated: {}
  };
}

export function normalizeLaunch(raw: unknown, season: string): LaunchData {
  const d = defaultLaunch(season);
  if (!raw || typeof raw !== "object" || !Object.keys(raw).length) return d;
  const r = raw as Record<string, any>;
  const line = (x: any, i: number): MoneyLine => ({ id: idOf(x.id, i), label: str(x.label, 120), cents: centsOrNull(x.cents), estimate: x.estimate === true, url: link(x.url), note: str(x.note, 400) });
  const j = (r.jersey ?? {}) as Record<string, any>;
  const md = (r.mediaDay ?? {}) as Record<string, any>;
  return {
    mediaDay: {
      mode: MEDIA_DAY_MODES.some((m) => m.key === md.mode) ? md.mode : d.mediaDay.mode,
      on: isDate(md.on) ? md.on : null,
      place: str(md.place, 120),
      photographerCents: centsOrNull(md.photographerCents),
      placeCents: centsOrNull(md.placeCents),
      perGirlCents: centsOrNull(md.perGirlCents),
      sellCents: centsOrNull(md.sellCents),
      take: num(md.take, 0, 1, d.mediaDay.take),
      chosen: md.chosen === null || md.chosen === undefined ? null : Math.round(num(md.chosen, 0, 500, 0)),
      eliteShare: num(md.eliteShare, 0, 1, d.mediaDay.eliteShare),
      pick: typeof md.pick === "string" ? str(md.pick, 300) : d.mediaDay.pick,
      gets: typeof md.gets === "string" ? str(md.gets, 300) : d.mediaDay.gets
    },
    opensOn: isDate(r.opensOn) ? r.opensOn : null,
    startsOn: isDate(r.startsOn) ? r.startsOn : null,
    endsOn: isDate(r.endsOn) ? r.endsOn : null,
    coaches: Math.round(num(r.coaches, 0, 100, d.coaches)),
    newShare: num(r.newShare, 0, 1, d.newShare),
    demand: Object.fromEntries(Object.entries((r.demand ?? {}) as Record<string, unknown>).filter(([, v]) => typeof v === "string").slice(0, 60).map(([k, v]) => [k.slice(0, 60), String(v).slice(0, 160)])),
    goalPlayers: typeof r.goalPlayers === "number" && r.goalPlayers > 0 ? Math.round(num(r.goalPlayers, 1, 5000, 1)) : null,
    products: arr(r.products, 60).map((x, i) => {
      const b = x.buy && typeof x.buy === "object" && centsOrNull(x.buy.priceCents) !== null ? { optionId: str(x.buy.optionId, 40), priceCents: centsOrNull(x.buy.priceCents)!, shipCents: centsOrNull(x.buy.shipCents) ?? 0, duty: num(x.buy.duty, 0, 1, 0) } : null;
      return {
      id: idOf(x.id, i),
      name: str(x.name, 120),
      for: PRODUCT_FOR.some((f) => f.key === x.for) ? x.for : "joueuse",
      unitCents: b ? landed(b).totalCents : centsOrNull(x.unitCents),
      buy: b,
      estimate: x.estimate === true,
      qty: typeof x.qty === "number" && x.qty >= 0 ? Math.min(100_000, Math.round(x.qty)) : null,
      sellCents: centsOrNull(x.sellCents),
      take: num(x.take, 0, 1, 0),
      quality: str(x.quality, 120),
      supplier: str(x.supplier, 120),
      url: link(x.url),
      sample: SAMPLE_STATES.some((s) => s.key === x.sample) ? x.sample : "aucun",
      note: str(x.note, 400)
      };
    }),
    sizes: arr(r.sizes, 20).map((x) => ({ size: str(x.size, 30), qty: Math.round(num(x.qty, 0, 10_000, 0)) })),
    jersey: {
      body: color(j.body, d.jersey.body),
      accent: color(j.accent, d.jersey.accent),
      ink: color(j.ink, d.jersey.ink),
      shorts: color(j.shorts, d.jersey.shorts),
      socks: color(j.socks, d.jersey.socks),
      font: FONTS.includes(j.font) ? j.font : d.jersey.font,
      name: str(j.name, 16),
      number: str(j.number, 2).replace(/\D/g, ""),
      sponsors: Array.isArray(j.sponsors) ? j.sponsors.slice(0, 5).map((s: unknown) => str(s, 30)) : d.jersey.sponsors,
      pattern: ["uni", "cotes", "pointes"].includes(j.pattern) ? j.pattern : d.jersey.pattern
    },
    workshop: { minutes: num(r.workshop?.minutes, 0, 120, d.workshop.minutes), people: Math.max(1, Math.round(num(r.workshop?.people, 1, 50, d.workshop.people))), hourlyCents: centsOrNull(r.workshop?.hourlyCents) ?? 0 },
    delivery: { mode: DELIVERY_MODES.some((m) => m.key === r.delivery?.mode) ? r.delivery.mode : d.delivery.mode, perBoxCents: centsOrNull(r.delivery?.perBoxCents), estimate: r.delivery?.estimate === true },
    experience: arr(r.experience, 40).map((x, i) => ({ ...line(x, i), per: ["saison", "joueuse", "coach"].includes(x.per) ? x.per : "saison" })),
    discounts: arr(r.discounts, 20).map((x, i) => ({ id: idOf(x.id, i), label: str(x.label, 120), cents: centsOrNull(x.cents), families: Math.round(num(x.families, 0, 10_000, 0)), note: str(x.note, 400) })),
    taxes: r.taxes === "comprises" ? "comprises" : "ajoutees",
    loyalty: normalizeLoyalty(r.loyalty),
    ads: { adsCents: centsOrNull(r.ads?.adsCents), retargetCents: centsOrNull(r.ads?.retargetCents) },
    marketing: Array.isArray(r.marketing) ? arr(r.marketing, 40).map(line) : d.marketing,
    team: normalizeTeam(r.team, d.team),
    deals: normalizeDeals(r.deals),
    sharedPractices: typeof r.sharedPractices === "boolean" ? r.sharedPractices : d.sharedPractices,
    cash: normalizeCash(r.cash),
    channels: normalizeChannels(r.channels),
    groups: normalizeGroups(r.groups),
    milestones: normalizeMilestones(r.milestones, d.milestones),
    yearSalaryCents: centsOrNull(r.yearSalaryCents),
    concepts: normalizeConcepts(r.concepts),
    equipment: arr(r.equipment, 40).map(line),
    charges: arr(r.charges, 40).map((x, i) => ({ ...line(x, i), every: CHARGE_EVERY.some((e) => e.key === x.every) ? x.every : "saison" })),
    months: Math.round(num(r.months, 1, 12, d.months)),
    reserveCents: centsOrNull(r.reserveCents),
    catchUp: { count: typeof r.catchUp?.count === "boolean" ? r.catchUp.count : d.catchUp.count, skip: Array.isArray(r.catchUp?.skip) ? r.catchUp.skip.filter((x: unknown) => typeof x === "string").slice(0, 200).map((x: string) => x.slice(0, 80)) : [] },
    validated: Object.fromEntries(SECTIONS.map((s) => s.key).filter((k) => typeof r.validated?.[k] === "string").map((k) => [k, String(r.validated[k]).slice(0, 40)]))
  };
}

/** Champs de chaque section : un changement efface sa validation (et celle du résultat). */
export const SECTION_FIELDS: Record<SectionKey, (keyof LaunchData)[]> = {
  projets: ["opensOn", "startsOn", "endsOn", "coaches", "newShare", "demand", "milestones"],
  trousse: ["products", "goalPlayers"],
  chandail: ["jersey", "sizes", "workshop"],
  livraison: ["delivery"],
  experience: ["experience", "mediaDay"],
  clients: [],
  vecu: [],
  salaire: ["cash", "yearSalaryCents"],
  coachs: ["team"],
  voyage: [],
  budget: ["deals"],
  acquisition: ["discounts", "loyalty", "ads", "marketing", "channels"],
  materiel: ["equipment"],
  charges: ["charges", "months", "reserveCents", "taxes"],
  rattrapage: ["catchUp"],
  argent: []
};
export function keepValidations(before: LaunchData, after: LaunchData): LaunchData["validated"] {
  const out: LaunchData["validated"] = { ...before.validated };
  let changed = false;
  for (const { key } of SECTIONS) {
    if (SECTION_FIELDS[key].some((f) => JSON.stringify(before[f]) !== JSON.stringify(after[f]))) {
      delete out[key];
      changed = true;
    }
  }
  if (changed) delete out.argent;
  return out;
}

/* ── Calculs ─────────────────────────────────────────────── */

export interface Headcount {
  /** Inscriptions aux programmes (hors camps), au remplissage choisi. */
  players: number;
  /** Enfants au camp (une seule trousse même s'ils font plusieurs semaines). */
  campers: number;
  coaches: number;
  newcomers: number;
}

export function headcount(t: Pick<SeasonTotals, "lines">, weeksPerChild: Record<string, number>, d: Pick<LaunchData, "coaches" | "newShare">): Headcount {
  let players = 0;
  let campers = 0;
  for (const l of t.lines) {
    if (!l.included) continue;
    if (l.format === "camp") campers += l.count / Math.max(1, weeksPerChild[l.id] ?? 1);
    else players += l.count;
  }
  players = Math.round(players);
  return { players, campers: Math.ceil(campers), coaches: d.coaches, newcomers: Math.round(players * d.newShare) };
}

export interface ProductRow {
  product: LaunchProduct;
  /** Combien de personnes le reçoivent, et combien on en commande (10 % de plus, à la dizaine). */
  people: number;
  order: number;
  costCents: number | null;
  salesCents: number;
}

export function productRow(p: LaunchProduct, h: Headcount): ProductRow {
  const people = p.for === "joueuse" ? h.players : p.for === "nouvelle" ? h.newcomers : p.for === "camp" ? h.campers : p.for === "coach" ? h.coaches : Math.round(h.players * p.take);
  // Ce qu'on fabrique ou vend à la demande se commande au nombre exact ; ce qui se commande d'avance prend 10 % de plus.
  const order = p.qty ?? (people === 0 ? 0 : p.for === "coach" || p.for === "vente" ? people : jerseyOrderQuantity(people));
  const sold = p.for === "vente" ? Math.min(order, people) : 0;
  return { product: p, people, order, costCents: p.unitCents === null ? null : order * p.unitCents, salesCents: p.for === "vente" ? sold * (p.sellCents ?? 0) : 0 };
}

/** Les personnes à équiper quand JP vise un nombre de joueuses. */
export const goalHead = (h: Headcount, d: Pick<LaunchData, "goalPlayers" | "newShare">): Headcount => (d.goalPlayers === null ? h : { ...h, players: d.goalPlayers, newcomers: Math.round(d.goalPlayers * d.newShare) });

/** Les rabais qui comptent : l'offre « rabais ou box » remplace la ligne de parrainage, jamais les deux. */
export const activeDiscounts = (d: Pick<LaunchData, "discounts" | "loyalty">) => d.discounts.filter((x) => !(d.loyalty.on && x.id === "parrainage"));

export const chargeForSeason = (c: Pick<ChargeLine, "cents" | "every">, months: number, base: ChargeBase): number | null =>
  c.cents === null ? null : c.every === "ventes" || c.every === "coachs" || c.every === "jp" ? Math.round((base[c.every] * c.cents) / 10_000) : c.every === "mois" ? c.cents * months : c.every === "an" ? Math.round((c.cents * months) / 12) : c.cents;

export interface MediaDayMoney {
  girls: number;
  costCents: number;
  salesCents: number;
  missing: string[];
  /** Filles qu'il faut pour ne rien perdre, frais de carte déduits ; null = pas calculable ou jamais rentable. */
  breakEven: number | null;
}
/** Groupe choisi : combien de filles viennent des groupes élite, combien des autres. */
export function mediaDaySplit(md: Pick<MediaDay, "chosen" | "eliteShare">): { elite: number; others: number } {
  const n = md.chosen ?? 0;
  const elite = Math.round(n * md.eliteShare);
  return { elite, others: n - elite };
}

export function mediaDayMoney(md: MediaDay, players: number): MediaDayMoney {
  if (md.mode === "non") return { girls: 0, costCents: 0, salesCents: 0, missing: [], breakEven: null };
  const option = md.mode === "option";
  const group = md.mode === "groupe";
  const girls = group ? (md.chosen ?? 0) : option ? Math.round(players * md.take) : players;
  const costs: [string, number | null][] = [["photographe", md.photographerCents], ["lieu", md.placeCents], ["retouche et impression", md.perGirlCents]];
  const missing = [...(group && md.chosen === null ? ["Média day : nombre de filles"] : []), ...costs.filter(([, c]) => c === null).map(([l]) => `Média day : ${l}`), ...(option && md.sellCents === null ? ["Média day : prix de vente"] : [])];
  const fixed = (md.photographerCents ?? 0) + (md.placeCents ?? 0);
  const margin = option && !missing.length ? md.sellCents! * (1 - STRIPE_PERCENT) - md.perGirlCents! : 0;
  return { girls, costCents: fixed + girls * (md.perGirlCents ?? 0), salesCents: option ? girls * (md.sellCents ?? 0) : 0, missing, breakEven: margin > 0 ? Math.ceil(fixed / margin) : null };
}

export interface LaunchPost {
  key: string;
  label: string;
  /** Au moins ce montant : les articles sans prix ne sont pas comptés. */
  cents: number;
  /** Ce poste remplace ce montant, venu des fiches. */
  replacesCents: number;
  missing: string[];
  section: SectionKey;
}

export interface LaunchMoney {
  head: Headcount;
  products: ProductRow[];
  media: MediaDayMoney;
  /** Trousse d'une joueuse (articles « chaque joueuse » + livraison), sans les prix manquants. */
  kitCents: number;
  kitMissing: string[];
  posts: LaunchPost[];
  revenueCents: number;
  salesCents: number;
  /** Frais ajoutés aux versements des familles, et combien de versements. */
  planFeeCents: number;
  planPayments: number;
  discountCents: number;
  costCents: number;
  /** Ce sur quoi se calculent les charges en pourcentage. */
  chargeBase: ChargeBase;
  /** TPS et TVQ des ventes de la saison : jamais l'argent de l'académie. */
  taxCents: number;
  /** Ce que les taxes enlèvent au résultat : 0 quand la famille les paie en plus du prix. */
  taxOutCents: number;
  /** Frais de carte sur la partie taxes, déjà dans `costCents`. */
  taxFeeCents: number;
  jpSalaryCents: number;
  /** Ce que la dernière saison laisse à payer, déjà enlevé de `leftCents`. */
  catchUp: CatchUpMoney;
  /** Ce que la saison laisse à elle seule, avant le rattrapage. */
  seasonLeftCents: number;
  leftCents: number;
  reserveCents: number | null;
  /** Ce qui reste au-dessus de la réserve (négatif = il manque). */
  overReserveCents: number | null;
  /** Prix encore inconnus : tant qu'il y en a, le résultat est provisoire. */
  missing: string[];
  estimates: number;
  workshopHours: number;
  workshopDays: number;
}

/** Part des places remplies dans ce calcul. */
export const fillOf = (t: Pick<SeasonTotals, "lines" | "signups">) => {
  const places = t.lines.filter((l) => l.included).reduce((s, l) => s + l.capacity, 0);
  return places ? t.signups / places : 0;
};
/** Prix habituel d'un programme (sans les camps), d'après les fiches comptées. */
export const usualPrice = (t: Pick<SeasonTotals, "lines">) => {
  const p = t.lines.filter((l) => l.included && l.format !== "camp" && l.count);
  const n = p.reduce((s, l) => s + l.count, 0);
  return n ? Math.round(p.reduce((s, l) => s + l.revenueCents, 0) / n) : 0;
};

/** Pratiques données dans la saison, toutes les villes ensemble, sans les journées de camp. */
export const practicesOf = (t: Pick<SeasonTotals, "lines">) => t.lines.filter((l) => l.included && l.format !== "camp").reduce((s, l) => s + (l.sessions ?? 0), 0);

export function launchMoney(t: SeasonTotals, d: LaunchData, weeksPerChild: Record<string, number> = {}, facts: CatchUpFacts | null = null): LaunchMoney {
  const head = headcount(t, weeksPerChild, d);
  const products = d.products.map((p) => productRow(p, head));
  const post = (k: string) => t.budget.find((b) => b.key === k)?.cents ?? 0;

  const boxes = head.players;
  const deliveryCents = d.delivery.mode === "pratique" ? 0 : d.delivery.perBoxCents;
  const perPlayer = products.filter((r) => r.product.for === "joueuse");
  const kitMissing = [...perPlayer.filter((r) => r.product.unitCents === null).map((r) => r.product.name), ...(deliveryCents === null ? ["Livraison d'une boîte"] : [])];
  const kitCents = perPlayer.reduce((s, r) => s + (r.product.unitCents ?? 0), 0) + (deliveryCents ?? 0);

  // Un article sans destinataire (ex. chandail de camp sans camp) ne manque à personne.
  const wanted = products.filter((r) => r.order > 0 || r.product.for === "joueuse");
  const productMissing = wanted.filter((r) => r.costCents === null).map((r) => r.product.name);
  const kitSet = d.products.some((p) => p.unitCents !== null && p.for !== "vente");
  const trousse = products.reduce((s, r) => s + (r.costCents ?? 0), 0);

  // Travail d'une personne pour monter et imprimer une boîte ; les personnes en même temps raccourcissent la journée.
  const workshopHours = (boxes * d.workshop.minutes) / 60;
  const workshopDays = Math.ceil(workshopHours / d.workshop.people / 6);
  const workCents = Math.round(workshopHours * d.workshop.hourlyCents);

  const experience = d.experience.map((x) => ({ x, n: x.per === "joueuse" ? head.players : x.per === "coach" ? head.coaches : 1 }));
  const media = mediaDayMoney(d.mediaDay, head.players);
  const ads = [d.ads.adsCents, d.ads.retargetCents];
  const adsSet = [...ads, ...d.marketing.map((x) => x.cents)].some((c) => c !== null);
  const team = teamMoney(d.team, head.coaches, t.coachHourlyCents ?? 0, practicesOf(t));
  const equipSet = d.equipment.some((x) => x.cents !== null);
  const chargeBase: ChargeBase = { ventes: t.revenueCents, coachs: post("coaches"), jp: t.jpSalaryCents };
  const charges = d.charges.map((c) => ({ c, cents: chargeForSeason(c, d.months, chargeBase) }));
  const chargesSet = charges.some((x) => x.cents !== null);

  const loyalty = loyaltyCost(d.loyalty);
  const commissions = commissionCents(d.channels, usualPrice(t));

  const posts: LaunchPost[] = [
    { key: "terrain", label: "Terrains et gymnases", cents: post("field"), replacesCents: 0, missing: [], section: "projets" },
    { key: "coachs", label: "Éducateurs", cents: post("coaches"), replacesCents: 0, missing: [], section: "projets" },
    { key: "equipe", label: "Formation et fidélisation des coachs", cents: team.cents, replacesCents: 0, missing: team.missing, section: "coachs" },
    { key: "autres", label: "Assurance, Stripe et autres coûts des programmes", cents: post("insurance") + post("stripe") + post("other"), replacesCents: 0, missing: [], section: "projets" },
    { key: "trousse", label: "Trousses, camps, coachs et articles à vendre", cents: kitSet ? trousse : post("kit"), replacesCents: kitSet ? post("kit") : 0, missing: productMissing, section: "trousse" },
    { key: "livraison", label: "Montage et livraison", cents: workCents + boxes * (deliveryCents ?? 0), replacesCents: 0, missing: deliveryCents === null ? ["Livraison d'une boîte"] : [], section: "livraison" },
    { key: "experience", label: "Expérience et bonus", cents: experience.reduce((s, { x, n }) => s + (x.cents ?? 0) * n, 0), replacesCents: 0, missing: [...d.experience.filter((x) => x.cents === null).map((x) => x.label)], section: "experience" },
    ...(d.mediaDay.mode === "non" ? [] : [{ key: "mediaday", label: "Média day", cents: media.costCents, replacesCents: 0, missing: media.missing, section: "experience" as const }]),
    ...(d.loyalty.on ? [{ key: "fidelite", label: "Box de Noël gagnées", cents: loyalty.boxesCents, replacesCents: 0, missing: d.loyalty.boxCents === null && loyalty.boxes ? ["Box de Noël"] : [], section: "acquisition" as const }] : []),
    { key: "pub", label: "Pub et contenu", cents: adsSet ? (d.ads.adsCents ?? 0) + (d.ads.retargetCents ?? 0) + d.marketing.reduce((x, y) => x + (y.cents ?? 0), 0) : post("marketing"), replacesCents: adsSet ? post("marketing") : 0, missing: [...(d.ads.adsCents === null ? ["Pub"] : []), ...(d.ads.retargetCents === null ? ["Reciblage"] : []), ...d.marketing.filter((x) => x.cents === null).map((x) => x.label)], section: "acquisition" },
    ...(commissions.total ? [{ key: "commissions", label: "Commissions de référence", cents: commissions.total, replacesCents: 0, missing: [], section: "acquisition" as const }] : []),
    { key: "materiel", label: "Matériel", cents: equipSet ? d.equipment.reduce((s, x) => s + (x.cents ?? 0), 0) : post("equipment"), replacesCents: equipSet ? post("equipment") : 0, missing: d.equipment.filter((x) => x.cents === null).map((x) => x.label), section: "materiel" },
    { key: "charges", label: "Charges de l'entreprise", cents: chargesSet ? charges.reduce((s, x) => s + (x.cents ?? 0), 0) : post("charges"), replacesCents: chargesSet ? post("charges") : 0, missing: d.charges.filter((c) => c.cents === null).map((c) => c.label), section: "charges" }
  ];

  const salesCents = products.reduce((s, r) => s + r.salesCents, 0) + media.salesCents;
  const discountCents = activeDiscounts(d).reduce((s, x) => s + (x.cents ?? 0) * x.families, 0) + (d.loyalty.on ? loyalty.welcomeCents + loyalty.rebateCents : 0);
  // Frais des versements : un revenu de plus, comptés seulement quand JP a dit quelle part des familles les prend.
  const fees = planFees(head.players, d.cash.plan, d.opensOn, d.startsOn, presaleShare(d.cash.presale, fillOf(t)));
  const revenueCents = t.revenueCents + salesCents + fees.cents - discountCents;
  const within = d.taxes === "comprises";
  const taxCents = within ? revenueCents - Math.round(revenueCents / (1 + SALES_TAX_RATE)) : Math.round(revenueCents * SALES_TAX_RATE);
  // Taxes en plus du prix : la carte prend aussi ses frais sur elles. Comprises : les frais sont déjà comptés.
  const taxFeeCents = within ? 0 : Math.round(taxCents * STRIPE_PERCENT);
  const taxOutCents = within ? taxCents : 0;
  const costCents = posts.reduce((s, p) => s + p.cents, 0) + Math.round((salesCents + fees.cents) * STRIPE_PERCENT) + taxFeeCents;
  const seasonLeftCents = revenueCents - costCents - taxOutCents - t.jpSalaryCents;
  const catchUp = catchUpMoney(facts, d.catchUp);
  const leftCents = seasonLeftCents - catchUp.totalCents;
  const estimates = d.charges.filter((c) => c.estimate && c.cents !== null).length + d.products.filter((p) => p.estimate && p.unitCents !== null).length + d.equipment.filter((p) => p.estimate && p.cents !== null).length + (d.delivery.estimate && d.delivery.perBoxCents !== null ? 1 : 0);
  return {
    head,
    products,
    media,
    kitCents,
    kitMissing,
    posts,
    revenueCents,
    salesCents,
    planFeeCents: fees.cents,
    planPayments: fees.payments,
    discountCents,
    costCents,
    chargeBase,
    taxCents,
    taxOutCents,
    taxFeeCents,
    jpSalaryCents: t.jpSalaryCents,
    catchUp,
    seasonLeftCents,
    leftCents,
    reserveCents: d.reserveCents,
    overReserveCents: d.reserveCents === null ? null : leftCents - d.reserveCents,
    missing: [...posts.flatMap((p) => p.missing), ...activeDiscounts(d).filter((x) => x.cents === null).map((x) => `Rabais : ${x.label}`), ...(d.reserveCents === null ? ["Réserve de la compagnie"] : []), ...catchUp.missing],
    estimates,
    workshopHours,
    workshopDays
  };
}

/* ── Places : ce que les sondages ont déjà rempli ─────────── */

export interface SeatBar {
  sure: number;
  probable: number;
  free: number;
  over: number;
}
/** Sûres (bleu), probables (bleu pâle), libres. Une demande plus grande que les places se voit dans `over`. */
export function seatBar(capacity: number, sure: number, probable: number): SeatBar {
  const s = Math.min(capacity, sure);
  const p = Math.min(capacity - s, probable);
  return { sure: s, probable: p, free: Math.max(0, capacity - s - p), over: Math.max(0, sure + probable - capacity) };
}

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\bst\b/g, "saint").trim();
const CITIES = ["rosemere", "saint jerome", "prevost", "terrebonne", "blainville", "sainte therese", "boisbriand", "mirabel"];
const DAY = ["", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
/** Devine la plage du sondage d'une fiche : même ville, et si possible même jour. JP peut toujours changer. */
export function guessDemand(project: { name: string; location: string; days: number[]; format: string }, options: { value: string; label: string }[]): string | null {
  if (project.format === "camp") return !/camp/i.test(project.name) ? null : options.find((o) => /camp de jour/i.test(o.label) && !o.value.includes("|"))?.value ?? null;
  const text = plain(`${project.name} ${project.location}`);
  const city = CITIES.find((c) => text.includes(c));
  if (!city) return null;
  const inCity = options.filter((o) => o.value.includes("|") && plain(o.label).includes(city));
  return (inCity.find((o) => project.days.some((d) => plain(o.label).includes(DAY[d]))) ?? (inCity.length === 1 ? inCity[0] : null))?.value ?? null;
}

/* ── Prêt à lancer ? ──────────────────────────────────────── */

export interface Gate {
  section: SectionKey;
  label: string;
  ok: boolean;
  detail: string;
}
export interface GateProject {
  id: string;
  name: string;
  live: boolean;
  included: boolean;
  decided: boolean;
  priceCents: number;
  capacity: number;
  hasPlace: boolean;
  hasDates: boolean;
  hasCoaches: boolean;
  verdict: "go" | "risque" | "no-go";
}

export const projectGaps = (p: GateProject): string[] => [
  ...(p.hasPlace ? [] : ["le lieu"]),
  ...(p.hasDates ? [] : ["les dates et l'heure"]),
  ...(p.hasCoaches ? [] : ["les coachs"]),
  ...(p.priceCents > 0 ? [] : ["le prix"]),
  ...(p.capacity > 0 ? [] : ["les places"]),
  ...(p.decided ? [] : ["ta décision « On y va »"])
];

const few = (list: string[], n = 3) => `${list.slice(0, n).join(", ")}${list.length > n ? ` et ${list.length - n} de plus` : ""}`;

/** Où en sont les problèmes des parents (parent-irritants.ts) ; null = lecture impossible. */
export interface VoiceProgress {
  problems: number;
  settled: number;
  toRead: number;
}

export function launchGates(projects: GateProject[], d: LaunchData, m: LaunchMoney, voices: VoiceProgress | null = null, salary: { want: boolean; shortIn: string | null } | null = null): Gate[] {
  const live = projects.filter((p) => p.live && p.included);
  const gaps = live.filter((p) => projectGaps(p).length);
  const noGo = live.filter((p) => p.verdict === "no-go");
  const byPost = (k: SectionKey) => m.posts.filter((p) => p.section === k).flatMap((p) => p.missing);
  const samples = m.products.filter((r) => r.product.for === "joueuse" && ["chandail", "short", "bas"].includes(r.product.id) && r.product.sample !== "valide").map((r) => r.product.name);
  const sized = d.sizes.reduce((s, x) => s + x.qty, 0);
  const jerseys = m.products.find((r) => r.product.id === "chandail")?.order ?? 0;
  const validated = SECTIONS.filter((s) => !d.validated[s.key]);
  const team = teamGaps(d.team);
  // Les trois plus grosses dépenses doivent avoir un prix écrit : c'est là que le salaire se perd.
  const big = [...m.posts].sort((a, b) => b.cents - a.cents).slice(0, 3).filter((p) => p.cents > 0 && !d.deals[p.key]?.confirmedOn);
  return [
    { section: "clients", label: "Chaque problème des parents a une réponse", ok: voices !== null && voices.settled === voices.problems, detail: voices ? `${voices.settled} problèmes réglés sur ${voices.problems}.` : "Lecture impossible pour l'instant." },
    { section: "clients", label: "Chaque commentaire est lu", ok: voices !== null && !voices.toRead, detail: voices ? (voices.toRead ? `${voices.toRead} commentaires à lire.` : "Tout est lu.") : "Lecture impossible pour l'instant." },
    { section: "coachs", label: "Garder, trouver, former et évaluer : c'est prévu et daté", ok: !team.length, detail: team.length ? `Il manque : ${few(team)}` : "Prévu et daté." },
    { section: "coachs", label: "Chaque idée retenue a son prix", ok: !byPost("coachs").length, detail: byPost("coachs").length ? few(byPost("coachs")) : "Tout est chiffré." },
    { section: "salaire", label: "Ton salaire tient chaque mois", ok: Boolean(salary?.want && !salary.shortIn), detail: !salary ? "Choisis l'ouverture, le début et la fin de la saison." : !salary.want ? "Écris ce que tu veux te payer sur un an." : salary.shortIn ? "L'argent manque avant la fin de l'année." : "Il reste toujours assez d'argent en banque." },
    { section: "budget", label: "Les 3 plus grosses dépenses ont un prix écrit", ok: !big.length, detail: big.length ? `Reste : ${few(big.map((p) => p.label))}` : "Prix confirmés." },
    { section: "projets", label: "Chaque programme a son lieu, ses dates, ses coachs, son prix et ta décision", ok: live.length > 0 && !gaps.length, detail: !live.length ? "Aucun programme compté." : gaps.length ? few(gaps.map((p) => `${p.name} (${projectGaps(p)[0]})`), 2) : `${live.length} programmes complets.` },
    { section: "projets", label: "Aucun programme ne perd d'argent", ok: live.length > 0 && !noGo.length, detail: noGo.length ? few(noGo.map((p) => p.name)) : "Verdicts corrects." },
    { section: "projets", label: "Les dates de la saison", ok: Boolean(d.opensOn && d.startsOn && d.endsOn && d.opensOn <= d.startsOn && d.startsOn < d.endsOn), detail: d.opensOn && d.startsOn && d.endsOn ? "Ouverture, début, fin." : "Ouverture des inscriptions, début ou fin à mettre." },
    { section: "trousse", label: "Chaque article a un vrai prix", ok: !byPost("trousse").length, detail: byPost("trousse").length ? few(byPost("trousse")) : "Tout est chiffré." },
    { section: "trousse", label: "La qualité est vue et validée (chandail, short, bas)", ok: !samples.length, detail: samples.length ? `Échantillon à valider : ${few(samples)}` : "Échantillons validés." },
    { section: "chandail", label: "Les tailles couvrent la commande", ok: jerseys > 0 && sized >= jerseys, detail: `${sized} chandails répartis sur ${jerseys}.` },
    { section: "livraison", label: "Le coût d'une livraison est connu", ok: !byPost("livraison").length, detail: byPost("livraison").length ? "Prix par boîte à mettre." : "Chiffré." },
    { section: "experience", label: "Les bonus et cadeaux sont chiffrés", ok: !byPost("experience").length, detail: byPost("experience").length ? few(byPost("experience")) : "Chiffrés." },
    { section: "acquisition", label: "Les rabais et la pub sont décidés", ok: !byPost("acquisition").length && activeDiscounts(d).every((x) => x.cents !== null), detail: few([...byPost("acquisition"), ...activeDiscounts(d).filter((x) => x.cents === null).map((x) => x.label)]) || "Décidés." },
    { section: "materiel", label: "Le matériel est chiffré", ok: !byPost("materiel").length, detail: byPost("materiel").length ? few(byPost("materiel")) : "Chiffré." },
    { section: "charges", label: "Les charges et la réserve sont connues", ok: !byPost("charges").length && d.reserveCents !== null, detail: few([...byPost("charges"), ...(d.reserveCents === null ? ["réserve minimum"] : [])]) || "Connues." },
    { section: "rattrapage", label: "On sait ce que la dernière saison laisse à payer", ok: !m.catchUp.missing.length, detail: m.catchUp.missing.length ? `Il manque : ${few(m.catchUp.missing)}` : d.catchUp.count ? "Connu et compté." : "Pas compté dans cette saison." },
    { section: "argent", label: "Après tout, la réserve de la compagnie est là", ok: m.overReserveCents !== null && m.overReserveCents >= 0, detail: m.overReserveCents === null ? "Réserve à fixer." : m.overReserveCents >= 0 ? "Oui." : "Il en manque." },
    { section: "argent", label: "Chaque section est validée par toi", ok: !validated.length, detail: validated.length ? `Reste : ${few(validated.map((s) => s.title))}` : "Tout est validé." }
  ];
}

/* ── Conseils chiffrés ───────────────────────────────────── */

export interface Lever {
  title: string;
  detail: string;
  /** Effet sur ce qui reste dans la compagnie. */
  gainCents: number;
}

export function launchLevers(t: SeasonTotals, d: LaunchData, m: LaunchMoney, next: { leftCents: number; label: string } | null, averagePriceCents: number): Lever[] {
  const out: Lever[] = [];
  const n = t.signups;
  if (n > 0) {
    out.push({ title: "Monter chaque prix de 25 $", detail: `${n} inscriptions, frais de carte déduits. À justifier par la trousse et le suivi, pas par les coûts.`, gainCents: Math.round(n * 2500 * (1 - STRIPE_PERCENT)) });
    const extra = d.products.find((p) => p.for === "vente" && p.sellCents !== null && p.unitCents !== null && p.sellCents > p.unitCents);
    if (extra) {
      const add = Math.round(m.head.players * 0.1);
      out.push({ title: `Vendre « ${extra.name} » à 10 % de joueuses de plus`, detail: `${add} de plus, offert au moment de payer l'inscription.`, gainCents: add * (extra.sellCents! - extra.unitCents! - Math.round(extra.sellCents! * STRIPE_PERCENT)) });
    }
    if (next && next.leftCents > m.leftCents) out.push({ title: `Remplir à ${next.label}`, detail: "Le moteur le plus fort : les places vides coûtent déjà le terrain et les coachs.", gainCents: next.leftCents - m.leftCents });
  }
  const big = [...m.posts].filter((p) => p.key !== "coachs" && p.cents > 0).sort((a, b) => b.cents - a.cents)[0];
  if (big) out.push({ title: `Négocier 10 % sur : ${big.label.toLowerCase()}`, detail: "Ton plus gros poste après les coachs.", gainCents: Math.round(big.cents * 0.1) });
  if (averagePriceCents >= 40_000) out.push({ title: "Offrir l'été et l'hiver ensemble, payables par mois", detail: "Ne change pas le profit de l'été, mais chaque famille qui dit oui est déjà inscrite pour l'hiver.", gainCents: 0 });
  return out.sort((a, b) => b.gainCents - a.gainCents);
}

/** « ete-2027 », « hiver-2027-2028 ». */
export const seasonSlug = (label: string) => plain(label).replace(/\s+/g, "-");

/** Les dates de chaque séance d'une fiche : du début à la fin, les jours cochés, sauf les congés. */
export function sessionDates(i: Pick<LaunchInputs, "startDate" | "endDate" | "days" | "skipDates" | "sessions" | "format">): string[] {
  if (!i.startDate || !i.days.length) return [];
  const out: string[] = [];
  const skip = new Set(i.skipDates);
  const max = i.format === "camp" ? 200 : Math.max(1, i.sessions || 200);
  const end = i.endDate ? Date.parse(`${i.endDate}T12:00:00Z`) : Date.parse(`${i.startDate}T12:00:00Z`) + 366 * 86_400_000;
  for (let t = Date.parse(`${i.startDate}T12:00:00Z`); t <= end && out.length < max; t += 86_400_000) {
    const d = new Date(t);
    const iso = d.toISOString().slice(0, 10);
    if (i.days.includes(d.getUTCDay() || 7) && !skip.has(iso)) out.push(iso);
  }
  return out;
}

/** Pourquoi on ne peut pas encore basculer ; null = on peut. */
export function switchBlocker(v: { createdAt: string | null; switchedAt: string | null; seasonId: string | null; today: string; active: { label: string; endsOn: string | null } | null }): string | null {
  if (v.switchedAt) return "Déjà fait.";
  if (!v.createdAt || !v.seasonId) return "La saison n'est pas encore créée.";
  if (!v.active) return "Aucune saison en cours trouvée.";
  if (!v.active.endsOn) return `${v.active.label} n'a pas de date de fin.`;
  if (v.today <= v.active.endsOn) return `Possible dès le lendemain du ${v.active.endsOn} : d'ici là, les pratiques, les présences et l'espace des familles suivent « ${v.active.label} ».`;
  return null;
}
