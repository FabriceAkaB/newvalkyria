import { FOLLOWER_NETWORKS, type FollowerNetwork } from "@/lib/marketing-posts-core";

/** La page de JP Coach, /jp, au bout du lien de chaque bio (JP, 25 déc. 2026 : « son nom, numéro et email, et après on
 *  l'oriente en fonction de ce qu'il a besoin ; le plus simple possible »). D'après l'équation de valeur d'Alex Hormozi :
 *  un résultat clair, presque aucun effort, une réponse immédiate, une seule action par écran. Chaque besoin a sa propre
 *  suite de questions (`questionsFor`) et sa propre fin (`outcomeOf`) : jamais une question qui ne sert à rien.
 *  JP Coach n'est pas l'académie : New Valkyria est un des endroits où il coache. Fichier pur, testé. */

/** Âges des canaux. New Valkyria : filles de 8 à 14 ans (comme la charte). À changer ici si JP ouvre d'autres groupes. */
export const ACADEMY_AGES = { min: 8, max: 14 } as const;
export const JUVENILE_AGES = { min: 15, max: 17 } as const;
/** Au Québec, une personne de moins de 14 ans ne donne pas ses coordonnées elle-même : c'est son parent (Loi 25). */
export const PARENT_UNDER = 14;
export const AGES = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18] as const; // 18 = 18 ans et plus

export const ZONES = [
  { id: "rive-nord", label: "Laurentides, Lanaudière ou Rive-Nord", near: true },
  { id: "montreal-laval", label: "Montréal ou Laval", near: true },
  { id: "quebec", label: "Ailleurs au Québec", near: false },
  { id: "ailleurs", label: "Ailleurs dans le monde", near: false }
] as const;
export type Zone = (typeof ZONES)[number]["id"];
export const isNear = (z: Zone | null) => !!ZONES.find((x) => x.id === z)?.near;

/** Le plan de 7 jours n'est pas offert pour le moment (JP, 25 déc. 2026). `true` le remet partout sur la page. */
export const PLAN_OPEN: boolean = false;

/** Ce que la personne cherche : tout le reste en découle. */
export const HELPS = [
  { id: "aide", label: "De l'aide pour m'améliorer" },
  { id: "plan", label: "Un plan gratuit à faire à la maison" },
  { id: "un-a-un", label: "Du coaching un à un" },
  { id: "groupe", label: "Un groupe où s'entraîner" },
  { id: "collab", label: "Travailler avec toi : club, école ou marque" }
] as const;
export type Help = (typeof HELPS)[number]["id"];
export const OPEN_HELPS = HELPS.filter((h) => h.id !== "plan" || PLAN_OPEN);
export type Gender = "fille" | "gars" | "autre";
export type Who = "moi" | "enfant";

export type Segment = "a-trier" | "filles-academie" | "garcons" | "juveniles" | "adultes" | "autres" | "collab";

/** Ce que la personne prendrait si JP l'ouvrait : c'est ce qui dit quel groupe ouvrir en premier, et pour qui. */
export const WANTS = [
  { id: "un-a-un", label: "Du coaching un à un" },
  { id: "groupe", label: "Un petit groupe" },
  { id: "distance", label: "Un suivi à distance" }
] as const;
export type Want = (typeof WANTS)[number]["id"];
export const readWants = (raw: unknown): Want[] => WANTS.map((w) => w.id).filter((id) => Array.isArray(raw) && raw.includes(id));

