/** Académies partenaires (JP, 18 déc. 2026) : une académie voisine a des filles, mais jamais assez pour faire un groupe.
 *  Elle nous les réfère par son propre lien et garde une part de l'inscription pendant un an. Fichier PUR (testé) :
 *  l'entente, ses limites, ce que chaque académie rapporte et les textes prêts à envoyer. La base est dans
 *  club-partners-repo.ts. Stratégie : docs/strategie/offre-academies-voisines.md. */

export type PartnerStatus = "a-proposer" | "propose" | "accepte" | "refuse" | "termine";
export const PARTNER_STATUSES: PartnerStatus[] = ["a-proposer", "propose", "accepte", "refuse", "termine"];
export const PARTNER_STATUS_LABEL: Record<PartnerStatus, string> = {
  "a-proposer": "À proposer",
  propose: "Proposé, en attente",
  accepte: "A accepté",
  refuse: "A refusé",
  termine: "Entente terminée"
};

export type Reward = "argent" | "credit";

export interface PartnerTerms {
  /** Part du premier programme de la fille (0,5 = 50 %). */
  rateFirst: number;
  /** Part de ses autres programmes pendant l'année. */
  rateNext: number;
  /** Durée, à partir du premier paiement de la fille. */
  months: number;
  /** Maximum par programme : 50 % d'un programme avec des solos coûterait plus que ce qu'il rapporte. */
  capCents: number;
  /** Part du premier programme si l'académie préfère un crédit chez nous (matchs, terrains) plutôt que de l'argent. */
  creditRate: number;
  /** Places d'été gardées pour ses filles, jusqu'à cette date (0 = aucune). */
  heldPlaces: number;
  heldUntil: string;
}

/** L'offre de JP (18 déc. 2026) : 50 % du premier programme, puis 20 % des suivants pendant un an (environ 3 $ gagnés
 *  pour 1 $ donné, docs/strategie/offre-academies-voisines.md). Modifiable par club tant qu'elle n'a pas accepté. */
export const DEFAULT_TERMS: PartnerTerms = { rateFirst: 0.5, rateNext: 0.2, months: 12, capCents: 47500, creditRate: 0.6, heldPlaces: 5, heldUntil: "2027-02-15" };

/** L'ouverture des inscriptions de l'été : le jour proposé pour envoyer le message aux familles. */
export const SUMMER_OPENS = "2027-02-01";
/** Garantie : message envoyé et aucune fille venue après ce délai = une Journée filles gratuite. */
export const GUARANTEE_DAYS = 60;
export const GUARANTEE = `Envoyez le message à vos familles. Si aucune fille ne vient essayer dans les ${GUARANTEE_DAYS} jours, nous vous donnons quand même une Journée filles gratuite : une heure 100 % filles, avec notre équipe.`;

/** Un paiement ne donne droit à la part qu'après ce délai : la famille a pu changer d'idée et être remboursée. */
export const HOLD_DAYS = 30;
/** Sans réponse après ce nombre de jours, on relance. */
export const FOLLOW_UP_DAYS = 4;
/** Le lien reste reconnu sur l'appareil du parent pendant ce temps. */
export const LINK_DAYS = 60;

export const DEFAULT_EXTRAS = [
  "Dès que 6 de vos filles sont confirmées : une Journée filles gratuite, une heure avec notre équipe, chez vous ou chez nous. Chacune peut amener une amie.",
  "Les garçons qui nous écrivent et pour qui nous n'avons pas de groupe : nous leur donnons votre nom."
];

export interface Payout {
  id: string;
  on: string;
  cents: number;
  note: string | null;
  by: string;
}

