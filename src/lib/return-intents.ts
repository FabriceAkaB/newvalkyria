/** Joueuses confirmées pour la prochaine saison (JP, 8 déc. 2026) : la question « Comptez-vous la réinscrire à la
 *  prochaine saison ? » (id « retour ») du sondage qui ouvre le bulletin. Toutes les familles y répondent pour voir le
 *  bulletin, donc on sait d'avance qui revient : Oui = confirmée, Peut-être, Non. Par programme, les places et le
 *  chiffre d'affaires déjà promis (au prix de cette saison) servent à valider un programme avant même de le lancer.
 *  La réponse la plus récente d'une famille compte ; elle vaut pour chaque fille de ce parent nommée dans l'invitation
 *  (ou, à défaut, pour toutes ses filles inscrites). Pur, testé. */

import { YES_CONVERSION } from "@/lib/project-pipeline";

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

/* ── Clientes déjà là, projet par projet (JP, 16 déc. 2026, appel vocal) : avant de lancer un projet, savoir qui on est
   censé avoir, dans quelle plage, à quel prix, et qui est moins sûr. Chaque réponse d'un sondage (bulletin : réinscription,
   plage d'été, parrainage ; « Nos projets 2027 » ; tournois ; voyage 2028) devient un signal sur une fille :
   - sûre : réinscription « Oui », ou intérêt « Oui » avec une plage (ou une date) choisie ;
   - probable : « Peut-être », ou intérêt sans plage choisie ;
   - non ; sans réponse (fille de la saison ou famille sondée qui n'a pas répondu).
   Une fille compte une seule fois par projet (sa réponse la plus récente, même si l'autre parent a répondu) ; les sœurs
   sont regroupées par famille ; les listes montrent le prénom et l'initiale. ── */

export type DemandBucket = "sure" | "probable" | "non" | "sans-reponse";

export const DEMAND_LABEL: Record<DemandBucket, string> = {
  sure: "Sûres",
  probable: "Probables",
  non: "Ne viendront pas",
  "sans-reponse": "Sans réponse"
};

/** Part des probables qui finissent par s'inscrire (même prudence qu'un « oui » au sondage d'intérêt). Une sûre compte entière. */
export const PROBABLE_SHARE = YES_CONVERSION;

/** Un signal d'une famille sur un projet : les filles nommées dans l'invitation (vide = toutes ses filles de la saison). */
export interface DemandSignal {
  familyKey: string;
  playerNames: string | null;
  bucket: Exclude<DemandBucket, "sans-reponse">;
  slots: string[];
  at: string;
  source: string;
  /** Réponse notée à la main : la plage choisie dans le sondage reste. */
  keepSlots?: boolean;
}

/** Une fille attendue (inscrite de la saison, ou nommée dans une invitation du sondage du projet). */
export interface DemandPopulationGirl {
  name: string;
  familyKey: string;
  /** Groupe actuel (réinscription) ; prix payé cette saison, utilisé quand le projet n'a pas de prix. */
  program?: string | null;
  priceCents?: number | null;
}

export interface DemandGirl {
  key: string;
  /** Prénom + initiale du nom : « Lina-Rose P. ». */
  label: string;
  bucket: DemandBucket;
  slots: string[];
  priceCents: number | null;
}

export interface DemandFamily {
  familyKey: string;
  bucket: DemandBucket;
  girls: DemandGirl[];
  slots: string[];
  source: string | null;
  at: string | null;
}

export interface DemandSlot {
  label: string;
  sure: string[];
  probable: string[];
}

export interface ProjectDemand {
  key: string;
  label: string;
  when: string;
  /** Ce que veut dire une « plage » pour ce projet : « Plage », « Date », « Groupe actuel ». */
  slotWord: string;
  sources: string[];
  girls: Record<DemandBucket, number>;
  families: DemandFamily[];
  slots: DemandSlot[];
  /** Filles sûres ou probables qui ont choisi plus d'une plage (comptées dans chacune, une seule fois au total). */
  multiSlot: number;
  priceCents: number | null;
  priceNote: string;
  /** Revenu déjà promis : chaque sûre × le prix ; revenu probable : chaque probable × le prix (en plus). */
  promisedCents: number;
  probableCents: number;
  /** Filles qu'on peut compter : les sûres + la moitié des probables. */
  expected: number;
}

