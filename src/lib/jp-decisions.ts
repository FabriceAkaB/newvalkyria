/** Les décisions de JP (JP, 21 déc. 2026 : « tenir un historique de la façon dont je réponds, pour que si une situation
 *  semblable se produit tu saches comment la gérer »). Chaque ligne : la situation, ce que JP a décidé, pourquoi, et sa
 *  façon de le dire. Jamais un nom, un courriel, un téléphone ni un lien personnel (Loi 25).
 *
 *  À quoi ça sert : devant un courriel semblable, Annie prépare la réponse comme JP l'aurait fait. Une décision passée
 *  montre la MANIÈRE ; les dates, heures et liens viennent toujours de la base. L'argent et les autres sujets réservés
 *  attendent quand même le clic de JP : une ancienne décision n'autorise jamais un nouveau remboursement.
 *  Règles pures, testées (jp-decisions.test.ts) ; lecture et écriture dans jp-decisions-repo.ts. */

import { CATEGORY_LABEL, forbiddenToShare, norm, reusableAnswer, type Category } from "@/lib/inbox-agent";

export const DECISIONS_KEY = "decisions_jp";
export const MAX_DECISIONS = 300;

export type DecisionSource = "clic" | "gmail" | "conversation" | "main";
export const SOURCE_LABEL: Record<DecisionSource, string> = { clic: "Réponse envoyée d'ici", gmail: "Réponse envoyée dans Gmail", conversation: "Dit à Claude", main: "Ajoutée à la main" };

export interface JpDecision {
  id: string;
  at: string;
  category: Category;
  situation: string;
  decision: string;
  /** Vide tant que JP ne l'a pas dit : jamais deviné. */
  why: string;
  reply: string;
  source: DecisionSource;
}

const CATEGORIES = Object.keys(CATEGORY_LABEL) as Category[];
const SOURCES = Object.keys(SOURCE_LABEL) as DecisionSource[];
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function cleanDecision(raw: unknown): JpDecision | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const situation = text(r.situation, 600);
  const decision = text(r.decision, 600);
  if (!situation || !decision) return null;
  return {
    id: text(r.id, 60),
    at: text(r.at, 40),
    category: CATEGORIES.includes(r.category as Category) ? (r.category as Category) : "autre",
    situation,
    decision,
    why: text(r.why, 400),
    reply: text(r.reply, 1500),
    source: SOURCES.includes(r.source as DecisionSource) ? (r.source as DecisionSource) : "main"
  };
}

export function readDecisions(raw: string | null | undefined): JpDecision[] {
  try {
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.map(cleanDecision).filter((d): d is JpDecision => Boolean(d)) : [];
  } catch {
    return [];
  }
}

/* ── Sans aucun renseignement personnel ───────────────────── */