export interface Partner {
  status: PartnerStatus;
  terms: PartnerTerms;
  reward: Reward;
  /** Ce qui s'ajoute à l'offre, une ligne par avantage. */
  extras: string[];
  proposedOn: string | null;
  /** Dernière visite de l'académie sur sa page d'offre. */
  viewedAt: string | null;
  answeredOn: string | null;
  /** Qui a répondu, et son mot. */
  answeredBy: string | null;
  answerNote: string | null;
  /** Jour où son message part aux familles : choisi en acceptant, confirmé quand c'est vraiment parti. */
  messageOn: string | null;
  messageSentOn: string | null;
  payouts: Payout[];
  /** Académie ajoutée pour le partenariat, pas pour un match. */
  partnerOnly: boolean;
  /** Un courriel à l'académie à chaque essai réservé par sa page (JP, 24 déc. 2026 : oui par défaut). */
  notify: boolean;
  /** Une fille qui s'inscrit quitte l'académie, qui la recommande chez nous (JP, 24 déc. 2026 : CDF SoccerPlus). Sinon, elle
   *  reste sa joueuse et vient chez nous en plus. */
  transfer: boolean;
  /** Quand le courriel de l'entente et celui pour les parents lui sont partis (JP clique). */
  kitSentAt: string | null;
  /** Dernière fois qu'on lui a demandé s'il a des filles (JP, 24 déc. 2026 : chaque mois). */
  askedOn: string | null;
  /** Inscriptions des filles recommandées avant toute entente (JP, 24 déc. 2026 : Eagles) : l'origine, gardée en mémoire,
   *  jamais dans les chiffres ni dans la part. */
  before: string[];
}

const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return v !== null && v !== "" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max) || null;
const dayOrNull = (v: unknown) => (/^\d{4}-\d{2}-\d{2}/.test(String(v ?? "")) ? String(v).slice(0, 10) : null);

export function normalizeTerms(raw: any): PartnerTerms {
  const d = DEFAULT_TERMS;
  return {
    rateFirst: num(raw?.rateFirst, 0, 0.6, d.rateFirst),
    rateNext: num(raw?.rateNext, 0, 0.6, d.rateNext),
    months: Math.round(num(raw?.months, 1, 24, d.months)),
    capCents: Math.round(num(raw?.capCents, 0, 200000, d.capCents)),
    creditRate: num(raw?.creditRate, 0, 0.8, d.creditRate),
    heldPlaces: Math.round(num(raw?.heldPlaces, 0, 30, d.heldPlaces)),
    heldUntil: dayOrNull(raw?.heldUntil) ?? d.heldUntil
  };
}

export function normalizePartner(raw: any): Partner | null {
  if (!raw || typeof raw !== "object") return null;
  return {
    status: PARTNER_STATUSES.includes(raw.status) ? raw.status : "a-proposer",
    terms: normalizeTerms(raw.terms),
    reward: raw.reward === "credit" ? "credit" : "argent",
    extras: Array.isArray(raw.extras) ? raw.extras.map((x: unknown) => text(x, 300)).filter(Boolean).slice(0, 8) : [...DEFAULT_EXTRAS],
    proposedOn: dayOrNull(raw.proposedOn),
    viewedAt: raw.viewedAt ? String(raw.viewedAt) : null,
    answeredOn: dayOrNull(raw.answeredOn),
    answeredBy: text(raw.answeredBy, 120),
    answerNote: text(raw.answerNote, 1000),
    messageOn: dayOrNull(raw.messageOn),
    messageSentOn: dayOrNull(raw.messageSentOn),
    payouts: (Array.isArray(raw.payouts) ? raw.payouts : [])
      .filter((p: any) => p && Number(p.cents) > 0 && dayOrNull(p.on))
      .map((p: any) => ({ id: String(p.id), on: dayOrNull(p.on)!, cents: Math.round(Number(p.cents)), note: text(p.note, 200), by: String(p.by ?? "JP") })),
    partnerOnly: raw.partnerOnly === true,
    notify: raw.notify !== false,
    transfer: raw.transfer === true,
    kitSentAt: raw.kitSentAt ? String(raw.kitSentAt) : null,
    askedOn: dayOrNull(raw.askedOn),
    before: Array.isArray(raw.before) ? raw.before.map(String).filter((x: string) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 50) : []
  };
}

