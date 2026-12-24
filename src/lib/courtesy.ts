/** Courtoisie (JP, 20 déc. 2026) : dire merci à un gestionnaire de terrain à la fin du contrat, et souhaiter de belles
 *  Fêtes et une bonne année à tous ceux qui font vivre l'académie. Textes et règles purs, testés. */

export type WishKind = "fetes" | "annee";
export type WishGroup = "familles" | "coachs" | "bureau" | "terrains" | "commanditaires" | "clubs" | "arbitres";

export const WISH_KINDS: { id: WishKind; label: string }[] = [
  { id: "fetes", label: "Joyeuses fêtes" },
  { id: "annee", label: "Bonne année" }
];
export const WISH_GROUPS: { id: WishGroup; label: string; who: string }[] = [
  { id: "familles", label: "Familles", who: "les parents des filles inscrites" },
  { id: "coachs", label: "Coachs", who: "toute l'équipe technique" },
  { id: "bureau", label: "Équipe du bureau", who: "le staff qui n'est pas sur le terrain" },
  { id: "terrains", label: "Terrains et gymnases", who: "les responsables des lieux" },
  { id: "commanditaires", label: "Commanditaires", who: "ceux qui nous appuient" },
  { id: "clubs", label: "Clubs", who: "les clubs qu'on affronte" },
  { id: "arbitres", label: "Arbitres", who: "les arbitres actifs" }
];

/** Avant cette date, un contrat déjà terminé ne reçoit pas de merci automatique : ce serait bizarre, des mois plus tard. */
export const THANKS_FROM = "2026-12-21";
/** On demande le courriel du gestionnaire deux semaines avant la fin. */
export const CONTACT_LEAD_DAYS = 14;

export interface VenueContract {
  id: string;
  venue: string;
  space: string | null;
  endsOn: string | null;
  contactName: string | null;
  contactEmail: string | null;
  thanksSentAt: string | null;
}

const shift = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export type ThanksState = "envoye" | "a-envoyer" | "sans-contact" | "a-venir" | "sans-date" | "ancien";

/** Où en est le merci de ce contrat. Il part le lendemain de la fin, une seule fois, si on connaît le courriel. */
export function thanksState(v: VenueContract, today: string): ThanksState {
  if (v.thanksSentAt) return "envoye";
  if (!v.endsOn) return "sans-date";
  if (v.endsOn < THANKS_FROM) return "ancien";
  if (v.endsOn < today) return v.contactEmail ? "a-envoyer" : "sans-contact";
  return "a-venir";
}

