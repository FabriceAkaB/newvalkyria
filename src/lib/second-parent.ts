import { CLUB_ID } from "@/lib/club";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Le deuxième parent d'une joueuse (JP, 24 déc. 2026) : l'inscription porte un seul courriel, celui de l'autre parent.
 *  `app_settings` « deuxieme_parent » = { « courriel » : [inscriptions] }, écrit seulement par l'équipe. Ce courriel, une
 *  fois confirmé par la personne, ouvre l'espace de sa fille (bulletin, matchs, horaire), jamais les paiements. */

const KEY = "deuxieme_parent";
const low = (s: unknown) => String(s ?? "").trim().toLowerCase();

export function parseSecondParents(raw: unknown): Record<string, string[]> {
  let v: unknown = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      v = null;
    }
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(
    Object.entries(v as Record<string, unknown>)
      .map(([email, ids]) => [low(email), Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x)) : []] as const)
      .filter(([email, ids]) => email.includes("@") && ids.length)
  );
}

export async function getSecondParents(): Promise<Record<string, string[]>> {
  const { data } = await (getSupabaseAdminClient() as any).from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  return parseSecondParents(data?.value);
}