export const newPartner = (partnerOnly: boolean): Partner => normalizePartner({ partnerOnly })!;

/** Le passage d'un statut à l'autre garde les bonnes dates. */
export function withStatus(p: Partner, status: PartnerStatus, today: string): Partner {
  if (status === p.status) return p;
  if (status === "a-proposer") return { ...p, status, proposedOn: null, answeredOn: null, answeredBy: null, answerNote: null, messageOn: null, messageSentOn: null };
  if (status === "propose") return { ...p, status, proposedOn: today, answeredOn: null, answeredBy: null, answerNote: null, messageOn: null, messageSentOn: null };
  return { ...p, status, proposedOn: p.proposedOn ?? today, answeredOn: status === "termine" ? p.answeredOn : today };
}

/** Code lisible du lien : « Académie sportive Primo » → PRIMO + 2 chiffres. */
export function codeBase(name: string): string {
  const words = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  const joined: string[] = [];
  // « E.S.M. » = des lettres seules : on les recolle.
  let single = false;
  for (const w of words) {
    if (w.length === 1 && single) joined[joined.length - 1] += w;
    else joined.push(w);
    single = w.length === 1;
  }
  const common = new Set(["ACADEMIE", "ACADEMY", "ASSOCIATION", "CLUB", "SOCCER", "FOOT", "FOOTBALL", "SPORTIVE", "SPORTIF", "SPORT", "FC", "SC", "AS", "CS", "DE", "DU", "LA", "LE", "LES", "DES", "THE", "ECOLE", "CANADA"]);
  const word = joined.find((w) => !common.has(w) && w.length >= 3) ?? joined.join("");
  return (word || "CLUB").slice(0, 9).padEnd(3, "X");
}

/** Code lu dans un lien ou envoyé par un formulaire ; null s'il n'a pas la bonne forme. */
export function parsePartnerCode(raw: unknown): string | null {
  const c = String(raw ?? "").trim().toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(c) ? c : null;
}

export const familyLink = (site: string, code: string) => `${site.replace(/\/$/, "")}/avec/${code}`;
export const offerLink = (site: string, token: string) => `${site.replace(/\/$/, "")}/partenaire-club/${token}`;

/* ── Ce que l'académie rapporte ────────────────────────────────────── */

export interface PartnerRow {
  id: string;
  /** Prénom et nom sans accents ni espaces. */
  girl: string;
  firstName: string;
  lastName: string;
  dob: string | null;
  /** Code du lien par lequel cette fiche est arrivée. */
  partnerCode: string | null;
  createdAt: string;
  isTrial: boolean;
  status: string;
  program: string;
  /** Programme sans part : tournoi vendu au prix coûtant, solo privé (un éducateur pour une fille). */
  excluded: boolean;
  receipts: { cents: number; on: string }[];
}

export interface PartnerGirl {
  name: string;
  since: string;
  /** Première journée payée ; null = pas encore inscrite. */
  firstPaidOn: string | null;
  until: string | null;
  programs: string[];
  receivedCents: number;
  shareCents: number;
  /** Déjà inscrite ou déjà venue à l'essai avant le lien : elle ne compte pas. */
  knownBefore: boolean;
}

export interface PartnerResults {
  sent: number;
  registered: number;
  receivedCents: number;
  shareCents: number;
  /** Part dont le délai de 30 jours est passé, moins ce qui est déjà versé. */
  dueCents: number;
  /** Part encore dans le délai. */
  waitingCents: number;
  paidOutCents: number;
  /** Ce qui reste à l'académie après la part et les frais Stripe (avant terrain et éducateurs). */
  netCents: number;
  girls: PartnerGirl[];
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => iso(new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000));
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m - 1 + n, Math.min(d, last), 12)));
}

/** Part d'un programme : le taux sur l'argent vraiment reçu, jusqu'au plafond. */
export const shareOf = (cents: number, rate: number, cap: number) => Math.min(cap > 0 ? cap : Infinity, Math.round(cents * rate));
const stripeFee = (cents: number) => (cents > 0 ? Math.round(cents * 0.029) + 30 : 0);

