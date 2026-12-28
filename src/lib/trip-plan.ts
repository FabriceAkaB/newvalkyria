/** Voyage de l'académie (JP, 22 déc. 2026) : combien ça coûte à un parent, d'après le devis de l'organisateur, et de
 *  combien les levées de fonds et les tournois organisés baissent ce prix. L'argent du voyage est aux familles : il ne
 *  compte jamais dans le résultat d'une saison. Règles pures, testées ; les montants du devis vivent en base. */

export interface TripGroup {
  label: string;
  girls: number;
}
export interface TripTournament {
  id: string;
  label: string;
  when: string;
  teams: number;
  feeCents: number;
  /** Commanditaires, cantine, tirages. */
  otherCents: number;
  costCents: number;
}
export interface TripInstallment {
  label: string;
  date: string;
  /** En euros (cents), par joueuse. */
  playerEurCents: number;
}
export interface TripPlan {
  title: string;
  from: string | null;
  to: string | null;
  organizer: string;
  groups: TripGroup[];
  playerEurCents: number;
  adultEurCents: number;
  /** Adultes qui encadrent, payés par le groupe. */
  adults: number;
  /** Dollars canadiens pour 1 euro. */
  rate: number;
  rateNote: string;
  /** Coussin si l'euro monte avant le paiement (0,05 = 5 %). */
  euroCushion: number;
  flightCents: number;
  flightNote: string;
  insuranceCents: number;
  /** Imprévus sur le total. */
  contingency: number;
  installments: TripInstallment[];
  tournaments: TripTournament[];
  /** Autres levées de fonds déjà prévues ou reçues. */
  fundsCents: number;
  /** Nombre de paiements mensuels offerts aux parents. */
  months: number;
  toConfirm: { id: string; label: string; done: boolean }[];
  documentPath: string | null;
  documentName: string;
  /** Matchs amicaux joués avant le tournoi final. */
  friendlies: number;
  /** Le comité de parents est formé. */
  committeeReady: boolean;
}

/** Le cadre du voyage en France 2028 (JP, 27 déc. 2026) : Élite 2015 et 2016 seulement. */
export const TRIP_FRAME = {
  years: ["2015", "2016"],
  min: 30,
  max: 40,
  committee: "février 2027",
  rules: [
    ["Pour qui", "Seulement les joueuses Élite 2015 et 2016. De 30 à 40 filles : 30 au minimum pour partir, 40 idéalement."],
    ["Optionnel", "Chaque famille choisit d'y participer ou non. Le voyage est hors des frais de saison et a sa propre cagnotte."],
    ["Sur place", "Des matchs amicaux, puis un tournoi final. Départ pendant la relâche de mars 2028."],
    ["Comité de parents", "Formé dès février 2027 pour mener les levées de fonds pendant l'Été 2027 et l'Hiver 2027-2028."],
    ["Financement", "Des tournois organisés par New Valkyria et des levées de fonds régulières. Tout va dans la cagnotte du voyage."],
    ["Engagement d'un an", "Une joueuse inscrite au projet qui reste une année complète part en France. Si elle quitte avant un an, sa part levée reste dans la cagnotte et est partagée également entre les filles qui partent. Règlement signé par la famille dès le début."]
  ] as const
};

/** Garde seulement les Élite 2015 et 2016. Sans aucun de ces groupes, on part de 20 + 20. */
export function eliteTrip(p: TripPlan): TripPlan {
  const groups = TRIP_FRAME.years.map((y) => {
    const g = p.groups.find((x) => x.label.includes(y));
    return { label: `Élite ${y}`, girls: g ? g.girls : 0 };
  });
  const any = p.groups.some((g) => TRIP_FRAME.years.some((y) => g.label.includes(y)));
  return { ...p, groups: any ? groups : groups.map((g) => ({ ...g, girls: 20 })) };
}

const int = (x: unknown, max = 100_000_000) => {
  const n = Math.round(Number(x));
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
};
const frac = (x: unknown) => {
  const n = Number(x);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 1) : 0;
};
const text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
const iso = (x: unknown) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null);
const list = (x: unknown, max: number) => (Array.isArray(x) ? x.slice(0, max) : []) as Record<string, unknown>[];