const accentless = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
export const girlKey = (s: string) => accentless(String(s ?? "")).toLowerCase().replace(/[^a-z]/g, "");
const firstOf = (s: string) => girlKey(String(s ?? "").trim().split(/\s+/)[0] ?? "");

/** « LINA-ROSE PICHE » → « Lina-Rose P. » ; « Rimesse Ben amor » → « Rimesse B. » ; « Béatrice » → « Béatrice ». */
export function shortName(full: string): string {
  const words = String(full ?? "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  const cap = (w: string) => w.toLowerCase().replace(/(^|[-'’])(\p{L})/gu, (_m, sep: string, c: string) => sep + c.toUpperCase());
  const first = cap(words[0]);
  if (words.length === 1) return first;
  return `${first} ${words[1].charAt(0).toUpperCase()}.`;
}

/** Deux filles qui auraient la même étiquette (« Béatrice P. » pour Pépin et Prévost) prennent plus de lettres du nom
 *  (« Béatrice Pé. », « Béatrice Pr. »), jamais le nom complet. Renvoie l'étiquette de chaque nom complet. */
export function shortNames(fulls: string[]): Map<string, string> {
  const out = new Map<string, string>();
  const unique = [...new Set(fulls)];
  const byLabel = new Map<string, string[]>();
  for (const f of unique) byLabel.set(shortName(f), [...(byLabel.get(shortName(f)) ?? []), f]);
  for (const [label, group] of byLabel) {
    const keys = new Set(group.map(girlKey));
    if (keys.size < 2) {
      for (const f of group) out.set(f, label);
      continue;
    }
    for (const f of group) {
      const words = f.trim().split(/\s+/);
      const last = words[1] ?? "";
      let n = 2;
      const others = group.filter((o) => girlKey(o) !== girlKey(f)).map((o) => o.trim().split(/\s+/)[1] ?? "");
      while (n < Math.min(last.length, 4) && others.some((o) => girlKey(o.slice(0, n)) === girlKey(last.slice(0, n)))) n++;
      const part = last.slice(0, n);
      out.set(f, `${shortName(words[0])} ${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}.`);
    }
  }
  return out;
}

export function splitNames(names: string | null | undefined): string[] {
  return String(names ?? "").split(/,|\bet\b|&|\//).map((n) => n.trim()).filter(Boolean);
}

/** Libellé court d'un choix de sondage : « Le lundi à Rosemère, de 18 h à 20 h 55 » → « Lundi à Rosemère, de 18 h à 20 h 55 » ;
 *  « Family Day Cup : 14 et 15 février 2027 (le lundi 15…) » → « Family Day Cup : 14 et 15 février 2027 ». */
export function shortSlot(option: string): string {
  const s = String(option ?? "").replace(/\s*\(.*\)\s*$/, "").replace(/^(le|la|les)\s+/i, "").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Un choix « Aucune de ces options » / « Aucune de ces périodes » n'est pas une plage. */
export const isNoneOption = (o: string) => /^aucun/i.test(String(o ?? "").trim());

const RANK: Record<DemandBucket, number> = { sure: 0, probable: 1, non: 2, "sans-reponse": 3 };

export interface DemandProjectInput {
  key: string;
  label: string;
  when: string;
  slotWord: string;
  sources: string[];
  /** Prix du projet (fiche ou grille d'offres) ; null = le prix de cette saison de chaque fille (réinscription), sinon inconnu. */
  priceCents: number | null;
  priceNote: string;
  /** Réinscription : la plage d'une fille est son groupe de cette saison (`program` de la population). */
  slotFromProgram?: boolean;
}

export function buildDemand(project: DemandProjectInput, signals: DemandSignal[], population: DemandPopulationGirl[]): ProjectDemand {
  const pop = new Map<string, DemandPopulationGirl>();
  for (const g of population) {
    const k = girlKey(g.name);
    if (k && !pop.has(k)) pop.set(k, { ...g, familyKey: g.familyKey.trim().toLowerCase() });
  }
  const popByFamily = new Map<string, DemandPopulationGirl[]>();
  for (const g of pop.values()) popByFamily.set(g.familyKey, [...(popByFamily.get(g.familyKey) ?? []), g]);

  // Chaque fille prend le signal le plus récent qui la nomme (l'autre parent a pu répondre de son côté).
  const chosen = new Map<string, { name: string; signal: DemandSignal; pop: DemandPopulationGirl | null }>();
  for (const s of [...signals].sort((a, b) => a.at.localeCompare(b.at))) {
    const fam = s.familyKey.trim().toLowerCase();
    const named = splitNames(s.playerNames);
    const famGirls = popByFamily.get(fam) ?? [];
    const girls = named.length ? named : famGirls.map((g) => g.name);
    for (const name of girls) {
      const exact = pop.get(girlKey(name));
      const sameFamily = famGirls.find((g) => firstOf(g.name) === firstOf(name));
      const match = exact ?? sameFamily ?? null;
      const k = match ? girlKey(match.name) : girlKey(name);
      if (!k) continue;
      const slots = s.keepSlots ? (chosen.get(k)?.signal.slots ?? s.slots) : s.slots;
      chosen.set(k, { name: match?.name ?? name, signal: { ...s, slots, familyKey: fam }, pop: match });
    }
  }

  const labels = shortNames([...[...chosen.values()].map((c) => c.name), ...[...pop.entries()].filter(([k]) => !chosen.has(k)).map(([, g]) => g.name)]);
  const priceOf = (p: DemandPopulationGirl | null) => project.priceCents ?? (p?.priceCents ? Number(p.priceCents) : null);
  const girls: (DemandGirl & { familyKey: string; source: string | null; at: string | null })[] = [];
  for (const [k, c] of chosen) {
    const slots = project.slotFromProgram ? (c.pop?.program ? [c.pop.program] : []) : [...new Set(c.signal.slots)];
    girls.push({ key: k, label: labels.get(c.name) ?? shortName(c.name), bucket: c.signal.bucket, slots, priceCents: priceOf(c.pop), familyKey: c.signal.familyKey, source: c.signal.source, at: c.signal.at });
  }
  for (const [k, g] of pop) {
    if (chosen.has(k)) continue;
    girls.push({ key: k, label: labels.get(g.name) ?? shortName(g.name), bucket: "sans-reponse", slots: [], priceCents: priceOf(g), familyKey: g.familyKey, source: null, at: null });
  }

  // Sœurs regroupées : une famille = un courriel ; la famille prend la meilleure case de ses filles.
  const famMap = new Map<string, DemandFamily>();
  for (const g of girls) {
    const f = famMap.get(g.familyKey) ?? { familyKey: g.familyKey, bucket: g.bucket, girls: [], slots: [], source: g.source, at: g.at };
    f.girls.push({ key: g.key, label: g.label, bucket: g.bucket, slots: g.slots, priceCents: g.priceCents });
    if (RANK[g.bucket] < RANK[f.bucket]) f.bucket = g.bucket;
    f.slots = [...new Set([...f.slots, ...g.slots])];
    if (g.at && (!f.at || g.at > f.at)) {
      f.at = g.at;
      f.source = g.source;
    }
    famMap.set(g.familyKey, f);
  }
  const families = [...famMap.values()]
    .map((f) => ({ ...f, girls: f.girls.sort((a, b) => a.label.localeCompare(b.label, "fr")) }))
    .sort((a, b) => RANK[a.bucket] - RANK[b.bucket] || a.girls[0].label.localeCompare(b.girls[0].label, "fr"));

  const count: Record<DemandBucket, number> = { sure: 0, probable: 0, non: 0, "sans-reponse": 0 };
  const slotMap = new Map<string, DemandSlot>();
  let promisedCents = 0;
  let probableCents = 0;
  let multiSlot = 0;
  for (const g of girls) {
    count[g.bucket] += 1;
    if (g.bucket === "sure") promisedCents += g.priceCents ?? 0;
    if (g.bucket === "probable") probableCents += g.priceCents ?? 0;
    if (g.bucket !== "sure" && g.bucket !== "probable") continue;
    if (g.slots.length > 1) multiSlot += 1;
    for (const s of g.slots) {
      const slot = slotMap.get(s) ?? { label: s, sure: [], probable: [] };
      (g.bucket === "sure" ? slot.sure : slot.probable).push(g.slots.length > 1 ? `${g.label} (${g.slots.length} choix)` : g.label);
      slotMap.set(s, slot);
    }
  }
  const slots = [...slotMap.values()]
    .map((s) => ({ ...s, sure: s.sure.sort((a, b) => a.localeCompare(b, "fr")), probable: s.probable.sort((a, b) => a.localeCompare(b, "fr")) }))
    .sort((a, b) => b.sure.length + b.probable.length - (a.sure.length + a.probable.length) || a.label.localeCompare(b.label, "fr"));

  return {
    key: project.key,
    label: project.label,
    when: project.when,
    slotWord: project.slotWord,
    sources: project.sources,
    girls: count,
    families,
    slots,
    multiSlot,
    priceCents: project.priceCents,
    priceNote: project.priceNote,
    promisedCents,
    probableCents,
    expected: count.sure + Math.floor(count.probable * PROBABLE_SHARE + 1e-9)
  };
}

/* Règles de chaque sondage → case. */

/** Plage d'été (sondage du bulletin) : une plage choisie + réinscription « Oui » = sûre ; une plage + « Peut-être » ou « Non »
 *  = probable ; seulement « Aucune de ces options » = non. Ancienne version du sondage (liste « projets ») : « Valkyria Été »
 *  cochée = probable, sans plage. */
export function summerSignal(answers: Record<string, unknown>): { bucket: DemandSignal["bucket"]; slots: string[] } | null {
  const raw = answers.ete_plage;
  const picks = (Array.isArray(raw) ? raw : raw ? [raw] : []).map(String).filter(Boolean);
  if (picks.length) {
    const slots = picks.filter((p) => !isNoneOption(p)).map(shortSlot);
    if (!slots.length) return { bucket: "non", slots: [] };
    return { bucket: parseReturn(answers[RETURN_QUESTION_ID]) === "oui" ? "sure" : "probable", slots };
  }
  return checkedIn(answers.projets, "Valkyria Été");
}

/** Liste à cocher : cochée = probable (intérêt sans plage), pas cochée = non ; question absente = aucun signal. */
export function checkedIn(list: unknown, option: string): { bucket: DemandSignal["bucket"]; slots: string[] } | null {
  if (!Array.isArray(list)) return null;
  return list.map(String).includes(option) ? { bucket: "probable", slots: [] } : { bucket: "non", slots: [] };
}

/** Réinscription (« retour ») : Oui = sûre, Peut-être = probable, Non = non. */
export function returnSignal(answers: Record<string, unknown>): { bucket: DemandSignal["bucket"]; slots: string[] } | null {
  const a = parseReturn(answers[RETURN_QUESTION_ID]);
  if (!a) return null;
  return { bucket: a === "oui" ? "sure" : a === "peut-etre" ? "probable" : "non", slots: [] };
}

/** Intérêt + dates (tournoi, voyage) : « Oui » avec au moins une date = sûre ; « Oui » sans date ou « Peut-être » = probable ;
 *  « Non », ou seulement « Aucune de ces périodes » = non. */
export function interestWithDates(interest: unknown, dates: unknown): { bucket: DemandSignal["bucket"]; slots: string[] } | null {
  const v = accentless(String(Array.isArray(interest) ? interest[0] ?? "" : interest ?? "")).trim().toLowerCase();
  if (!v) return null;
  const picks = (Array.isArray(dates) ? dates : dates ? [dates] : []).map(String).filter(Boolean);
  const slots = picks.filter((p) => !isNoneOption(p)).map(shortSlot);
  if (v.startsWith("non")) return { bucket: "non", slots: [] };
  if (picks.length && !slots.length) return { bucket: "non", slots: [] };
  if (v.startsWith("oui")) return { bucket: slots.length ? "sure" : "probable", slots };
  if (v.startsWith("peut")) return { bucket: "probable", slots };
  return null;
}

/** Familles du parrainage d'été : « Oui » à la question du sondage du bulletin (la plus récente par famille). */
export function referralYes(v: unknown): boolean | null {
  const s = accentless(String(Array.isArray(v) ? v[0] ?? "" : v ?? "")).trim().toLowerCase();
  if (!s) return null;
  return s.startsWith("oui");
}

export interface ReferralSignal {
  familyKey: string;
  playerNames: string | null;
  answer: unknown;
  at: string;
}

export interface ReferralFamily {
  familyKey: string;
  girls: string[];
  /** Sa case pour Valkyria Été et la plage choisie : une famille sûre qui parraine remplit deux places. */
  summer: DemandBucket;
  slots: string[];
}

/** Les familles qui ont répondu « Oui » au parrainage d'été (leur réponse la plus récente), avec leur case de l'été. */
export function referralFamilies(signals: ReferralSignal[], summer: ProjectDemand | null): ReferralFamily[] {
  const latest = new Map<string, ReferralSignal>();
  for (const s of signals) {
    const k = s.familyKey.trim().toLowerCase();
    if (!k || referralYes(s.answer) === null) continue;
    const prev = latest.get(k);
    if (!prev || s.at > prev.at) latest.set(k, s);
  }
  const out: ReferralFamily[] = [];
  for (const [k, s] of latest) {
    if (!referralYes(s.answer)) continue;
    const fam = summer?.families.find((f) => f.familyKey === k) ?? null;
    const girls = fam?.girls.map((g) => g.label) ?? splitNames(s.playerNames).map(shortName);
    out.push({ familyKey: k, girls, summer: fam?.bucket ?? "sans-reponse", slots: fam?.slots ?? [] });
  }
  return out.sort((a, b) => RANK[a.summer] - RANK[b.summer] || (a.girls[0] ?? "").localeCompare(b.girls[0] ?? "", "fr"));
}

/* ── Le statut noté par JP (JP, 23 déc. 2026) : une famille l'a dit de vive voix. Il passe par le même calcul que les
   sondages : la réponse la plus récente compte, partout où la demande se lit. ── */

export const NOTED_KEY = "clientes_statut_note";
export const NOTED_SOURCE = "Noté par toi";
export interface NotedStatus {
  project: string;
  key: string;
  name: string;
  familyKey: string;
  bucket: Exclude<DemandBucket, "sans-reponse">;
  at: string;
}

export function readNoted(raw: unknown): NotedStatus[] {
  let v: unknown = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      v = null;
    }
  }
  return (Array.isArray(v) ? v : [])
    .map((x: any) => ({ project: String(x?.project ?? ""), key: String(x?.key ?? ""), name: String(x?.name ?? ""), familyKey: String(x?.familyKey ?? "").toLowerCase(), bucket: x?.bucket, at: String(x?.at ?? "") }))
    .filter((x) => x.project && x.key && x.name && ["sure", "probable", "non"].includes(x.bucket));
}

export const notedSignals = (list: NotedStatus[], project: string): DemandSignal[] =>
  list.filter((x) => x.project === project).map((x) => ({ familyKey: x.familyKey, playerNames: x.name, bucket: x.bucket, slots: [], at: x.at, source: NOTED_SOURCE, keepSlots: true }));