export interface PlanDay {
  days: string;
  title: string;
  how: string;
}
export const GOALS: { id: string; me: string; child: string; result: string; plan: PlanDay[] }[] = [
  {
    id: "plaisir",
    me: "Retrouver le plaisir de jouer",
    child: "Retrouver le plaisir de jouer",
    result: "Une semaine pour retrouver le plaisir",
    plan: [
      { days: "Jours 1 et 2", title: "Joue sans consigne", how: "15 minutes avec un ballon et quelqu'un que tu aimes. Pas d'exercice, pas de note, juste jouer." },
      { days: "Jours 3 à 5", title: "Bats ton propre record", how: "Jongles, passes au mur ou tirs dans un coin : 3 essais par jour. Tu joues contre toi, contre personne d'autre." },
      { days: "Jours 6 et 7", title: "Trouve ton moment", how: "Après avoir joué, dis à voix haute le moment que tu as le plus aimé. La semaine prochaine, on en refait plus." }
    ]
  },
  {
    id: "confiance",
    me: "Prendre confiance en moi",
    child: "Prendre confiance",
    result: "Une semaine pour oser",
    plan: [
      { days: "Jours 1 et 2", title: "Choisis un seul geste", how: "Un geste que tu aimes. Fais-le 50 fois lentement, dans un petit espace, jusqu'à ne plus y penser." },
      { days: "Jours 3 à 5", title: "Le même geste, plus vite", how: "5 séries de 10, en accélérant à la sortie. Repose-toi entre les séries." },
      { days: "Jours 6 et 7", title: "Compte tes essais", how: "Au prochain match ou à la prochaine pratique, essaie-le 3 fois. Réussi ou raté, ça compte pareil : on compte les essais." }
    ]
  },
  {
    id: "ballon",
    me: "Être meilleur avec le ballon",
    child: "Être meilleur avec le ballon",
    result: "Une semaine pour être plus à l'aise avec le ballon",
    plan: [
      { days: "Jours 1, 3 et 5", title: "10 minutes, deux pieds", how: "100 touches entre les deux pieds, puis des 8 autour de deux souliers : 5 tours de chaque pied." },
      { days: "Jours 2 et 4", title: "Le mur", how: "50 passes contre un mur, 25 de chaque pied. Contrôle d'un pied, passe de l'autre." },
      { days: "Jours 6 et 7", title: "Sans regarder", how: "Refais tes 100 touches en levant la tête. Si tu perds le ballon, tu es au bon endroit : c'est là que tu apprends." }
    ]
  },
  {
    id: "jeu",
    me: "Mieux comprendre le jeu",
    child: "Mieux comprendre le jeu",
    result: "Une semaine pour voir le jeu avant les autres",
    plan: [
      { days: "Jours 1 et 2", title: "Suis un seul joueur", how: "Regarde 10 minutes d'un match en suivant une personne de ton poste, même quand elle n'a pas le ballon." },
      { days: "Jours 3 à 5", title: "Regarde avant de recevoir", how: "20 passes au mur. Avant chaque ballon, tourne la tête et nomme une chose que tu vois derrière toi." },
      { days: "Jours 6 et 7", title: "Trois questions", how: "Après avoir joué : où était l'espace ? Est-ce que je l'ai vu ? Qu'est-ce que j'essaie la prochaine fois ?" }
    ]
  },
  {
    id: "vitesse",
    me: "Être plus vif et plus rapide",
    child: "Être plus vif et plus rapide",
    result: "Une semaine pour être plus vif",
    plan: [
      { days: "Jours 1 et 4", title: "Des départs courts", how: "Échauffe-toi 5 minutes. Puis 6 départs de 10 mètres à fond, avec une minute de repos entre chacun." },
      { days: "Jours 2 et 5", title: "Change de direction", how: "Deux repères à 5 mètres. Va-et-vient de 10 secondes, 5 fois, avec une minute de repos." },
      { days: "Jours 3, 6 et 7", title: "Récupère", how: "Marche, joue tranquille, dors bien. On devient plus rapide quand on se repose. Si ça fait mal, on arrête." }
    ]
  }
];
export const goalOf = (id: string | null | undefined) => GOALS.find((g) => g.id === id) ?? null;

export interface HubAnswers {
  help: Help | null;
  forWhom: Who | null;
  gender: Gender | null;
  age: number | null;
  zone: Zone | null;
  goal: string | null;
  message: string;
  /** Moins de 14 ans et seul : les coordonnées ont été remplacées par celles de son parent. */
  parentOk: boolean;
}
export const NO_ANSWERS: HubAnswers = { help: null, forWhom: null, gender: null, age: null, zone: null, goal: null, message: "", parentOk: false };

export const childAlone = (a: Pick<HubAnswers, "forWhom" | "age">) => a.forWhom === "moi" && a.age !== null && a.age < PARENT_UNDER;
const academyAge = (a: Pick<HubAnswers, "gender" | "age">) => a.gender === "fille" && a.age !== null && a.age >= ACADEMY_AGES.min && a.age <= ACADEMY_AGES.max;