/** Les conditions en crédit : tout monte dans la même proportion que le premier programme (50 → 60 %, 20 → 24 %). */
export function creditTerms(t: PartnerTerms): PartnerTerms {
  const k = t.rateFirst > 0 ? t.creditRate / t.rateFirst : 1;
  return { ...t, rateFirst: t.creditRate, rateNext: Math.round(t.rateNext * k * 100) / 100, capCents: Math.round(t.capCents * k) };
}
export const effectiveTerms = (p: Partner): PartnerTerms => (p.reward === "credit" ? creditTerms(p.terms) : p.terms);

export function partnerResults(code: string, partner: Partner, rows: PartnerRow[], today: string): PartnerResults {
  const t = effectiveTerms(partner);
  const byGirl = new Map<string, PartnerRow[]>();
  for (const r of rows) byGirl.set(r.girl, [...(byGirl.get(r.girl) ?? []), r]);

  const girls: PartnerGirl[] = [];
  let released = 0;
  let net = 0;
  for (const all of byGirl.values()) {
    const mine = all.filter((r) => r.partnerCode === code).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const first = mine[0];
    if (!first) continue;
    // Même nom, autre date de naissance = une autre fille.
    const same = all.filter((r) => !r.dob || !first.dob || r.dob === first.dob);
    // Recommandée avant l'entente, puis revenue par le lien : elle n'est pas une nouvelle fille.
    const knownBefore = same.some((r) => partner.before.includes(r.id)) || same.some((r) => r.createdAt < first.createdAt && (r.isTrial || r.status === "paid" || (r.partnerCode !== null && r.partnerCode !== code)));
    const paid = same
      .filter((r) => r.status === "paid" && !r.isTrial && !r.excluded && r.receipts.length)
      .map((r) => ({ ...r, receipts: [...r.receipts].sort((a, b) => a.on.localeCompare(b.on)) }))
      .sort((a, b) => a.receipts[0].on.localeCompare(b.receipts[0].on));
    const firstPaidOn = paid[0]?.receipts[0].on ?? null;
    const until = firstPaidOn ? addMonths(firstPaidOn, t.months) : null;
    const g: PartnerGirl = { name: `${first.firstName} ${first.lastName}`.trim(), since: first.createdAt.length > 10 ? new Date(first.createdAt).toLocaleDateString("en-CA", { timeZone: "America/Toronto" }) : first.createdAt, firstPaidOn, until, programs: [], receivedCents: 0, shareCents: 0, knownBefore };
    if (!knownBefore && until) {
      paid.forEach((r, i) => {
        const inYear = r.receipts.filter((x) => x.on < until);
        if (!inYear.length) return;
        const rate = i === 0 ? t.rateFirst : t.rateNext;
        const cap = t.capCents;
        const sum = (xs: { cents: number }[]) => xs.reduce((s, x) => s + x.cents, 0);
        const share = shareOf(sum(inYear), rate, cap);
        g.programs.push(r.program);
        g.receivedCents += sum(inYear);
        g.shareCents += share;
        released += shareOf(sum(inYear.filter((x) => addDays(x.on, HOLD_DAYS) <= today)), rate, cap);
        net += sum(inYear) - share - inYear.reduce((s, x) => s + stripeFee(x.cents), 0);
      });
    }
    girls.push(g);
  }
  girls.sort((a, b) => b.receivedCents - a.receivedCents || b.since.localeCompare(a.since));
  const counted = girls.filter((g) => !g.knownBefore);
  const shareCents = counted.reduce((s, g) => s + g.shareCents, 0);
  const paidOutCents = partner.payouts.reduce((s, p) => s + p.cents, 0);
  return {
    sent: counted.length,
    registered: counted.filter((g) => g.receivedCents > 0).length,
    receivedCents: counted.reduce((s, g) => s + g.receivedCents, 0),
    shareCents,
    dueCents: Math.max(0, released - paidOutCents),
    waitingCents: Math.max(0, shareCents - released),
    paidOutCents,
    netCents: net,
    girls
  };
}

