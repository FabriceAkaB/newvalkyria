/** Joueuses confirmées pour la prochaine saison (JP, 8 déc. 2026) : la question « Comptez-vous la réinscrire à la
 *  prochaine saison ? » (id « retour ») du sondage qui ouvre le bulletin. Toutes les familles y répondent pour voir le
 *  bulletin, donc on sait d'avance qui revient : Oui = confirmée, Peut-être, Non. Par programme, les places et le
 *  chiffre d'affaires déjà promis (au prix de cette saison) servent à valider un programme avant même de le lancer.
 *  La réponse la plus récente d'une famille compte ; elle vaut pour chaque fille de ce parent nommée dans l'invitation
 *  (ou, à défaut, pour toutes ses filles inscrites). Pur, testé. */

export type ReturnAnswer = "oui" | "peut-etre" | "non";

export const RETURN_QUESTION_ID = "retour";
export const RETURN_LABEL: Record<ReturnAnswer | "sans-reponse", string> = {
  oui: "Confirmée",
  "peut-etre": "Peut-être",
  non: "Ne revient pas",
  "sans-reponse": "Pas encore répondu"
};

export function parseReturn(v: unknown): ReturnAnswer | null {
  const s = String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  if (s === "oui") return "oui";
  if (s.startsWith("peut")) return "peut-etre";
  if (s === "non") return "non";
  return null;
}

export interface ReturnResponse {
  parentEmail: string;
  playerNames: string | null;
  answer: unknown;
  at: string;
}

export interface CurrentGirl {
  name: string;
  parentEmail: string;
  program: string;
  priceCents: number;
}

export interface GirlIntent extends CurrentGirl {
  answer: ReturnAnswer | "sans-reponse";
  at: string | null;
}

export interface ProgramIntent {
  program: string;
  oui: number;
  peutEtre: number;
  non: number;
  sansReponse: number;
  /** Chiffre d'affaires déjà promis (Oui) au prix de cette saison. */
  promisedCents: number;
  /** Probable : Oui + la moitié des Peut-être (même règle que l'intérêt des familles : prudente). */
  likelyCents: number;
}

const key = (s: string | null | undefined) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const firstWord = (s: string) => key(String(s).trim().split(/\s+/)[0]);

export function girlIntents(responses: ReturnResponse[], girls: CurrentGirl[]): GirlIntent[] {
  const latest = new Map<string, ReturnResponse>();
  for (const r of responses) {
    if (!parseReturn(r.answer)) continue;
    const e = r.parentEmail.trim().toLowerCase();
    const prev = latest.get(e);
    if (!prev || r.at > prev.at) latest.set(e, r);
  }
  return girls.map((g) => {
    const r = latest.get(g.parentEmail.trim().toLowerCase());
    if (!r) return { ...g, answer: "sans-reponse", at: null };
    const named = String(r.playerNames ?? "").split(/,|\bet\b|&/).map((n) => n.trim()).filter(Boolean);
    const concerned = !named.length || named.some((n) => key(n) === key(g.name) || firstWord(n) === firstWord(g.name));
    return concerned ? { ...g, answer: parseReturn(r.answer)!, at: r.at } : { ...g, answer: "sans-reponse", at: null };
  });
}

export function byProgram(list: GirlIntent[]): ProgramIntent[] {
  const m = new Map<string, ProgramIntent>();
  for (const g of list) {
    const p = m.get(g.program) ?? { program: g.program, oui: 0, peutEtre: 0, non: 0, sansReponse: 0, promisedCents: 0, likelyCents: 0 };
    if (g.answer === "oui") {
      p.oui += 1;
      p.promisedCents += g.priceCents;
      p.likelyCents += g.priceCents;
    } else if (g.answer === "peut-etre") {
      p.peutEtre += 1;
      p.likelyCents += Math.round(g.priceCents / 2);
    } else if (g.answer === "non") p.non += 1;
    else p.sansReponse += 1;
    m.set(g.program, p);
  }
  return [...m.values()].sort((a, b) => b.oui + b.peutEtre - (a.oui + a.peutEtre) || a.program.localeCompare(b.program));
}

/* ── Portrait des familles (JP, 10 déc. 2026) : « Combien d'enfants avez-vous ? » et « Combien jouent au soccer ? »,
   posées dans le sondage qui ouvre le bulletin (familles membres seulement). La base des projets futurs. ── */

export const FAMILY_CHILDREN_ID = "famille_enfants";
export const FAMILY_SOCCER_ID = "famille_soccer";

/** « 3 » → 3, « 5 et plus » → 5 ; autre chose → null. */
export function parseCount(v: unknown): number | null {
  const m = String(v ?? "").trim().match(/^(\d+)/);
  const n = m ? Number(m[1]) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= 12 ? n : null;
}

export interface PortraitResponse {
  parentEmail: string;
  children: unknown;
  soccer: unknown;
  at: string;
}

export interface FamilyPortrait {
  /** Familles (par courriel) qui ont répondu au moins une des deux questions. */
  answered: number;
  byChildren: { label: string; count: number }[];
  avgChildren: number | null;
  totalChildren: number;
  soccerKids: number;
  /** Frères et sœurs qui ne jouent pas encore au soccer : à inviter aux camps, au parascolaire, chez les garçons. */
  notPlaying: number;
  /** Familles de 2 enfants ou plus : rabais famille, semi-privé entre sœurs. */
  multiKid: number;
}

/** La réponse la plus récente de chaque famille compte. Jamais plus de joueurs que d'enfants. */
export function familyPortrait(responses: PortraitResponse[]): FamilyPortrait {
  const latest = new Map<string, { children: number | null; soccer: number | null; at: string }>();
  for (const r of responses) {
    const key = String(r.parentEmail ?? "").trim().toLowerCase();
    if (!key) continue;
    const children = parseCount(r.children);
    let soccer = parseCount(r.soccer);
    if (children === null && soccer === null) continue;
    if (children !== null && soccer !== null) soccer = Math.min(soccer, children);
    const prev = latest.get(key);
    if (!prev || r.at > prev.at) latest.set(key, { children: children && children > 0 ? children : null, soccer, at: r.at });
  }
  const buckets = [0, 0, 0, 0];
  let totalChildren = 0;
  let withChildren = 0;
  let soccerKids = 0;
  let notPlaying = 0;
  let multiKid = 0;
  for (const { children, soccer } of latest.values()) {
    if (children !== null) {
      buckets[Math.min(children, 4) - 1] += 1;
      totalChildren += children;
      withChildren += 1;
      if (children >= 2) multiKid += 1;
      if (soccer !== null) notPlaying += Math.max(0, children - soccer);
    }
    if (soccer !== null) soccerKids += soccer;
  }
  return {
    answered: latest.size,
    byChildren: ["1 enfant", "2 enfants", "3 enfants", "4 et plus"].map((label, i) => ({ label, count: buckets[i] })),
    avgChildren: withChildren ? Math.round((totalChildren / withChildren) * 10) / 10 : null,
    totalChildren,
    soccerKids,
    notPlaying,
    multiKid
  };
}
