/** Prendre soin des commanditaires (JP, 23 déc. 2026 : « qu'ils soient chouchoutés… pas laissé au hasard ») : la même
 *  suite d'attentions pour chacun, datée, cochée, jamais envoyée toute seule. Règles pures, testées. */

export type TouchKind = "appel" | "post" | "message" | "invitation" | "rapport" | "site";
export const TOUCH_KIND: Record<TouchKind, string> = { appel: "Appel", post: "Post", message: "Message", invitation: "Invitation", rapport: "Rapport", site: "Site" };

export interface TouchRule {
  id: string;
  kind: TouchKind;
  title: string;
  /** Jours après le début du suivi, ou jour fixe de l'année (MM-JJ). */
  after: number | string;
}
export const TOUCHES: TouchRule[] = [
  { id: "merci-appel", kind: "appel", title: "L'appeler pour dire merci et demander ce qui l'aiderait", after: 0 },
  { id: "post-presentation", kind: "post", title: "Publier un post qui présente son entreprise", after: 7 },
  { id: "logo-site", kind: "site", title: "Vérifier que son logo et son lien sont sur le site", after: 10 },
  { id: "mot-photo", kind: "message", title: "Lui envoyer un mot de merci avec une photo de l'équipe", after: 30 },
  { id: "post-logo", kind: "post", title: "Publier son logo en action, sur un maillot ou au match", after: 75 },
  { id: "invitation-match", kind: "invitation", title: "L'inviter à un match, avec un mot des filles", after: 120 },
  { id: "rapport", kind: "rapport", title: "Lui envoyer ses chiffres : vues, matchs, familles rejointes", after: 180 },
  { id: "post-histoire", kind: "post", title: "Publier ce que son aide a permis cette saison", after: 210 },
  { id: "renouvellement", kind: "appel", title: "L'appeler pour l'année suivante, avant qu'il y pense", after: "11-01" },
  { id: "voeux", kind: "message", title: "Lui envoyer nos vœux des Fêtes", after: "12-18" }
];

export const SPONSOR_CARE_KEY = "commanditaires_attentions";
/** Les commanditaires d'avant cette date commencent leur suivi ce jour-là : rien n'est « en retard » d'avance. */
export const CARE_START = "2027-01-04";

export interface TouchState {
  done?: string | null;
  /** Date changée par JP. */
  due?: string | null;
  /** Lien du post, ou une note. */
  note?: string;
}
export interface CustomTouch {
  id: string;
  sponsorId: string;
  kind: TouchKind;
  title: string;
  due: string;
}
export interface CareState {
  touches: Record<string, TouchState>;
  custom: CustomTouch[];
}
export const EMPTY_CARE: CareState = { touches: {}, custom: [] };

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const KINDS = Object.keys(TOUCH_KIND) as TouchKind[];

export function readCare(raw: unknown): CareState {
  let v: any = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      v = null;
    }
  }
  const touches: CareState["touches"] = {};
  for (const [k, t] of Object.entries((v?.touches ?? {}) as Record<string, any>)) {
    if (t && typeof t === "object") touches[k] = { done: isDate(t.done) ? t.done : null, due: isDate(t.due) ? t.due : null, note: typeof t.note === "string" ? t.note.slice(0, 500) : "" };
  }
  const custom = (Array.isArray(v?.custom) ? v.custom : [])
    .filter((c: any) => c && typeof c.id === "string" && typeof c.sponsorId === "string" && typeof c.title === "string" && c.title.trim() && isDate(c.due))
    .map((c: any) => ({ id: c.id, sponsorId: c.sponsorId, kind: KINDS.includes(c.kind) ? c.kind : "message", title: c.title.trim().slice(0, 200), due: c.due }));
  return { touches, custom };
}

export interface CareSponsor {
  id: string;
  name: string;
  contact: string | null;
  since: string;
}
export interface Touch {
  key: string;
  sponsorId: string;
  sponsor: string;
  kind: TouchKind;
  title: string;
  due: string;
  done: string | null;
  note: string;
  custom: boolean;
  state: "fait" | "retard" | "bientot" | "plus-tard";
}

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const touchKey = (sponsorId: string, touchId: string) => `${sponsorId}|${touchId}`;