export type Question = "help" | "message" | "forWhom" | "gender" | "age" | "parent" | "goal" | "zone";
/** Les questions de ce parcours-là, dans l'ordre. La région n'est demandée que si elle change la suite. */
export function questionsFor(a: HubAnswers): Question[] {
  if (a.help === "collab") return ["help", "message"];
  const q: Question[] = ["help", "forWhom", "gender", "age"];
  if (childAlone(a)) q.push("parent");
  if (a.help === "plan" || a.help === "aide") q.push("goal");
  if ((a.help && a.help !== "plan") || academyAge(a)) q.push("zone");
  return q;
}
const answered = (a: HubAnswers, q: Question) => (q === "parent" ? a.parentOk : q === "message" ? a.message.trim().length >= 5 : a[q] !== null);
export const nextQuestion = (a: HubAnswers): Question | null => questionsFor(a).find((q) => !answered(a, q)) ?? null;

export function segmentOf(a: HubAnswers): Segment {
  if (a.help === "collab") return "collab";
  if (a.gender === null || a.age === null) return "a-trier";
  if (a.age > JUVENILE_AGES.max) return "adultes";
  if (a.age >= JUVENILE_AGES.min) return "juveniles";
  if (a.gender === "gars" && a.age >= ACADEMY_AGES.min) return "garcons";
  if (academyAge(a)) return a.zone === null ? "a-trier" : isNear(a.zone) ? "filles-academie" : "autres";
  return "autres";
}

export interface Outcome {
  /** Vers l'académie, sur la liste d'attente, ou à distance. */
  kind: "academie" | "liste" | "distance" | "merci";
  title: string;
  text: string;
  /** Ce qui est noté quand la personne touche « Avertis-moi ». */
  want: Want | null;
}
/** La fin du parcours : une seule prochaine étape, celle qui répond à ce que la personne a demandé. */
export function outcomeOf(a: HubAnswers): Outcome {
  if (a.help === "collab") return { kind: "merci", title: "Message reçu", text: "Je lis tout. Si c'est un bon match, je te réponds.", want: null };
  const plan = a.help === "plan";
  if (segmentOf(a) === "filles-academie")
    return a.help === "un-a-un"
      ? { kind: "academie", title: "Commence par un essai gratuit", text: "Je coache des filles de 8 à 14 ans à New Valkyria. Viens me voir travailler, on regarde le un à un ensuite.", want: "un-a-un" }
      : { kind: "academie", title: plan ? "Et pour aller plus vite" : a.help === "aide" ? "Commence par un essai gratuit" : "Ce groupe existe déjà", text: "Je coache des filles de 8 à 14 ans à New Valkyria. Le premier essai est gratuit.", want: null };
  if (a.help === "aide") return { kind: "merci", title: "Je regarde ça et je t'écris", text: "Je lis ta réponse, puis je te dis par où commencer.", want: null };
  if (a.zone !== null && !isNear(a.zone)) return { kind: "distance", title: "Tu es loin, mais garde ta place", text: "Je n'offre pas encore de suivi à distance. Si j'en ouvre un, les gens de ma liste sont avertis en premier.", want: "distance" };
  const want: Want = a.help === "groupe" ? "groupe" : "un-a-un";
  if (plan) return { kind: "liste", title: "Et pour aller plus vite", text: "Quand j'ouvre des places de coaching, les gens de ma liste passent en premier.", want };
  return {
    kind: "liste",
    title: a.help === "groupe" ? "Mon prochain groupe se remplit par la liste" : "Mes places un à un passent par la liste",
    text: a.help === "groupe" ? "Je n'ai pas encore de groupe ouvert pour cet âge. Dès que j'en ouvre un, la liste est avertie en premier." : "Je n'ai pas de place ouverte pour cet âge en ce moment. Dès que j'en ouvre, la liste est avertie en premier.",
    want
  };
}

