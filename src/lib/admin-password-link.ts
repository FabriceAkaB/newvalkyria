/** Lien pour choisir un nouveau mot de passe de l'admin (Christine, 20 déc. 2026) : règles pures, testées. */
export const ADMIN_LINK_HOURS = 24;
export const ADMIN_PASSWORD_MIN = 8;

export interface AdminLinkRow {
  hash: string;
  role: "gerante";
  expiresAt: string;
}

/** Un mot de passe simple à retenir, mais pas le premier qu'on essaierait (un seul champ à la connexion, sans courriel). */
const TOO_EASY = /^(?:(.)\1+|0?123456789?0?|motdepasse\d*|password\d*|christine\d{0,4}|(?:new)?valkyria\d{0,4}|soccer\d{0,4}|qwerty\w*|azerty\w*)$/i;

export function adminPasswordProblem(pw: string): string | null {
  const p = pw.trim();
  if (p.length < ADMIN_PASSWORD_MIN) return `Au moins ${ADMIN_PASSWORD_MIN} caractères.`;
  if (p.length > 72) return "72 caractères au maximum.";
  if (TOO_EASY.test(p.replace(/[\s._!-]/g, ""))) return "Trop facile à deviner : essaie deux ou trois mots collés, avec un chiffre.";
  return null;
}

export function parseLinkRow(value: unknown): AdminLinkRow | null {
  try {
    const v = typeof value === "string" ? JSON.parse(value) : value;
    return v && typeof v.hash === "string" && v.role === "gerante" && typeof v.expiresAt === "string" ? (v as AdminLinkRow) : null;
  } catch {
    return null;
  }
}

export const linkUsable = (row: AdminLinkRow | null, tokenHash: string, now = Date.now()) => Boolean(row && row.hash === tokenHash && Date.parse(row.expiresAt) > now);
