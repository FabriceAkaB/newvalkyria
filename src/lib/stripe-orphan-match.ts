/**
 * Paiement Stripe « orphelin » (JP, 9 déc. 2026) : un parent paie par un lien Stripe qui ne porte aucune métadonnée
 * (lien générique, lien créé à la main dans Stripe). Le site retrouve à qui il appartient : la famille qui a rempli
 * un formulaire (essai ou inscription pas encore payée), par son courriel ou son nom, et le montant qui correspond
 * à son offre personnelle ou au prix de son programme. Une seule réponse sûre, sinon rien (une tâche pour JP).
 * Règles pures, testées.
 */

export interface OrphanPayment {
  email: string | null;
  name: string | null;
  amountCents: number;
}

export interface OrphanRegistration {
  id: string;
  parentEmail: string | null;
  parentName: string | null;
  /** Prix du programme choisi, en cents (null si inconnu). */
  priceCents: number | null;
}

export interface OrphanOffer {
  token: string;
  amountCents: number;
  registrationIds: string[];
}

export type OrphanMatch =
  | { kind: "offer"; offerToken: string; registrationIds: string[]; by: "courriel" | "nom" }
  | { kind: "registration"; registrationId: string; by: "courriel" | "nom" }
  | { kind: "none"; reason: string };

/** Minuscules, sans accents, sans apostrophes ni tirets, espaces simples. */
export function normName(v: string | null | undefined): string {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’`-]/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normEmail(v: string | null | undefined): string {
  return String(v ?? "").trim().toLowerCase();
}

/** Même nom de parent : mêmes mots, dans n'importe quel ordre (« D'Angelo Roberto » = « Roberto D'Angelo »). */
export function sameName(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = normName(a).split(" ").filter(Boolean).sort().join(" ");
  const y = normName(b).split(" ").filter(Boolean).sort().join(" ");
  return x.length > 3 && x === y;
}

export function matchOrphanPayment(pay: OrphanPayment, registrations: OrphanRegistration[], offers: OrphanOffer[]): OrphanMatch {
  if (!pay.amountCents || pay.amountCents <= 0) return { kind: "none", reason: "montant nul" };
  const email = normEmail(pay.email);
  const byEmail = email ? registrations.filter((r) => normEmail(r.parentEmail) === email) : [];
  const byName = registrations.filter((r) => sameName(r.parentName, pay.name));
  const tries: [OrphanRegistration[], "courriel" | "nom"][] = [
    [byEmail, "courriel"],
    [byName, "nom"]
  ];
  for (const [pool, by] of tries) {
    if (!pool.length) continue;
    const ids = new Set(pool.map((r) => r.id));
    // 1. Son offre personnelle, au montant exact.
    const fit = offers.filter((o) => o.amountCents === pay.amountCents && o.registrationIds.length && o.registrationIds.every((id) => ids.has(id)));
    if (fit.length === 1) return { kind: "offer", offerToken: fit[0].token, registrationIds: fit[0].registrationIds, by };
    if (fit.length > 1) {
      // Deux offres identiques pour la même fille (ex. une ancienne et une nouvelle) : la même place, on prend la 1re.
      const same = fit.every((o) => o.registrationIds.join() === fit[0].registrationIds.join());
      if (same) return { kind: "offer", offerToken: fit[0].token, registrationIds: fit[0].registrationIds, by };
      return { kind: "none", reason: "plusieurs offres au même montant" };
    }
    // 2. Le prix de son programme.
    const priced = pool.filter((r) => r.priceCents === pay.amountCents);
    if (priced.length === 1) return { kind: "registration", registrationId: priced[0].id, by };
    if (priced.length > 1) return { kind: "none", reason: "plusieurs inscriptions au même prix pour cette famille" };
  }
  if (!byEmail.length && !byName.length) return { kind: "none", reason: "aucun formulaire à ce courriel ou à ce nom" };
  return { kind: "none", reason: "le montant ne correspond à aucune offre ni aucun programme de cette famille" };
}
