/** Filles à recibler (JP, 8 déc. 2026) : toutes celles qui ont rempli un formulaire de la saison sans s'inscrire
 *  (formulaire pas payé, inscription annulée, « indisponible cette saison ») vont dans la liste des prospects.
 *  Une fille payée ailleurs (autre fiche, autre parent, programme à dates fixes, Sport-Études) n'y est jamais ;
 *  une fille à l'essai reste dans la section des essais ; une même fille n'apparaît qu'une fois.
 *  Un formulaire pas payé de moins de 2 jours reste dans les inscriptions (paiement peut-être en cours). Pur, testé. */

export type RetargetReason = "pas-paye" | "annulee" | "indisponible";

export const RETARGET_LABEL: Record<RetargetReason, string> = {
  "pas-paye": "Formulaire pas payé",
  annulee: "Inscription annulée",
  indisponible: "Indisponible cette saison"
};

/** Un formulaire pas payé plus récent que ça reste dans les inscriptions (la famille est peut-être en train de payer). */
export const PENDING_GRACE_HOURS = 48;

export interface RetargetInput {
  id: string;
  status: string;
  isTrial: boolean;
  createdAt: string;
  firstName: string | null;
  lastName: string | null;
  parentName: string | null;
  parentEmail: string | null;
  parentPhone: string | null;
  dob: string | null;
  program: string | null;
  source: string | null;
}

export interface RetargetGirl {
  id: string;
  name: string;
  birthYear: number | null;
  reason: RetargetReason;
  createdAt: string;
  parentName: string | null;
  parentEmail: string | null;
  parentPhone: string | null;
  program: string | null;
  source: string | null;
  /** Nombre de fiches de cette fille (doublons regroupés). */
  forms: number;
}

/** Prénom + nom sans accents, majuscules, espaces ni traits d'union. */
export const nameKey = (first: string | null | undefined, last: string | null | undefined) =>
  `${first ?? ""}${last ?? ""}`.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");

const firstKey = (first: string | null | undefined) => nameKey(first, "");
const mail = (e: string | null | undefined) => String(e ?? "").trim().toLowerCase();

export function reasonOf(r: Pick<RetargetInput, "status" | "isTrial" | "createdAt">, now: Date): RetargetReason | null {
  if (r.status === "cancelled") return "annulee";
  if (r.status === "unavailable") return "indisponible";
  if (r.status === "pending" && !r.isTrial && now.getTime() - Date.parse(r.createdAt) >= PENDING_GRACE_HOURS * 3600_000) return "pas-paye";
  return null;
}

/** Le formulaire pas payé n'est plus à montrer dans les inscriptions : il est dans la liste des prospects. */
export const movedToProspects = (r: Pick<RetargetInput, "status" | "isTrial" | "createdAt">, now: Date) => reasonOf(r, now) === "pas-paye";

/** Les filles à recibler. `paid` = toutes les inscriptions payées (toutes tables) ; `openTrials` = essais en cours. */
export function retargetList(
  rows: RetargetInput[],
  paid: { firstName: string | null; lastName: string | null; parentEmail: string | null }[],
  openTrials: { firstName: string | null; lastName: string | null; parentEmail: string | null }[],
  now: Date
): RetargetGirl[] {
  const known = (list: typeof paid) => ({
    names: new Set(list.map((p) => nameKey(p.firstName, p.lastName)).filter(Boolean)),
    firstMail: new Set(list.map((p) => `${firstKey(p.firstName)}|${mail(p.parentEmail)}`))
  });
  const isIn = (k: ReturnType<typeof known>, r: RetargetInput) =>
    k.names.has(nameKey(r.firstName, r.lastName)) || (!!mail(r.parentEmail) && k.firstMail.has(`${firstKey(r.firstName)}|${mail(r.parentEmail)}`));
  const paidK = known(paid);
  const trialK = known(openTrials);
  const byGirl = new Map<string, RetargetGirl>();
  for (const r of [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const reason = reasonOf(r, now);
    if (!reason || isIn(paidK, r) || isIn(trialK, r)) continue;
    const key = nameKey(r.firstName, r.lastName) || r.id;
    const prev = byGirl.get(key);
    if (prev) {
      prev.forms += 1;
      continue;
    }
    const year = r.dob ? Number(String(r.dob).slice(0, 4)) : NaN;
    byGirl.set(key, {
      id: r.id,
      name: [r.firstName, r.lastName].map((s) => String(s ?? "").trim()).filter(Boolean).join(" ") || "Sans nom",
      birthYear: Number.isFinite(year) ? year : null,
      reason,
      createdAt: r.createdAt,
      parentName: r.parentName,
      parentEmail: r.parentEmail,
      parentPhone: r.parentPhone,
      program: r.program,
      source: r.source,
      forms: 1
    });
  }
  return [...byGirl.values()];
}
