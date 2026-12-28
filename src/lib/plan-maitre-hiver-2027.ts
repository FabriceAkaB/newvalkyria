import { EMPLOYER_TAX, STRIPE_FIXED, STRIPE_PCT } from "@/lib/plan-maitre-ete-2027";
import { fieldUse, type FieldGroup } from "@/lib/venue-dimensions";

/** Plan maître Hiver 2027-2028 (JP, 27 déc. 2026) : New Valkyria (filles) et les activités perso de JP, chacune avec son propre résultat.
 *  Les frais fixes de l'hiver viennent du lancement, jamais écrits ici. Pur, testé. */

export type Side = "nv" | "perso";
export type ShareKey = "capacity" | "split";
export const GYM_CAP = 12;
export const BOYS_VISIT_FEE = 175;
export const F1_PRICE = 660;
export const F2_PRICE = 930;
export const ELITE_PRICE = 1050;
export const RESERVE = 0.2;
export const NET_SHARE = 0.72;

export interface WinterRow {
  id: string;
  side: Side;
  name: string;
  price: string;
  format: string;
  cap: number;
  enrolled: number;
  revenue: number;
  /** Part des revenus payée par les équipes visiteuses. */
  visitors: number;
  venue: number;
  coach: number;
  other: number;
  stripe: number;
  cost: number;
  profit: number;
  margin: number;
}

const stripe = (rev: number, n: number) => rev * STRIPE_PCT + n * STRIPE_FIXED;
function row(x: Omit<WinterRow, "cost" | "profit" | "margin" | "visitors"> & { visitors?: number }): WinterRow {
  const cost = x.venue + x.coach + x.other + x.stripe;
  const profit = x.revenue - cost;
  return { ...x, visitors: x.visitors ?? 0, cost, profit, margin: x.revenue > 0 ? profit / x.revenue : 0 };
}

export interface WinterOptions { fill: number; share?: ShareKey; oppFee?: number }

