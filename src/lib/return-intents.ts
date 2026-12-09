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