/* ── Les mots ──────────────────────────────────────────────────────── */

export const pct = (rate: number) => `${Math.round(rate * 100)} %`;
export const dollars = (cents: number) => `${(cents / 100).toLocaleString("fr-CA", { maximumFractionDigits: 0 })} $`;
const months = (n: number) => (n === 12 ? "un an" : `${n} mois`);

/** « 50 % de son inscription pendant un an » ou « 50 % de son premier programme, puis 25 % des suivants, pendant un an ». */
export function shareSentence(t: PartnerTerms): string {
  return t.rateFirst === t.rateNext
    ? `${pct(t.rateFirst)} de ses inscriptions pendant ${months(t.months)}`
    : `${pct(t.rateFirst)} de son premier programme, puis ${pct(t.rateNext)} des suivants, pendant ${months(t.months)}`;
}

export const longDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(/^1 /, "1er ");

/** « 5 places de l'été sont gardées… » ; null s'il n'y en a pas ou si la date est passée : jamais une fausse urgence. */
export function heldSentence(t: PartnerTerms, today: string): string | null {
  return t.heldPlaces > 0 && today <= t.heldUntil ? `${t.heldPlaces} place${t.heldPlaces > 1 ? "s" : ""} de l'été 2027 ${t.heldPlaces > 1 ? "sont gardées" : "est gardée"} pour vos filles jusqu'au ${longDay(t.heldUntil)}.` : null;
}

/** Date proposée pour son message : l'ouverture de l'été, ou demain si elle est passée. */
export const defaultMessageDay = (today: string) => (today < SUMMER_OPENS ? SUMMER_OPENS : addDays(today, 1));

/** Le message devait partir et n'est pas confirmé. */
export const messageLate = (p: Partner, today: string) => p.status === "accepte" && !p.messageSentOn && today >= (p.messageOn ?? addDays(p.answeredOn ?? today, 3));
/** La garantie est due : message parti depuis 60 jours et aucune fille venue par le lien. */
export const guaranteeDue = (p: Partner, sent: number, today: string) => p.status === "accepte" && Boolean(p.messageSentOn) && sent === 0 && addDays(p.messageSentOn!, GUARANTEE_DAYS) <= today;

/** Les règles écrites, les mêmes pour l'académie et pour nous. */
export function rules(t: PartnerTerms): string[] {
  return [
    `La part se calcule sur l'argent vraiment reçu de la famille, jusqu'à ${dollars(t.capCents)} par programme. Une famille qui paie en versements donne une part à chaque versement.`,
    `Elle est versée ${HOLD_DAYS} jours après le paiement de la famille. Un programme remboursé n'en donne pas.`,
    "Elle compte pour une fille que nous ne connaissions pas et qui arrive par votre lien. Les tournois au prix coûtant, les solos privés, la boutique et les matchs n'en font pas partie.",
    "Elle est versée à l'académie, jamais à une personne, et les familles savent que nous sommes partenaires.",
    "Nous prenons les filles tant qu'il reste de la place dans leur groupe. Sinon, elles passent en premier sur la liste d'attente.",
    "Vous ne nous envoyez aucune liste de noms : les familles s'inscrivent elles-mêmes. Vous êtes avisés quand une famille réserve un essai par votre page (son nom et la date), jamais de son dossier.",
    "Le crédit sert sur nos plages de match et de terrain encore libres. Il ne s'échange pas contre de l'argent.",
    "Vous pouvez annoncer « programme filles avec New Valkyria », avec nos deux logos, tant que l'entente est en cours.",
    "Vous pouvez arrêter quand vous voulez, sans frais. Ce qui est gagné vous reste dû."
  ];
}

/** Ce que nous promettons pour que l'académie ne perde ni ses filles, ni ses familles. */
export const PROMISES = [
  "La fille reste votre joueuse : elle peut continuer ses pratiques et ses matchs avec vous.",
  "Nous ne sollicitons ni vos garçons, ni vos éducateurs.",
  "Le jour où vous avez assez de filles pour votre propre groupe, nous venons jouer votre premier match."
];