export function winterRows({ fill, share = "capacity", oppFee = 250 }: WinterOptions): WinterRow[] {
  const n = (cap: number) => Math.round(cap * fill);
  const out: WinterRow[] = [];

  const e = n(40);
  out.push(row({ id: "elite", side: "nv", name: "Académie Élite 2015 et 2016 (2 × 20)", price: "1 050 $ + taxes (175 $/mois × 6)", format: "Dimanche Terrebonne 2 h 30 : 1 h 30 pratique + 1 h match · futsal en semaine", cap: 40, enrolled: e, revenue: e * ELITE_PRICE, venue: 16 * 1.5 * 215 + 22 * 2 * 1.5 * 35, coach: (24 * 35 + 24 * 25 + 66 * 35) * EMPLOYER_TAX, other: e * 55 + 750, stripe: stripe(e * ELITE_PRICE, e * 6) }));

  const pre = n(72);
  const n2 = share === "split" ? Math.round(pre * 0.5) : Math.min(68, n(68), pre);
  const n1 = pre - n2;
  const sharedVenue = 5 * 22 * 1.5 * 35 + 6 * 4 * 35;
  const sharedCoach = 6 * 22 * 1.5 * 30 * EMPLOYER_TAX + 6 * 4 * 25 * EMPLOYER_TAX;
  const sharedOther = pre * 45 + 900 + 6 * 100 + 200;
  const w1 = pre ? n1 / pre : 0;
  const w2 = pre ? n2 / pre : 0;
  out.push(row({ id: "pre-f1", side: "nv", name: "Pré-académie Formule 1 · gymnase + ligue interne", price: "660 $ + taxes (≤ 675 $)", format: `22 × 1 h 30 · ${GYM_CAP} max par gymnase · ligue interne 5v5 futsal le samedi de jour`, cap: share === "split" ? 36 : 4, enrolled: n1, revenue: n1 * F1_PRICE, venue: sharedVenue * w1, coach: sharedCoach * w1, other: sharedOther * w1, stripe: stripe(n1 * F1_PRICE, n1 * 6) }));
  out.push(row({ id: "pre-f2", side: "nv", name: "Pré-académie Formule 2 · + synthétique", price: "930 $ + taxes (660 $ + 270 $ de synthétique)", format: "Formule 1 + CMR samedi 8 h 15–9 h 45, un samedi sur deux · bail CMR seulement après 55 à 60 préventes", cap: share === "split" ? 36 : 68, enrolled: n2, revenue: n2 * F2_PRICE, venue: sharedVenue * w2 + (n2 ? 17 * 1.5 * 202 : 0), coach: sharedCoach * w2 + (n2 ? 3 * 25.5 * 35 * EMPLOYER_TAX : 0), other: sharedOther * w2, stripe: stripe(n2 * F2_PRICE, n2 * 6) }));

  const games = n(52);
  out.push(row({ id: "terrebonne", side: "nv", name: "Matchs Élite Terrebonne", price: `210 $ par fille · ${oppFee} $ par match visiteur`, format: `16 dimanches (1 h de match) + 5 journées « Équipes de loin » · ${games} matchs visiteurs`, cap: 40, enrolled: e, revenue: e * 210 + games * oppFee, visitors: games * oppFee, venue: (16 + 5 * 2.5) * 215, coach: 28.5 * 25 * EMPLOYER_TAX, other: games * 40 + 250, stripe: stripe(e * 210, e) + stripe(games * oppFee, games) }));

  const camp = n(36);
  out.push(row({ id: "camp-mars", side: "nv", name: "Camp de mars (relâche, 3 × 12)", price: "289 $ la semaine + taxes", format: "1er au 5 mars 2028 · 5 jours × 3 h · 3 gymnases", cap: 36, enrolled: camp, revenue: camp * 289, venue: 3 * 15 * 35, coach: 2 * 15 * 35 * EMPLOYER_TAX, other: 250, stripe: stripe(camp * 289, camp) }));

  const boys = n(24);
  const visits = n(11);
  out.push(row({ id: "garcons", side: "perso", name: "Garçons 2018–2019 et 2016 (2 × 12)", price: `660 $ + taxes · ${BOYS_VISIT_FEE} $ par sortie des visiteurs`, format: `Mardi futsal : 2018–2019 18 h–19 h 30, 2016 19 h 30–21 h · amicaux du samedi, 1 seule équipe reçoit (${visits} réceptions)`, cap: 24, enrolled: boys, revenue: boys * 660 + visits * BOYS_VISIT_FEE, visitors: visits * BOYS_VISIT_FEE, venue: (3 * 22 + 2 * 11) * 35, coach: (2 * 22 * 1.5 * 30 + 11 * 2 * 25) * EMPLOYER_TAX, other: boys * 45 + 300, stripe: stripe(boys * 660, boys * 6) + stripe(visits * BOYS_VISIT_FEE, visits) }));

  const priv = n(32);
  out.push(row({ id: "prives", side: "perso", name: "Privés 1 contre 1 et duo", price: "110 $ seul · 140 $ en duo + taxes", format: "Samedi 17 h–21 h · Club des Recrues Local 108 · jusqu'à 32 h", cap: 32, enrolled: priv, revenue: priv * 125, venue: priv * 75, coach: priv * 0.5 * 40 * EMPLOYER_TAX, other: 200, stripe: stripe(priv * 125, priv) }));

  const semi = n(12);
  out.push(row({ id: "semi-prive", side: "perso", name: "Semi-privé (2 × 6)", price: "1 410 $ (235 $/mois × 6)", format: "Samedi 17 h–19 h · 22 séances de 1 h · Local 108", cap: 12, enrolled: semi, revenue: semi * 1410, venue: 2 * 22 * 75, coach: 2 * 22 * 40 * EMPLOYER_TAX, other: semi * 45 + 300, stripe: stripe(semi * 1410, semi * 6) }));

  const clin = n(12);
  out.push(row({ id: "cliniques", side: "perso", name: "Cliniques solo ciblées (2 × 6)", price: "324 $ le bloc de 6 × 1 h + taxes", format: "Samedi 19 h–20 h, une semaine sur deux · Local 108", cap: 12, enrolled: clin, revenue: clin * 324, venue: 2 * 6 * 75, coach: 2 * 6 * 35 * EMPLOYER_TAX, other: 80, stripe: stripe(clin * 324, clin) }));
  return out;
}

export interface SideTotals { revenue: number; venue: number; coach: number; other: number; stripe: number; cost: number; profit: number; margin: number }
export function sideTotals(rows: WinterRow[]): SideTotals {
  const s = (k: "revenue" | "venue" | "coach" | "other" | "stripe" | "cost" | "profit") => rows.reduce((a, r) => a + r[k], 0);
  const revenue = s("revenue");
  return { revenue, venue: s("venue"), coach: s("coach"), other: s("other"), stripe: s("stripe"), cost: s("cost"), profit: s("profit"), margin: revenue > 0 ? s("profit") / revenue : 0 };
}