export function normalizeTrip(raw: unknown): TripPlan {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rate = Number(r.rate);
  return {
    title: text(r.title, 80),
    from: iso(r.from),
    to: iso(r.to),
    organizer: text(r.organizer, 200),
    groups: list(r.groups, 6).map((g) => ({ label: text(g.label, 40), girls: int(g.girls, 200) })),
    playerEurCents: int(r.playerEurCents),
    adultEurCents: int(r.adultEurCents),
    adults: int(r.adults, 40),
    rate: Number.isFinite(rate) && rate > 0 && rate < 10 ? rate : 0,
    rateNote: text(r.rateNote, 160),
    euroCushion: frac(r.euroCushion),
    flightCents: int(r.flightCents),
    flightNote: text(r.flightNote, 200),
    insuranceCents: int(r.insuranceCents),
    contingency: frac(r.contingency),
    installments: list(r.installments, 6).map((i) => ({ label: text(i.label, 60), date: iso(i.date) ?? "", playerEurCents: int(i.playerEurCents) })),
    tournaments: list(r.tournaments, 8).map((t, i) => ({ id: text(t.id, 40) || `t${i}`, label: text(t.label, 80), when: text(t.when, 60), teams: int(t.teams, 200), feeCents: int(t.feeCents), otherCents: int(t.otherCents), costCents: int(t.costCents) })),
    fundsCents: int(r.fundsCents),
    months: Math.max(1, int(r.months, 24)),
    toConfirm: list(r.toConfirm, 20).map((c, i) => ({ id: text(c.id, 40) || `c${i}`, label: text(c.label, 240), done: c.done === true })),
    documentPath: text(r.documentPath, 200) || null,
    documentName: text(r.documentName, 160),
    friendlies: r.friendlies === undefined ? 2 : int(r.friendlies, 10),
    committeeReady: r.committeeReady === true
  };
}

export const tournamentNet = (t: TripTournament) => t.teams * t.feeCents + t.otherCents - t.costCents;

export interface TripCost {
  girls: number;
  /** Lignes d'une joueuse, en dollars canadiens. */
  lines: { label: string; detail: string; cents: number }[];
  /** Prix complet d'une joueuse, sans aucune levée de fonds. */
  grossCents: number;
  groupCents: number;
  tournamentsCents: number;
  raisedCents: number;
  raisedPerGirlCents: number;
  parentCents: number;
  monthlyCents: number;
  /** Prix d'un parent si rien, la moitié ou tout ce qui est prévu est ramassé. */
  scenarios: { label: string; parentCents: number }[];
  /** Ce qu'il manque pour chiffrer. */
  missing: string[];
}

export function computeTrip(p: TripPlan): TripCost {
  const girls = p.groups.reduce((s, g) => s + g.girls, 0);
  const cad = (eur: number) => Math.round(eur * p.rate * (1 + p.euroCushion));
  const adultEach = cad(p.adultEurCents) + p.flightCents + p.insuranceCents;
  const adultShare = girls ? Math.round((adultEach * p.adults) / girls) : 0;
  const base = [
    { label: "Séjour à Paris", detail: `${(p.playerEurCents / 100).toLocaleString("fr-CA")} € au taux de ${String(p.rate).replace(".", ",")}${p.euroCushion ? `, plus ${Math.round(p.euroCushion * 100)} % si l'euro monte` : ""}`, cents: cad(p.playerEurCents) },
    { label: "Billet d'avion", detail: p.flightNote, cents: p.flightCents },
    { label: "Assurance voyage", detail: "estimation", cents: p.insuranceCents },
    { label: "Sa part des accompagnateurs", detail: `${p.adults} adultes, partagés entre ${girls} filles`, cents: adultShare }
  ];
  const before = base.reduce((s, l) => s + l.cents, 0);
  const extra = Math.round(before * p.contingency);
  const lines = [...base, { label: "Imprévus", detail: `${Math.round(p.contingency * 100)} %`, cents: extra }];
  const grossCents = before + extra;
  // Un tournoi qui perd de l'argent coûte au groupe : il n'est jamais ramené à zéro.
  const tournamentsCents = p.tournaments.reduce((s, t) => s + tournamentNet(t), 0);
  const raisedCents = tournamentsCents + p.fundsCents;
  const at = (share: number) => (girls ? Math.max(0, grossCents - Math.round((raisedCents * share) / girls)) : grossCents);
  const parentCents = at(1);
  return {
    girls,
    lines,
    grossCents,
    groupCents: grossCents * girls,
    tournamentsCents,
    raisedCents,
    raisedPerGirlCents: girls ? Math.round(raisedCents / girls) : 0,
    parentCents,
    monthlyCents: Math.ceil(parentCents / p.months),
    scenarios: [
      { label: "Rien n'est ramassé", parentCents: at(0) },
      { label: "La moitié est ramassée", parentCents: at(0.5) },
      { label: "Tout est ramassé", parentCents }
    ],
    missing: [...(girls ? [] : ["nombre de filles"]), ...(p.playerEurCents ? [] : ["prix par joueuse"]), ...(p.rate ? [] : ["taux de l'euro"]), ...(p.flightCents ? [] : ["billet d'avion"]), ...(p.adults ? [] : ["accompagnateurs"])]
  };
}