export function touchesOf(sponsors: CareSponsor[], care: CareState, today: string): Touch[] {
  const list = sponsors.flatMap((s) => {
    const from = s.since > CARE_START ? s.since : CARE_START;
    const fixed = (md: string) => (`${from.slice(0, 4)}-${md}` >= from ? `${from.slice(0, 4)}-${md}` : `${Number(from.slice(0, 4)) + 1}-${md}`);
    const rules = TOUCHES.map((t) => ({ id: t.id, kind: t.kind, title: t.title, due: typeof t.after === "string" ? fixed(t.after) : addDays(from, t.after), custom: false }));
    const own = care.custom.filter((c) => c.sponsorId === s.id).map((c) => ({ id: c.id, kind: c.kind, title: c.title, due: c.due, custom: true }));
    return [...rules, ...own].map((t): Touch => {
      const key = touchKey(s.id, t.id);
      const st = care.touches[key] ?? {};
      const due = st.due ?? t.due;
      return { key, sponsorId: s.id, sponsor: s.name, kind: t.kind, title: t.title, due, done: st.done ?? null, note: st.note ?? "", custom: t.custom, state: st.done ? "fait" : due < today ? "retard" : due <= addDays(today, 14) ? "bientot" : "plus-tard" };
    });
  });
  return list.sort((a, b) => a.due.localeCompare(b.due) || a.sponsor.localeCompare(b.sponsor, "fr"));
}

export const careProgress = (touches: Touch[]) => ({ done: touches.filter((t) => t.done).length, total: touches.length, late: touches.filter((t) => t.state === "retard").length, next: touches.find((t) => !t.done) ?? null });

/** Le texte prêt à copier. Rien ne part tout seul ; aucun montant, aucune promesse nouvelle. */
export function touchText(t: Pick<Touch, "title" | "kind" | "sponsor"> & { key: string }, contact: string | null): string | null {
  const id = t.key.split("|")[1];
  const hello = `Bonjour${contact ? ` ${contact.split(" ")[0]}` : ""},`;
  const texts: Record<string, string> = {
    "post-presentation": `Merci à ${t.sponsor} de croire au soccer féminin ici, dans les Laurentides.\n\nGrâce à des entreprises comme elle, nos filles s'entraînent toute l'année.\n\nAllez leur dire bonjour de notre part.`,
    "mot-photo": `${hello}\n\nVoici l'équipe que vous aidez à avancer. Les filles portent vos couleurs avec fierté.\n\nMerci d'être là. Si on peut vous rendre service à notre tour, dites-le-nous.\n\nL'équipe New Valkyria`,
    "post-logo": `Sur le terrain avec ${t.sponsor}.\n\nMerci de permettre à nos filles de jouer, d'apprendre et de rêver plus grand.`,
    "invitation-match": `${hello}\n\nNos filles aimeraient vous rencontrer. Seriez-vous libre pour venir les voir jouer à leur prochain match ? Elles vous ont préparé un petit mot.\n\nL'équipe New Valkyria`,
    rapport: `${hello}\n\nVoici ce que votre soutien a donné jusqu'ici :\n- Vues de nos publications avec votre nom : \n- Matchs joués avec votre logo : \n- Familles rejointes : \n\nQu'est-ce qui vous serait le plus utile pour la suite ?\n\nL'équipe New Valkyria`,
    "post-histoire": `Cette saison, ${t.sponsor} a aidé nos filles à s'entraîner et à jouer.\n\nMerci d'avoir été là, du premier entraînement au dernier match.`,
    voeux: `${hello}\n\nToute l'équipe et les filles vous souhaitent de belles Fêtes. Merci de faire partie de l'aventure.\n\nL'équipe New Valkyria`
  };
  return texts[id] ?? null;
}