/** Ce qui reste à New Valkyria, la réserve de 20 % et ce qui peut être versé à JP. */
export function nvPay(available: number, keepReserve = true) {
  const reserve = keepReserve ? Math.max(0, available * RESERVE) : 0;
  const gross = Math.max(0, available - reserve);
  return { available, reserve, gross, net: gross * NET_SHARE };
}

export function winterPlan(o: WinterOptions & { fixed?: number; fixedShare?: number; keepReserve?: boolean; off?: string[] }) {
  const rows = winterRows(o).filter((r) => !o.off?.includes(r.id));
  const nv = rows.filter((r) => r.side === "nv");
  const perso = rows.filter((r) => r.side === "perso");
  const nvT = sideTotals(nv);
  const persoT = sideTotals(perso);
  const fixed = (o.fixed ?? 0) + (o.fixedShare ?? 0) * nvT.revenue;
  return { nv, perso, nvT, persoT, fixed, pay: nvPay(nvT.profit - fixed, o.keepReserve ?? true), persoGross: Math.max(0, persoT.profit), persoNet: Math.max(0, persoT.profit) * NET_SHARE };
}

/** Toutes les lignes de budget de l'hiver, séparées par volet. La somme des locations égale celle des programmes (testé). */
export function winterBudget(rows: WinterRow[]) {
  const has = (id: string) => rows.some((r) => r.id === id);
  const get = (id: string) => rows.find((r) => r.id === id) ?? { enrolled: 0, venue: 0 };
  const f2 = get("pre-f2").enrolled > 0;
  const pre = rows.filter((r) => r.id === "pre-f1" || r.id === "pre-f2").reduce((n, r) => n + r.venue, 0) - (f2 ? 17 * 1.5 * 202 : 0);
  const k = pre / (5775 + 840);
  const el = has("elite") ? 1 : 0;
  const nv: [string, number, string][] = [
    ["Voltige Sainte-Thérèse · gymnase · 35 $/h", 2310 * el + 3465 * k, "Élite en semaine 2 310 $ · Pré-académie 3 plages 3 465 $"],
    ["Chambéry Blainville · gymnase · 35 $/h", (2310 + 840) * k, "Pré-académie 2 plages 2 310 $ · ligue interne 6 × 4 h 840 $"],
    ["Falaises Prévost · jeudi · gratuit", 0, "2 blocs de 12"],
    ["Terrebonne Terrain 4 · synthétique · 215 $/h", 16 * 1.5 * 215 * el + get("terrebonne").venue, "Pratique Élite 5 160 $ + matchs 6 127,50 $"],
    ["CMR Rosemère Terrain 2 · synthétique · 202 $/h", f2 ? 17 * 1.5 * 202 : 0, "Formule 2 · 17 samedis × 1 h 30 · après 55 à 60 préventes"],
    ["Camp de mars · 3 gymnases · 35 $/h", get("camp-mars").venue, "3 × 15 h"]
  ];
  const perso: [string, number, string][] = [
    ["Voltige · garçons le mardi · 35 $/h", has("garcons") ? 3 * 22 * 35 : 0, "3 h × 22 mardis"],
    ["Chambéry · amicaux garçons · 35 $/h", has("garcons") ? 2 * 11 * 35 : 0, "11 samedis × 2 h, 1 seule équipe reçoit"],
    ["Club des Recrues Local 108 · 75 $/h", get("prives").venue + get("semi-prive").venue + get("cliniques").venue, "Privés selon les heures vendues · semi-privé 3 300 $ · cliniques 900 $"]
  ];
  const tail = (side: Side): [string, number, string][] => {
    const t = sideTotals(rows.filter((r) => r.side === side));
    return [["Éducateurs, salaires + 16 %", t.coach, "Plancher 25 $/h"], ["Trousses, arbitres et frais de programme", t.other, "Trousses 45–55 $ · arbitres 35–40 $ par match"], ["Frais de carte", t.stripe, "2,9 % + 0,30 $ par paiement"]];
  };
  const lines = (v: [string, number, string][], side: Side) => [...v, ...tail(side)].map(([label, amount, how]) => ({ label, amount, how }));
  return { nv: lines(nv, "nv"), perso: lines(perso, "perso") };
}

