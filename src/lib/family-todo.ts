/** « À faire » de l'accueil de l'espace famille (JP, 1er déc. 2026) : seulement ce qui attend vraiment une réponse du
 *  parent, dans l'ordre. Règles pures, testées. */
export interface TodoInput {
  verified: boolean;
  girls: { firstName: string; sheet: boolean; consent: "oui" | "non" | "sans-reponse" }[];
  surveys: { title: string; token: string }[];
  /** Commandes en stock payées, dont le parent n'a pas encore choisi la séance de remise. */
  pickups: { items: string; token: string }[];
  /** Versements refusés : à payer par le parent. */
  failed: { label: string; amount: string; href: string | null }[];
}

export interface Todo {
  key: string;
  title: string;
  text: string;
  href: string;
  urgent: boolean;
}

const names = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} et ${l[l.length - 1]}` : l[0] ?? "");

export function familyTodos(i: TodoInput): Todo[] {
  const out: Todo[] = [];
  for (const f of i.failed) out.push({ key: `paiement-${f.label}`, title: `Versement à payer : ${f.amount}`, text: f.href ? `${f.label}. Votre carte n'a pas passé : payez-le ici en une minute.` : `${f.label}. Votre carte n'a pas passé : nous vous écrivons.`, href: f.href ?? "/compte/factures", urgent: true });
  for (const p of i.pickups) out.push({ key: `colis-${p.token}`, title: "Choisir où récupérer votre commande", text: p.items, href: `/remise/${p.token}`, urgent: true });
  for (const s of i.surveys) out.push({ key: `sondage-${s.token}`, title: s.title, text: "Votre réponse nous aide à décider. Deux minutes.", href: `/sondage/${s.token}`, urgent: false });
  if (!i.verified) return out;
  const photo = i.girls.filter((g) => g.consent === "sans-reponse").map((g) => g.firstName);
  if (photo.length) out.push({ key: "photos", title: `Photos de ${names(photo)} : votre réponse`, text: `Acceptez-vous que ${photo.length > 1 ? "leurs" : "ses"} photos de championne soient publiées ? Oui ou non, une touche.`, href: "/compte/reglages#photos", urgent: false });
  const sheet = i.girls.filter((g) => !g.sheet).map((g) => g.firstName);
  if (sheet.length) out.push({ key: "fiche", title: `Remplir la fiche de ${names(sheet)}`, text: "Ce qu'elle aime, ce qui la stresse, comment l'encourager. Ses éducatrices la lisent avant la pratique.", href: "/compte/fiche", urgent: false });
  return out;
}