/** Contrat bientôt fini sans courriel de contact : à demander maintenant. */
export const needsContact = (v: VenueContract, today: string) =>
  !v.contactEmail && !v.thanksSentAt && Boolean(v.endsOn) && v.endsOn! >= THANKS_FROM && shift(v.endsOn!, -CONTACT_LEAD_DAYS) <= today;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export function toEmail(body: string): { html: string; text: string } {
  const paras = body.trim().split(/\n{2,}/);
  return { html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1d1730;line-height:1.6;max-width:620px">${paras.map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}</div>`, text: paras.join("\n\n") };
}

/** La carte en haut de chaque vœu (scripts/brand/make-noel.ts). Elles portent 2027 : à refaire chaque année. */
export const WISH_CARDS: Record<WishKind, { src: string; alt: string }> = {
  fetes: { src: "/brand/reseaux/temps-des-fetes-2026.jpg", alt: "Joyeux temps des fêtes et bonne année 2027, de toute l'équipe New Valkyria" },
  annee: { src: "/brand/reseaux/bonne-annee-2027.jpg", alt: "Bonne année 2027 de toute l'équipe New Valkyria" }
};
export function wishEmail(kind: WishKind, body: string, siteUrl: string, year: number): { html: string; text: string } {
  const mail = toEmail(body);
  const card = WISH_CARDS[kind];
  if (!card.src.includes(String(year))) return mail;
  const img = `<img src="${siteUrl.replace(/\/$/, "")}${card.src}" alt="${card.alt}" width="540" style="display:block;width:100%;max-width:540px;height:auto;border-radius:12px;margin:0 0 20px">`;
  return { ...mail, html: img + mail.html };
}

const first = (name: string | null) => (name ?? "").trim().split(/\s+/)[0] ?? "";

export function thanksEmail(v: Pick<VenueContract, "venue" | "contactName">, photo: boolean): { subject: string; html: string; text: string } {
  const hello = first(v.contactName);
  return {
    subject: `Merci de la part de toutes les filles de New Valkyria`,
    ...toEmail(
      [
        `Bonjour${hello ? ` ${hello}` : ""},`,
        `Notre contrat avec vous (${v.venue}) vient de se terminer, et on tenait à vous dire merci.`,
        "Grâce à vous, nos filles ont eu un endroit où s'entraîner, progresser et se faire des amies, semaine après semaine. C'est grâce à des gens comme vous que l'académie grandit et que le soccer féminin avance dans la région.",
        ...(photo ? ["Vous trouverez en pièce jointe une photo du groupe : elles vous disent merci elles aussi !"] : []),
        "Merci pour votre accueil et votre confiance. Au plaisir de revenir chez vous !",
        "L'équipe New Valkyria"
      ].join("\n\n")
    )
  };
}

/** Le texte proposé pour chaque vœu, une variante par groupe (JP, 24 déc. 2026) ; « {prénom} » est remplacé pour chacun.
 *  Celui des Fêtes souhaite aussi la bonne année. */
export function wishText(kind: WishKind, group: WishGroup, year: number): { subject: string; body: string } {
  const fetes = kind === "fetes";
  const next = fetes ? year + 1 : year;
  const mail = (subject: string, hello: string, ...paras: string[]) => ({ subject, body: [`${hello} {prénom},`, ...paras, "L'équipe New Valkyria"].join("\n\n") });
  const partner = (thanks: string, see: string) =>
    fetes
      ? mail("Joyeux temps des fêtes de la part de New Valkyria", "Bonjour", thanks, `Toute l'équipe et toutes nos joueuses vous souhaitent un joyeux temps des fêtes, à vous et à vos proches, et une bonne année ${next}. ${see}`)
      : mail(`Bonne année ${next} de la part de New Valkyria`, "Bonjour", `Toute l'équipe New Valkyria vous souhaite une excellente année ${next} : la santé, de beaux projets et du succès.`, `${thanks} ${see}`);
  switch (group) {
    case "familles":
      return fetes
        ? mail("Joyeux temps des fêtes de toute l'équipe New Valkyria", "Bonjour", "Toute l'équipe New Valkyria vous souhaite un joyeux temps des fêtes, à vous et à toute votre famille !", "Merci de nous confier votre fille. La voir arriver avec le sourire, essayer, se tromper et recommencer, c'est notre plus beau cadeau.", `Joyeux Noël et bonne année ${next}. On a hâte de retrouver votre championne en janvier !`)
        : mail(`Bonne année ${next} à toute la famille !`, "Bonjour", `Toute l'équipe New Valkyria vous souhaite une très bonne année ${next} : la santé, du temps ensemble et beaucoup de buts !`, "Merci de nous confier votre fille. On a hâte de la voir progresser encore cette année.");
    case "coachs":
      return fetes
        ? mail("Joyeux temps des fêtes, coach !", "Salut", "Merci pour cet automne. Chaque pratique que tu prépares et chaque fille que tu encourages, ça se voit et ça compte. Si elles ont hâte de revenir la semaine suivante, c'est beaucoup grâce à toi.", `Repose-toi, profite de ta famille et recharge tes batteries. Joyeux Noël et bonne année ${next} ! On se retrouve sur le terrain en janvier.`)
        : mail(`Bonne année ${next}, coach !`, "Salut", `Bonne année ${next} ! On te souhaite la santé, du plaisir sur le terrain et de belles réussites avec tes groupes.`, "Merci de faire partie de l'équipe. On a hâte de continuer avec toi !");
    case "bureau":
      return fetes
        ? mail("Joyeux temps des fêtes, et merci pour tout", "Salut", "On voit surtout les filles sur le terrain, mais rien de tout ça n'arrive sans toi. Merci pour tout le travail que tu fais derrière, cet automne et chaque semaine.", `Prends le temps de te reposer et de profiter des tiens. Joyeux Noël et bonne année ${next} !`)
        : mail(`Bonne année ${next} !`, "Salut", `Bonne année ${next} ! On te souhaite la santé, du bonheur avec les tiens et de beaux projets.`, "Merci pour tout ce que tu fais pour l'académie. On a hâte de continuer avec toi !");
    case "terrains":
      return partner("Merci de nous accueillir. Grâce à vous, nos filles ont un endroit où s'entraîner, progresser et se faire des amies.", "Au plaisir de vous revoir bientôt !");
    case "commanditaires":
      return partner("Merci de croire en nos filles. Votre appui leur permet de jouer, de progresser et de rêver plus grand.", "On est fiers de vous avoir à nos côtés !");
    case "clubs":
      return partner("Merci de faire avancer le soccer dans la région avec nous. Un bon match, ça prend toujours deux équipes.", "Au plaisir de se retrouver sur le terrain !");
    case "arbitres":
      return partner("Merci d'être au rendez-vous. Sans arbitre, il n'y a pas de match, et nos filles apprennent aussi grâce à vous.", "Au plaisir de vous revoir au prochain match !");
  }
}

/** Remplace le prénom ; sans prénom connu, la salutation reste naturelle (« Bonjour, »). */
export const personalize = (text: string, name: string | null) => text.replace(/ ?\{pr[ée]nom\}/g, first(name) ? ` ${first(name)}` : "").replace(/^ /, "");

/** La prochaine date du vœu : le 24 décembre ou le 1er janvier, à 10 h. */
export function wishDate(kind: WishKind, today: string): { date: string; year: number } {
  const y = Number(today.slice(0, 4));
  const md = kind === "fetes" ? "12-24" : "01-01";
  const date = `${y}-${md}` >= today ? `${y}-${md}` : `${y + 1}-${md}`;
  return { date, year: Number(date.slice(0, 4)) };
}

/** L'heure proposée : 10 h le jour du vœu ; si elle est passée ce jour-là, dans dix minutes. `now` = heure de Montréal « AAAA-MM-JJTHH:MM ». */
export function proposedSendAt(date: string, now: string): string {
  if (now.slice(0, 10) !== date || now < `${date}T09:55`) return `${date}T10:00`;
  const soon = new Date(Date.parse(`${now}:00Z`) + 10 * 60_000).toISOString().slice(0, 16);
  return soon.slice(0, 10) === date ? soon : `${date}T23:59`;
}

export const wishCampaign = (kind: WishKind, group: WishGroup, year: number) => `${WISH_KINDS.find((k) => k.id === kind)!.label} ${year} : ${WISH_GROUPS.find((g) => g.id === group)!.label.toLowerCase()}`;

export interface Recipient {
  email: string;
  name: string | null;
  /** « Terrain · École X », « Commanditaire · Y » : JP voit pourquoi cette personne est dans la liste. */
  why: string;
}

/** Une personne, un seul courriel, même si elle est dans deux listes. */
export function uniqueRecipients(list: Recipient[]): Recipient[] {
  const seen = new Map<string, Recipient>();
  for (const r of list) {
    const email = r.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || seen.has(email)) continue;
    seen.set(email, { ...r, email });
  }
  return [...seen.values()];
}