export const MAX_COACHES: { program: string; side: Side; surface: string; players: string; coaches: string; max: number }[] = [
  { program: "Pré-académie", side: "nv", surface: "Gymnase", players: "12", coaches: "1 coach payé, ou 2 si le groupe est coupé en 2 × 6", max: 2 },
  { program: "Pré-académie Formule 2", side: "nv", surface: "Synthétique CMR", players: "40", coaches: "3 coachs au plus", max: 3 },
  { program: "Élite", side: "nv", surface: "Synthétique Terrebonne", players: "2 × 20", coaches: "3 coachs au plus", max: 3 },
  { program: "Élite en semaine", side: "nv", surface: "Gymnase", players: "14 réservées", coaches: "2 coachs au plus", max: 2 },
  { program: "Ligue interne 5v5", side: "nv", surface: "Gymnase Chambéry", players: "10 sur le terrain", coaches: "JP + 1 responsable", max: 2 },
  { program: "Camp de mars", side: "nv", surface: "3 gymnases", players: "12 par gymnase", coaches: "1 par gymnase", max: 1 },
  { program: "Garçons", side: "perso", surface: "Gymnase", players: "12", coaches: "1 coach payé, ou 2 si le groupe est coupé en 2 × 6", max: 2 },
  { program: "Cliniques solo", side: "perso", surface: "Local 108", players: "6", coaches: "1 coach", max: 1 },
  { program: "Semi-privé", side: "perso", surface: "Local 108", players: "6", coaches: "1 coach", max: 1 },
  { program: "Privés", side: "perso", surface: "Local 108", players: "1 ou 2", coaches: "1 coach", max: 1 }
];

export function winterFields(rows: WinterRow[], fill: number): FieldGroup[] {
  const n = (id: string) => rows.find((r) => r.id === id)?.enrolled ?? 0;
  const elite = n("elite");
  const gym = Math.round(GYM_CAP * fill);
  const f2 = Math.min(40, Math.ceil(n("pre-f2") / 2));
  return [
    { id: "elite", title: "Académie Élite 2015 et 2016", caption: `${elite} inscrites sur 40`, fields: [fieldUse("gym", Math.min(14, Math.ceil(elite / 2)), 2, "14 places réservées en semaine", "Gymnase Voltige · semaine"), fieldUse("terrebonne", elite, 3, "Les deux cohortes ensemble, en 2 demi-terrains", "Terrebonne · pratique du dimanche"), fieldUse("terrebonne", Math.round(20 * fill), 2, "Convocation 10 et 10", "Terrebonne · match du dimanche")] },
    { id: "pre-f1", title: "Pré-académie Formule 1", caption: `${n("pre-f1")} inscrites`, fields: [fieldUse("gym", gym, 1, "12 filles maximum", "Gymnase de semaine"), fieldUse("gym", 10, 1, "Match 5v5", "Chambéry · ligue interne du samedi")] },
    { id: "pre-f2", title: "Pré-académie Formule 2", caption: `${n("pre-f2")} inscrites · cohortes A et B en alternance`, fields: [fieldUse("gym", gym, 1, "12 filles maximum", "Gymnase de semaine"), fieldUse("cmr", f2, 3, "Une cohorte par samedi, 40 maximum"), fieldUse("gym", 10, 1, "Match 5v5", "Chambéry · ligue interne du samedi")] },
    { id: "camp-mars", title: "Camp de mars", caption: `${n("camp-mars")} inscrites sur 36`, fields: [fieldUse("gym", Math.ceil(n("camp-mars") / 3), 1, "Un des 3 gymnases", "Gymnase du camp de mars")] },
    { id: "garcons", title: "Perso · Garçons", caption: `${n("garcons")} inscrits sur 24`, fields: [fieldUse("gym", Math.min(12, Math.ceil(n("garcons") / 2)), 1, "Une équipe à la fois", "Voltige · mardi"), fieldUse("gym", 10, 1, "1 seule équipe reçoit", "Chambéry · amical du samedi")] },
    { id: "solo", title: "Perso · Privés, semi-privé et cliniques", caption: "Samedi 17 h–21 h", fields: [fieldUse("local108", Math.min(6, Math.ceil(n("semi-prive") / 2)), 1, "6 maximum", "Local 108 · semi-privé"), fieldUse("local108", Math.min(6, Math.ceil(n("cliniques") / 2)), 1, "6 maximum", "Local 108 · clinique"), fieldUse("local108", fill >= 0.85 ? 2 : 1, 1, "1 ou 2", "Local 108 · privé")] }
  ];
}