/** Retire courriels, téléphones, adresses, codes postaux, liens personnels et les noms connus (écrits avec une majuscule). */
export function maskPersonal(input: string, names: Set<string>): string {
  return input
    .replace(/https?:\/\/[^\s<>()]+/g, (u) => (/[?#]|\/[\w-]{16,}/.test(u) ? "[lien personnel]" : u))
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]*\w/g, "[courriel]")
    .replace(/(?:\+?1[ .-]?)?\(?\b\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}\b/g, "[téléphone]")
    .replace(/\b[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d\b/g, "[code postal]")
    .replace(/\b\d{1,5},?\s+(rue|avenue|av\.|boul\.?|boulevard|chemin|montée|place|rang)\s+[^,.\n]{2,40}/gi, "[adresse]")
    .replace(/\p{Lu}[\p{L}'’-]*/gu, (w) =>
      w
        .split(/([-'’])/)
        .map((p) => (names.has(norm(p)) ? "[nom]" : p))
        .join("")
    )
    .replace(/\[nom\](?:[\s-]+\[nom\])+/g, "[nom]")
    .trim();
}

/** Un courriel reçu et la réponse de JP → une décision à garder. `null` : rien d'utile à retenir. */
export function decisionFromReply(input: { subject: string | null; received: string | null; reply: string | null; category: Category | null; source: DecisionSource; names: Set<string> }): Omit<JpDecision, "id" | "at"> | null {
  const subject = String(input.subject ?? "").replace(/^\s*((re|rép|tr|fwd?)\s*[.:]+\s*)+/i, "").trim();
  const received = String(input.received ?? "").split(/\n\s*(avertissement de confidentialit|confidentiality warning|envoy[ée] de mon|t[ée]l[ée]chargez outlook)/i)[0].trim();
  const reply = input.reply === null ? "" : reusableAnswer(input.reply.split(/\n--\s*\n/)[0]);
  if (!received || (input.reply !== null && reply.length < 15)) return null;
  const mask = (s: string) => maskPersonal(s, input.names);
  return {
    category: input.category ?? "autre",
    situation: mask([subject, received.replace(/\s+/g, " ")].filter(Boolean).join(" : ")).slice(0, 600),
    decision: input.reply === null ? "Ne pas répondre." : "Répondu par JP (voir sa réponse).",
    why: "",
    reply: mask(reply).slice(0, 1500),
    source: input.source
  };
}

/* ── Retrouver les situations semblables ───────────────────── */

const STOP = new Set("avec avez avoir aussi alors apres autre avant bien bonne bonjour bonsoir cela cette comme comment dans deja depuis donc elle elles encore entre etait etes etre faire fait fois ici jour journee leur leurs mais meme merci mon moins nom notre nous pour pouvez pouvoir plus quand quel quelle quoi sans savoir sera serait seulement ses sont suis sur tout tous toute toutes tres une valkyria veux vos votre vous voir salut allo est que qui quoi pas par les des aux son sa ma mes ton the and for you courriel message equipe academie new".split(" "));

/** Mots utiles d'un texte, au singulier et coupés à 7 lettres (« remboursement », « rembourser » = même mot). */
export function keywords(s: string): Set<string> {
  const out = new Set<string>();
  for (const w of norm(s).replace(/\[[^\]]*\]/g, " ").match(/[a-z]{4,}/g) ?? []) if (!STOP.has(w)) out.add(w.replace(/s$/, "").slice(0, 7));
  return out;
}

/** Les décisions les plus proches d'un courriel (3 au plus). Il faut au moins deux mots en commun ; le même sujet
 *  (argent, plainte…) départage. Sans `money`, tout ce qui parle d'argent ou de confidentiel est retiré. */
export function similarDecisions(list: JpDecision[], mail: { subject: string | null; body: string | null; category?: Category | null }, opts: { money: boolean; max?: number }): JpDecision[] {
  const words = keywords(`${mail.subject ?? ""} ${mail.body ?? ""}`);
  return list
    .filter((d) => opts.money || !isReserved(d))
    .map((d) => {
      const own = keywords(d.situation);
      const shared = [...own].filter((w) => words.has(w)).length;
      const same = Boolean(mail.category && mail.category === d.category && !["autre", "information"].includes(d.category));
      return { d, shared, score: shared / Math.sqrt(Math.max(4, own.size)) + (same ? 0.4 : 0) };
    })
    .filter((x) => x.shared >= 2 && x.score >= 0.7)
    .sort((a, b) => b.score - a.score || b.d.at.localeCompare(a.d.at))
    .slice(0, opts.max ?? 3)
    .map((x) => x.d);
}

/** Décision qui parle d'argent ou de confidentiel : seulement pour un brouillon que JP envoie lui-même. */
export const isReserved = (d: JpDecision) => ["argent", "annulation", "confidentiel", "securite"].includes(d.category) || Boolean(forbiddenToShare(`${d.situation}\n${d.decision}\n${d.reply}`));

/** Ce que le rédacteur lit dans le dossier d'un courriel. */
export function decisionsForWriter(list: JpDecision[], reserved: boolean): string {
  if (!list.length) return "";
  return [
    "# Comment JP a réglé des situations semblables",
    "Suis sa manière de décider et son ton. Ses anciennes dates, heures et liens ne valent plus : prends-les seulement dans la base ou le dossier.",
    "Ne dis jamais qu'une chose est faite (corrigée, gardée, changée, remboursée) si le dossier ne le montre pas. Si la décision demande un geste de l'équipe, mets certain = false et dis dans « reason » le geste à faire.",
    reserved ? "Sujet réservé : prépare la réponse que JP donnerait probablement et dis dans « reason » quelle décision tu suis. JP confirme avant tout envoi ; un montant qui change d'une famille à l'autre reste [À COMPLÉTER PAR JP]." : "",
    ...list.map((d, i) => [`${i + 1}. Situation : ${d.situation}`, `   Décision : ${d.decision}`, d.why ? `   Pourquoi : ${d.why}` : "", d.reply ? `   Sa réponse : ${d.reply.replace(/\s+/g, " ")}` : ""].filter(Boolean).join("\n"))
  ].filter(Boolean).join("\n");
}
