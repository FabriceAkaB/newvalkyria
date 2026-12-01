/** Règles pures des mots de passe de l'espace famille (JP, 1er déc. 2026), testées. */
export const PARENT_PASSWORD_MIN = 8;
export const RESET_HOURS = 2;
export const RESETS_PER_HOUR = 3;

export function parentPasswordProblem(pw: string): string | null {
  if (pw.length < PARENT_PASSWORD_MIN) return `Au moins ${PARENT_PASSWORD_MIN} caractères.`;
  if (pw.length > 72) return "72 caractères au maximum.";
  if (!/[0-9]/.test(pw) || !/\p{L}/u.test(pw)) return "Au moins une lettre et un chiffre.";
  return null;
}

/** Le lien est-il encore bon ? Une seule fois, pas expiré, et le courriel du compte n'a pas changé depuis. */
export function resetUsable(row: { expires_at: string; used_at: string | null; email: string } | null, accountEmail: string | null, now = Date.now()): boolean {
  return Boolean(row && !row.used_at && Date.parse(row.expires_at) > now && accountEmail && row.email === accountEmail.trim().toLowerCase());
}

/** Un motif ilike qui ne cherche que cette adresse (« _ » et « % » ne sont plus des jokers). */
export const exactEmail = (email: string) => email.trim().toLowerCase().replace(/([\\%_])/g, "\\$1");
