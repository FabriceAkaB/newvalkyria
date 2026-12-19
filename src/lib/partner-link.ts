import { LINK_DAYS, parsePartnerCode } from "@/lib/club-partners";

/** Lien d'une académie partenaire, côté navigateur : le code (?club=CODE) est gardé 60 jours sur l'appareil, pour que
 *  l'académie soit reconnue même si la famille revient plus tard. Seulement le code du club, rien sur la famille. */
const KEY = "nv_club";

export function rememberPartner(code: string): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    // Stockage refusé : le lien direct fonctionne quand même.
  }
}

/** Le code du lien en cours, sinon celui gardé. Le lien d'une famille (?ref=) passe avant : une seule récompense. */
export function currentPartnerCode(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get("ref")) return null;
  const direct = parsePartnerCode(params.get("club"));
  if (direct) return direct;
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as { code?: string; at?: number } | null;
    if (!saved?.at || Date.now() - saved.at > LINK_DAYS * 86_400_000) return null;
    return parsePartnerCode(saved.code);
  } catch {
    return null;
  }
}