/** Quand une fille inscrite quitte l'académie, on ne lui promet pas le contraire. */
export const promisesFor = (transfer: boolean) => (transfer ? ["Une fille qui s'inscrit devient une joueuse de New Valkyria. Sa famille sait que c'est vous qui l'avez recommandée.", ...PROMISES.slice(1)] : PROMISES);

const hello = (contact: string | null | undefined) => `Bonjour${contact?.trim() ? ` ${contact.trim().split(/\s+/)[0]}` : ""},`;

/** Courriel à copier pour l'académie : court, une seule question. */
export function pitchEmail(club: string, contact: string | null, t: PartnerTerms, url: string, today: string, before = 0, transfer = false): { subject: string; body: string } {
  const held = heldSentence(t, today);
  return {
    subject: `Un programme filles pour ${club}`,
    body: `${hello(contact)}

${before ? `Vous nous avez déjà envoyé ${before} fille${before > 1 ? "s" : ""}, et vous n'avez rien reçu en retour. Merci, et je veux que ce soit gagnant pour vous aussi : à partir de la prochaine, vous touchez votre part.\n\n` : ""}Combien de filles avez-vous chez ${club} en ce moment ?

Si vous en avez, mais pas assez pour leur faire un groupe, ${transfer ? "je vous propose de leur offrir une vraie place dès maintenant" : "je vous propose d'offrir votre programme filles dès maintenant"} : sans embaucher, sans louer de terrain, sans rien payer. New Valkyria est une école de soccer 100 % filles. Vous envoyez un message déjà écrit à vos familles, avec nos deux logos, et nous faisons tout le reste.

- ${transfer ? "Une fille qui s'inscrit devient une joueuse de New Valkyria, et sa famille sait que c'est vous qui l'avez recommandée." : "Vos filles restent vos joueuses."}
- Pour chaque fille inscrite, ${club} garde ${shareSentence(t)}.
- Si aucune fille ne vient essayer dans les ${GUARANTEE_DAYS} jours après votre message, nous vous donnons quand même une Journée filles gratuite.${held ? `\n- ${held}` : ""}

Tout est écrit ici, et vous répondez en un clic :
${url}

Si ce n'est pas pour vous, dites-le-moi simplement, aucun problème.

Jean-Paul
New Valkyria`
  };
}

export function followUpText(club: string, contact: string | null, url: string): string {
  return `${hello(contact)} c'est Jean-Paul de New Valkyria. Combien de filles avez-vous chez ${club} en ce moment : deux, cinq, dix ? Je peux vous dire tout de suite s'il y a de la place pour elles. Votre programme filles est prêt ici : ${url}`;
}

/** L'appel de JP, dans l'ordre. Une question d'abord, l'offre ensuite, une date à la fin. */
export const CALL_SCRIPT: { step: string; say: string }[] = [
  { step: "1. Ouvrir, puis se taire", say: "« Salut, c'est Jean-Paul de New Valkyria. Question rapide : combien de filles as-tu dans tes groupes en ce moment ? »" },
  { step: "2. Le problème", say: "« Et qu'est-ce qui leur arrive, d'habitude, quand elles sont deux ou trois dans un groupe de gars ? »" },
  { step: "3. L'offre", say: "« Nous, on fait juste ça, des filles. Je te propose d'avoir ton programme filles dès cet été. Tu envoies un message que j'ai déjà écrit, on s'occupe du reste, elles restent tes joueuses, et tu gardes la moitié de leur première inscription. »" },
  { step: "4. Fixer la date", say: "« Je te garde 5 places jusqu'au 15 février. Ton message aux parents, il partirait le 1er ou le 2 ? »" },
  { step: "S'il hésite", say: "« On commence petit : une Journée filles gratuite. Si tes parents n'aiment pas ça, on arrête là. »" }
];

/** Les réponses aux « non » les plus probables, de la plus douce à la plus simple. */
export const ANSWERS: { no: string; say: string }[] = [
  { no: "« On va perdre nos filles. » (elles restent chez eux)", say: "Elles partent surtout quand elles sont la seule fille du groupe. Avec nous, elles gardent leur place chez vous et elles ont en plus un groupe de filles. C'est écrit : elle reste votre joueuse." },
  { no: "« On va perdre nos filles. » (elles viennent chez nous)", say: "Oui, une fille qui s'inscrit vient jouer chez nous. Mais seule dans son groupe, elle risque de partir de toute façon, et vous n'auriez rien. Là, sa famille vous remercie et vous recevez votre part pendant un an. On ne touche ni à vos garçons, ni à vos éducateurs." },
  { no: "« Vous allez prendre nos garçons. »", say: "Non, c'est écrit dans l'entente : on ne sollicite ni vos garçons, ni vos éducateurs. Et les garçons pour qui on n'a pas de groupe, on leur donne votre nom." },
  { no: "« On n'a pas le temps. »", say: "C'est un seul message à envoyer, il est déjà écrit. On s'occupe de l'essai, de l'inscription et des questions des parents." },
  { no: "« Je veux être sûr d'être payé. »", say: "Vous avez votre page : le nombre de filles et votre part, à jour. C'est versé 30 jours après chaque paiement." },
  { no: "« On est un club, on ne peut pas prendre d'argent. »", say: "Alors prenez-le en crédit : nos plages de match et de terrain libres, et à un meilleur taux." },
  { no: "« Je dois y penser. »", say: "Parfait. On essaie avec une seule fille : elle vient à un essai gratuit, vous me dites ce que ses parents en pensent, et on décide après." }
];

/** Si c'est non : on ne baisse pas l'offre, on en propose une plus petite. Dans l'ordre. */
export const DOWNSELLS = [
  "Le crédit au lieu de l'argent, sur nos plages de match et de terrain libres.",
  "La Journée filles : leurs filles et les nôtres, une heure, gratuite, sans entente.",
  "Un match amical. On les rappelle en mai pour l'hiver."
];

/** Le suivi d'une académie partenaire, aux 2 semaines (JP, 24 déc. 2026) : 14 jours après la dernière question ou son oui. */
export const ASK_DAYS = 14;
export const nextAskOn = (p: Partner): string | null => (p.status === "accepte" ? addDays(p.askedOn ?? p.answeredOn ?? "2026-12-24", ASK_DAYS) : null);
/** Des filles annoncées ne sont pas venues : on demande pourquoi, on ne reste pas à l'aveugle. */
export function askText(contact: string | null, page: string, expected: number, came: number): string {
  const missing = Math.max(0, expected - came);
  const hi = `Bonjour${contact?.trim() ? ` ${contact.trim().split(/\s+/)[0]}` : ""} ! C'est Jean-Paul, de New Valkyria.`;
  const why = missing
    ? `Vous m'aviez parlé de ${expected} fille${expected > 1 ? "s" : ""}, et ${came ? `${came} ${came > 1 ? "sont venues" : "est venue"} à l'essai` : "aucune n'est encore venue"}. Savez-vous ce qui retient ${missing > 1 ? `les ${missing} autres` : came ? "l'autre" : "sa famille"} : la distance, l'horaire, le prix, ou leurs parents n'ont pas encore vu le message ? Dites-le-moi franchement, je peux souvent arranger ça.`
    : "Avez-vous de nouvelles filles depuis la dernière fois, et de quel âge ?";
  return `${hi} ${why} Vos messages et vos chiffres sont toujours ici : ${page}`;
}

/** Qui relancer : offre envoyée, pas de réponse depuis 4 jours. */
export function needsFollowUp(p: Partner, today: string): boolean {
  return p.status === "propose" && Boolean(p.proposedOn) && addDays(p.proposedOn!, FOLLOW_UP_DAYS) <= today;
}
