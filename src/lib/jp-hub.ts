import { FOLLOWER_NETWORKS, type FollowerNetwork } from "@/lib/marketing-posts-core";

/** La page de liens de JP Coach, /jp (JP, 25 déc. 2026) : un seul lien dans chaque bio, puis un tri en 30 secondes, comme
 *  la « roadmap » d'Alex Hormozi. Chaque personne repart tout de suite avec un plan de 7 jours et reste dans son canal :
 *  une fille du bon âge, tout près, va à New Valkyria ; les gars, les juvéniles et les autres sont avertis quand ça ouvre.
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

export type Segment = "filles-academie" | "garcons" | "juveniles" | "adultes" | "autres" | "collab";
export type Interest = "plan" | "un-a-un";

/** Ce que la personne prendrait si JP l'ouvrait : c'est ce qui dit quel groupe ouvrir en premier, et pour qui. */
export const WANTS = [
  { id: "un-a-un", label: "Du coaching un à un" },
  { id: "groupe", label: "Un petit groupe" },
  { id: "distance", label: "Un plan à distance" }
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

export type Gender = "fille" | "gars" | "autre";
export function segmentOf(a: { gender: Gender; age: number; zone: Zone }): Exclude<Segment, "collab"> {
  if (a.age >= JUVENILE_AGES.min && a.age <= JUVENILE_AGES.max) return "juveniles";
  if (a.age >= ACADEMY_AGES.min && a.age <= ACADEMY_AGES.max) {
    if (a.gender === "gars") return "garcons";
    if (a.gender === "fille" && ZONES.find((z) => z.id === a.zone)?.near) return "filles-academie";
  }
  return a.age > JUVENILE_AGES.max ? "adultes" : "autres";
}

/** Une joueuse ou un joueur de moins de 14 ans : les coordonnées sont celles du parent, même si l'enfant tient le téléphone. */
export const needsParent = (forWhom: "moi" | "enfant", age: number) => forWhom === "enfant" || age < PARENT_UNDER;

export const SEGMENTS: Record<Segment, { label: string; admin: string; title: string; next: string }> = {
  "filles-academie": { label: "Filles, New Valkyria", admin: "8 à 14 ans, tout près. Chacune a aussi sa fiche dans les prospects de l'académie.", title: "Bonne nouvelle : ce groupe existe déjà", next: "Je coache aussi à New Valkyria, une académie de soccer pour filles de 8 à 14 ans. Le premier essai est gratuit." },
  garcons: { label: "Garçons", admin: "8 à 14 ans. À avertir quand tu ouvres des plages de coaching un à un.", title: "Ta place est gardée sur la liste", next: "Je n'ai pas encore de plage pour les gars de cet âge. Dès que j'en ouvre, les gens de la liste sont avertis en premier." },
  juveniles: { label: "Juvéniles", admin: "15 à 17 ans, gars et filles. À avertir quand tu ouvres un groupe.", title: "Ta place est gardée sur la liste", next: "Je n'ai pas encore de groupe juvénile. Dès que j'en ouvre un, les gens de la liste sont avertis en premier." },
  adultes: { label: "Adultes", admin: "18 ans et plus, gars et filles. À avertir quand tu ouvres un groupe ou du un à un.", title: "Ta place est gardée sur la liste", next: "Je n'ai pas encore de groupe pour adultes. Dès que j'en ouvre un, les gens de la liste sont avertis en premier." },
  autres: { label: "Autres", admin: "Moins de 8 ans, ou filles trop loin de New Valkyria.", title: "C'est noté", next: "Je n'ai rien d'ouvert pour toi en ce moment. Si ça change, tu seras averti. En attendant, ton plan est juste ici." },
  collab: { label: "Clubs, écoles et marques", admin: "Ils veulent travailler avec toi.", title: "Message reçu", next: "Je lis tout. Si c'est un bon match, je te réponds par courriel." }
};
export const SEGMENT_ORDER: Segment[] = ["filles-academie", "garcons", "juveniles", "adultes", "autres", "collab"];

/** ?de=tiktok dans la bio de chaque réseau. */
export const networkParam = (raw: unknown): FollowerNetwork | null => FOLLOWER_NETWORKS.find((n) => n === String(raw ?? "").trim().toLowerCase()) ?? null;

export interface HubContact {
  clientId: string;
  interest: Interest | "collab";
  forWhom: "moi" | "enfant" | null;
  firstName: string | null;
  gender: Gender | null;
  age: number | null;
  zone: Zone | null;
  goal: string | null;
  contactName: string;
  email: string;
  phone: string | null;
  message: string | null;
  network: FollowerNetwork | null;
  segment: Segment;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/;
const line = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Vérifie une réponse. Le canal est toujours calculé ici, jamais reçu de la page. */
export function readContact(raw: Record<string, unknown>): { ok: true; value: HubContact } | { ok: false; error: string } {
  const no = (error: string) => ({ ok: false as const, error });
  const clientId = String(raw.clientId ?? "");
  if (!UUID.test(clientId)) return no("Recharge la page et réessaie.");
  if (raw.consent !== true) return no("Coche la case pour que je puisse t'écrire.");
  const contactName = line(raw.contactName, 80);
  const email = line(raw.email, 160).toLowerCase();
  if (contactName.length < 2) return no("Écris ton nom.");
  if (!EMAIL.test(email)) return no("Vérifie ton courriel.");
  const phone = line(raw.phone, 30) || null;
  const network = networkParam(raw.network);
  if (raw.interest === "collab") {
    const message = typeof raw.message === "string" ? raw.message.trim().slice(0, 2000) : "";
    if (message.length < 5) return no("Écris-moi ce que tu as en tête.");
    return { ok: true, value: { clientId, interest: "collab", forWhom: null, firstName: null, gender: null, age: null, zone: null, goal: null, contactName, email, phone, message, network, segment: "collab" } };
  }
  const forWhom = raw.forWhom === "moi" || raw.forWhom === "enfant" ? raw.forWhom : null;
  const gender = raw.gender === "fille" || raw.gender === "gars" || raw.gender === "autre" ? raw.gender : null;
  const age = AGES.find((a) => a === raw.age) ?? null;
  const zone = ZONES.find((z) => z.id === raw.zone)?.id ?? null;
  const goal = goalOf(String(raw.goal ?? ""));
  if (!forWhom || !gender || !age || !zone || !goal) return no("Il manque une réponse.");
  const firstName = needsParent(forWhom, age) ? line(raw.firstName, 40) : line(raw.contactName, 40).split(" ")[0];
  if (firstName.length < 2) return no(forWhom === "enfant" ? "Écris le prénom de ton enfant." : "Écris ton prénom.");
  return { ok: true, value: { clientId, interest: raw.interest === "un-a-un" ? "un-a-un" : "plan", forWhom, firstName, gender, age, zone, goal: goal.id, contactName, email, phone, message: null, network, segment: segmentOf({ gender, age, zone }) } };
}

/** Une réponse pas finie : on la garde dès qu'on peut joindre la personne (courriel complet ou cellulaire de 10 chiffres).
 *  Jamais pour un jeune de moins de 14 ans qui remplit seul : il faut d'abord son parent. */
export interface HubDraft extends Omit<HubContact, "contactName" | "email"> {
  contactName: string | null;
  email: string | null;
}
export function readDraft(raw: Record<string, unknown>): HubDraft | null {
  const clientId = String(raw.clientId ?? "");
  const mail = line(raw.email, 160).toLowerCase();
  const email = EMAIL.test(mail) ? mail : null;
  const tel = line(raw.phone, 30);
  const phone = tel.replace(/\D/g, "").length >= 10 ? tel : null;
  if (!UUID.test(clientId) || (!email && !phone)) return null;
  const base = { clientId, contactName: line(raw.contactName, 80) || null, email, phone, network: networkParam(raw.network) };
  if (raw.interest === "collab") return { ...base, interest: "collab", forWhom: null, firstName: null, gender: null, age: null, zone: null, goal: null, message: typeof raw.message === "string" ? raw.message.trim().slice(0, 2000) || null : null, segment: "collab" };
  const forWhom = raw.forWhom === "moi" || raw.forWhom === "enfant" ? raw.forWhom : null;
  const gender = raw.gender === "fille" || raw.gender === "gars" || raw.gender === "autre" ? raw.gender : null;
  const age = AGES.find((a) => a === raw.age) ?? null;
  const zone = ZONES.find((z) => z.id === raw.zone)?.id ?? null;
  if (!forWhom || !gender || !age || !zone || (forWhom === "moi" && age < PARENT_UNDER)) return null;
  return { ...base, interest: raw.interest === "un-a-un" ? "un-a-un" : "plan", forWhom, firstName: line(raw.firstName, 40) || null, gender, age, zone, goal: goalOf(String(raw.goal ?? ""))?.id ?? null, message: null, segment: segmentOf({ gender, age, zone }) };
}

export interface SavedContact {
  id: string;
  segment: Segment;
  interest: string;
  forWhom: string | null;
  firstName: string | null;
  gender: string | null;
  age: number | null;
  zone: string | null;
  goal: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  message: string | null;
  /** Pas fini : joignable, mais la case d'accord n'est pas cochée. */
  draft: boolean;
  wants: Want[];
  network: string | null;
  status: "nouveau" | "contacte";
  inAcademy: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Les courriels d'un canal, chacun une fois, à coller en copie cachée. Seulement ceux qui ont coché la case. */
export const emailsOf = (rows: Pick<SavedContact, "email" | "draft">[]) => [...new Set(rows.flatMap((r) => (r.email && !r.draft ? [r.email.toLowerCase()] : [])))].join(", ");

/** Le mot à envoyer à quelqu'un qui n'a pas fini, à la main, un à la fois. */
export function comeBackText(r: Pick<SavedContact, "contactName" | "network" | "segment">): string {
  const first = r.contactName?.split(" ")[0];
  const hello = `Salut${first ? ` ${first}` : ""}, c'est JP, le coach de soccer.`;
  if (r.segment === "collab") return `${hello} Tu as commencé à m'écrire sur ma page. Qu'est-ce que tu avais en tête ?`;
  return `${hello} Tu as commencé ton plan de 7 jours sur ma page, il t'attend ici : https://www.newvalkyria.com/jp${r.network ? `?de=${r.network}` : ""}. Si tu préfères, dis-moi juste ce que tu veux améliorer et je te réponds.`;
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
export function demandOf(rows: Pick<SavedContact, "segment" | "age" | "zone" | "gender" | "wants">[]) {
  const band = (a: number) => (a >= 18 ? "18 ans et plus" : a >= 15 ? "15 à 17 ans" : a >= 11 ? "11 à 14 ans" : a >= 8 ? "8 à 10 ans" : "Moins de 8 ans");
  const m = new Map<string, { age: string; zone: string; gender: string; count: number; wants: Record<Want, number> }>();
  for (const r of rows) {
    if (r.segment === "collab" || r.segment === "filles-academie" || r.age === null) continue;
    const zone = ZONES.find((z) => z.id === r.zone)?.label ?? "Région inconnue";
    const gender = r.gender === "gars" ? "Gars" : r.gender === "fille" ? "Filles" : "Autre";
    const key = `${band(r.age)}|${zone}|${gender}`;
    const cur = m.get(key) ?? { age: band(r.age), zone, gender, count: 0, wants: { "un-a-un": 0, groupe: 0, distance: 0 } };
    cur.count++;
    for (const w of r.wants) cur.wants[w]++;
    m.set(key, cur);
  }
  return [...m.values()].sort((a, b) => b.count - a.count);
}
