/** Prix de lancement d'un programme privé (ex. garçons du mardi : 299 $ jusqu'au samedi 12 déc. 2026 midi, puis 349 $).
 *  Réglé dans presentation.earlyPrice ; `price_cents` reste le prix régulier. Calcul pur, utilisé par la page et par
 *  l'inscription (le serveur recalcule toujours le prix). */
export interface EarlyPrice {
  cents: number;
  /** Fin du prix de lancement (ISO, avec fuseau). */
  until: string;
}

export function earlyPriceOf(presentation: unknown): EarlyPrice | null {
  const e = (presentation as { earlyPrice?: { cents?: unknown; until?: unknown } } | null)?.earlyPrice;
  if (!e || typeof e.cents !== "number" || !Number.isInteger(e.cents) || e.cents < 0 || typeof e.until !== "string") return null;
  if (Number.isNaN(new Date(e.until).getTime())) return null;
  return { cents: e.cents, until: e.until };
}

/** Prix de lancement encore valide à `now`, sinon null. */
export function activeEarlyPrice(program: { price_cents: number; presentation: unknown }, now = Date.now()): EarlyPrice | null {
  const e = earlyPriceOf(program.presentation);
  if (!e || e.cents >= program.price_cents || new Date(e.until).getTime() <= now) return null;
  return e;
}

export function currentProgramPriceCents(program: { price_cents: number; presentation: unknown }, now = Date.now()): number {
  return activeEarlyPrice(program, now)?.cents ?? program.price_cents;
}

/** Première date montrée dans le calendrier de la page (les séances plus anciennes restent en base, ex. essais passés). */
export function datesFromOf(presentation: unknown): string | null {
  const v = (presentation as { datesFrom?: unknown } | null)?.datesFrom;
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

/** « samedi 12 décembre à midi » (heure de Montréal). */
export function formatDeadline(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Toronto" });
  const [h, m] = d
    .toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Toronto" })
    .split(/\D+/)
    .map(Number);
  const time = h === 12 && m === 0 ? "midi" : h === 0 && m === 0 ? "minuit" : `${h} h${m ? String(m).padStart(2, "0") : ""}`;
  return `${day} à ${time}`;
}