export const SEGMENTS: Record<Segment, { label: string; admin: string }> = {
  "a-trier": { label: "À trier", admin: "Ils ont laissé leurs coordonnées, puis sont partis avant de dire ce qu'ils cherchent. Écris-leur en premier." },
  "filles-academie": { label: "Filles, New Valkyria", admin: "8 à 14 ans, tout près. Chacune a aussi sa fiche dans les prospects de l'académie." },
  garcons: { label: "Garçons", admin: "8 à 14 ans. À avertir quand tu ouvres des places." },
  juveniles: { label: "Juvéniles", admin: "15 à 17 ans, gars et filles. À avertir quand tu ouvres des places." },
  adultes: { label: "Adultes", admin: "18 ans et plus, gars et filles. À avertir quand tu ouvres des places." },
  autres: { label: "Autres", admin: "Moins de 8 ans, ou filles trop loin de New Valkyria." },
  collab: { label: "Clubs, écoles et marques", admin: "Ils veulent travailler avec toi." }
};
export const SEGMENT_ORDER: Segment[] = ["a-trier", "filles-academie", "garcons", "juveniles", "adultes", "autres", "collab"];

/** ?de=tiktok dans la bio de chaque réseau. */
export const networkParam = (raw: unknown): FollowerNetwork | null => FOLLOWER_NETWORKS.find((n) => n === String(raw ?? "").trim().toLowerCase()) ?? null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/;
const line = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
export const isUuid = (x: unknown): x is string => typeof x === "string" && UUID.test(x);
export const okEmail = (x: string) => EMAIL.test(x.trim().toLowerCase());
/** 8 à 15 chiffres : un numéro d'ici ou d'ailleurs. */
export const okPhone = (x: string) => { const n = x.replace(/\D/g, "").length; return n >= 8 && n <= 15; };
/** Le premier champ à corriger, ou null. */
export const contactError = (c: { name: string; phone: string; email: string }) => (c.name.trim().length < 2 ? "Écris ton nom." : !okPhone(c.phone) ? "Vérifie ton numéro." : !okEmail(c.email) ? "Vérifie ton courriel." : null);

export interface HubRow {
  clientId: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  answers: HubAnswers;
  segment: Segment;
  network: FollowerNetwork | null;
  /** Rendu au bout du parcours. */
  done: boolean;
  /** A touché « Avertis-moi » : l'accord pour un envoi de groupe. */
  notify: boolean;
  wants: Want[];
}
/** Lit ce que la page envoie, à n'importe quelle étape. Le canal et « fini » sont toujours calculés ici.
 *  « oublie » : un jeune de moins de 14 ans seul ; ses coordonnées ne se gardent pas tant que ce ne sont pas celles d'un parent. */
export function readHub(raw: Record<string, unknown>): { keep: HubRow } | { forget: string } | null {
  if (!isUuid(raw.clientId)) return null;
  const pick = <T extends string>(list: readonly { id: T }[], x: unknown) => list.find((o) => o.id === x)?.id ?? null;
  const answers: HubAnswers = {
    help: pick(HELPS, raw.help),
    forWhom: raw.forWhom === "moi" || raw.forWhom === "enfant" ? raw.forWhom : null,
    gender: raw.gender === "fille" || raw.gender === "gars" || raw.gender === "autre" ? raw.gender : null,
    age: AGES.find((n) => n === raw.age) ?? null,
    zone: pick(ZONES, raw.zone),
    goal: goalOf(typeof raw.goal === "string" ? raw.goal : null)?.id ?? null,
    message: typeof raw.message === "string" ? raw.message.trim().slice(0, 2000) : "",
    parentOk: raw.parentOk === true
  };
  if (childAlone(answers) && !answers.parentOk) return { forget: raw.clientId };
  const name = line(raw.name, 80);
  const mail = line(raw.email, 160).toLowerCase();
  const tel = line(raw.phone, 30);
  const email = okEmail(mail) ? mail : null;
  const phone = okPhone(tel) ? tel : null;
  if (!email && !phone) return null;
  const done = name.length >= 2 && !!email && !!phone && nextQuestion(answers) === null;
  return { keep: { clientId: raw.clientId, name: name || null, email, phone, answers, segment: segmentOf(answers), network: networkParam(raw.network), done, notify: done && raw.notify === true, wants: done ? readWants(raw.wants) : [] } };
}

