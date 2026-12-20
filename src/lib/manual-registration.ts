/** Inscription ajoutée à la main par l'admin (JP, 20 déc. 2026 : un parent paie comptant, sans formulaire en ligne).
 *  Règles pures : champs exigés, montant, façon de payer, note gardée dans les commentaires de la fiche. */

export const MANUAL_PAYMENT_METHODS = ["comptant", "virement", "cheque", "autre"] as const;
export type ManualPaymentMethod = (typeof MANUAL_PAYMENT_METHODS)[number];

export const MANUAL_METHOD_LABEL: Record<ManualPaymentMethod, string> = {
  comptant: "Payé comptant",
  virement: "Payé par virement",
  cheque: "Payé par chèque",
  autre: "Payé autrement"
};

export interface ManualRegistrationInput {
  playerFirstName?: unknown;
  playerLastName?: unknown;
  birthYear?: unknown;
  parentName?: unknown;
  parentEmail?: unknown;
  parentPhone?: unknown;
  city?: unknown;
  amountCents?: unknown;
  method?: unknown;
  note?: unknown;
}

export interface ManualRegistration {
  playerFirstName: string;
  playerLastName: string;
  birthYear: number | null;
  parentName: string;
  parentEmail: string;
  parentPhone: string;
  city: string | null;
  amountCents: number;
  method: ManualPaymentMethod;
  comments: string;
}

const text = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");

function money(cents: number): string {
  return `${(cents / 100).toFixed(2).replace(".", ",")} $`;
}

/** Vérifie la saisie ; `today` (AAAA-MM-JJ) et `actor` entrent dans la note pour savoir qui l'a ajoutée et quand. */
export function normalizeManualRegistration(
  input: ManualRegistrationInput,
  ctx: { eligibleYears: number[]; today: string; actor: string; remainingPlaces: number }
): { ok: true; value: ManualRegistration } | { ok: false; error: string } {
  const playerFirstName = text(input.playerFirstName);
  const playerLastName = text(input.playerLastName);
  const parentName = text(input.parentName);
  const parentEmail = text(input.parentEmail).toLowerCase();
  const parentPhone = text(input.parentPhone);
  const city = text(input.city) || null;
  const note = text(input.note);
  if (!playerFirstName || !playerLastName) return { ok: false, error: "Le prénom et le nom du joueur sont exigés." };
  if (!parentName) return { ok: false, error: "Le nom du parent est exigé." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail)) return { ok: false, error: "Le courriel du parent n'est pas valide." };

  let birthYear: number | null = null;
  if (input.birthYear !== undefined && input.birthYear !== null && input.birthYear !== "") {
    const y = Number(input.birthYear);
    if (!Number.isInteger(y) || y < 1990 || y > 2030) return { ok: false, error: "L'année de naissance n'est pas valide." };
    if (ctx.eligibleYears.length && !ctx.eligibleYears.includes(y)) return { ok: false, error: `Ce programme est pour les années ${ctx.eligibleYears.join(", ")}.` };
    birthYear = y;
  }

  const amountCents = Number(input.amountCents);
  if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > 500_000) return { ok: false, error: "Le montant reçu n'est pas valide." };
  const method = (MANUAL_PAYMENT_METHODS as readonly string[]).includes(String(input.method)) ? (input.method as ManualPaymentMethod) : null;
  if (!method) return { ok: false, error: "Choisissez comment le parent a payé." };
  if (ctx.remainingPlaces <= 0) return { ok: false, error: "Le groupe est complet : aucune place libre." };

  const comments = `${MANUAL_METHOD_LABEL[method]} (${money(amountCents)}), inscrit à la main par ${ctx.actor} le ${ctx.today}.${note ? ` ${note}` : ""}`;
  return { ok: true, value: { playerFirstName, playerLastName, birthYear, parentName, parentEmail, parentPhone, city, amountCents, method, comments } };
}