export interface SavedContact {
  id: string;
  segment: Segment;
  help: Help | null;
  forWhom: string | null;
  gender: string | null;
  age: number | null;
  zone: string | null;
  goal: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  message: string | null;
  /** Parti avant la fin. */
  draft: boolean;
  /** A touché « Avertis-moi » : peut recevoir un envoi de groupe. */
  consent: boolean;
  wants: Want[];
  network: string | null;
  status: "nouveau" | "contacte";
  inAcademy: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Les courriels d'un canal, chacun une fois, à coller en copie cachée. Seulement ceux qui ont touché « Avertis-moi ». */
export const emailsOf = (rows: Pick<SavedContact, "email" | "consent">[]) => [...new Set(rows.flatMap((r) => (r.email && r.consent ? [r.email.toLowerCase()] : [])))].join(", ");

/** Le mot à envoyer à la main, un à la fois, selon ce que la personne cherchait. */
export function comeBackText(r: Pick<SavedContact, "contactName" | "network" | "help">): string {
  const first = r.contactName?.split(" ")[0];
  const hello = `Salut${first ? ` ${first}` : ""}, c'est JP, le coach de soccer. Tu es passé par ma page.`;
  const link = `https://www.newvalkyria.com/jp${r.network ? `?de=${r.network}` : ""}`;
  if (r.help === "collab") return `${hello} Qu'est-ce que tu avais en tête pour travailler ensemble ?`;
  if (r.help === "aide") return `${hello} Tu veux t'améliorer, alors dis-moi : qu'est-ce qui te bloque le plus en ce moment ?`;
  if (r.help === "plan" && PLAN_OPEN) return `${hello} Ton plan gratuit t'attend ici : ${link}. Si tu préfères, dis-moi ce que tu veux améliorer et je te réponds.`;
  if (r.help === "un-a-un" || r.help === "groupe") return `${hello} Tu cherchais ${r.help === "groupe" ? "un groupe" : "du coaching un à un"}. C'est pour toi ou pour ton enfant, et quel âge ?`;
  return `${hello} Qu'est-ce que tu cherches en ce moment ? Je te dis par où commencer.`;
}

/** Le chemin d'une visite : ouvert, commencé, rendu aux coordonnées, fini. On voit où les gens décrochent. */
export const HUB_STEPS = ["vu", "commence", "infos", "fini"] as const;
export type HubStep = (typeof HUB_STEPS)[number];
export const stepPath = (s: HubStep) => (s === "vu" ? "/jp" : `/jp/${s}`);

export interface HubFunnel {
  seen: number;
  started: number;
  /** Rendus à l'écran des coordonnées. */
  reached: number;
  finished: number;
}
export function funnelOf(rows: { visit: string; path: string }[]): HubFunnel {
  const by = (s: HubStep) => new Set(rows.filter((r) => r.path === stepPath(s)).map((r) => r.visit));
  const finished = by("fini");
  const reached = new Set([...by("infos"), ...finished]);
  const started = new Set([...by("commence"), ...reached]);
  return { seen: new Set([...by("vu"), ...started]).size, started: started.size, reached: reached.size, finished: finished.size };
}

/** Assez de monde pour un groupe ? On compte par tranche d'âge et par région, jamais un total qui mélange tout. */
export const GROUP_SIZE = 6;
export function demandOf(rows: Pick<SavedContact, "segment" | "age" | "zone" | "gender" | "wants" | "help">[]) {
  const band = (a: number) => (a >= 18 ? "18 ans et plus" : a >= 15 ? "15 à 17 ans" : a >= 11 ? "11 à 14 ans" : a >= 8 ? "8 à 10 ans" : "Moins de 8 ans");
  const m = new Map<string, { age: string; zone: string; gender: string; count: number; wants: Record<Want, number> }>();
  for (const r of rows) {
    if (r.segment === "collab" || r.segment === "filles-academie" || r.age === null) continue;
    const zone = ZONES.find((z) => z.id === r.zone)?.label ?? "Région inconnue";
    const gender = r.gender === "gars" ? "Gars" : r.gender === "fille" ? "Filles" : "Autre";
    const key = `${band(r.age)}|${zone}|${gender}`;
    const cur = m.get(key) ?? { age: band(r.age), zone, gender, count: 0, wants: { "un-a-un": 0, groupe: 0, distance: 0 } };
    cur.count++;
    // Ce qu'elle est venue chercher compte aussi, même sans avoir touché « Avertis-moi ».
    for (const w of new Set<Want>([...r.wants, ...(r.help === "un-a-un" || r.help === "groupe" ? [r.help] : [])])) cur.wants[w]++;
    m.set(key, cur);
  }
  return [...m.values()].sort((a, b) => b.count - a.count);
}
