import { normalizeBrand, type BrandState } from "@/lib/personal-brand";
import { PERSO_ID } from "@/lib/social-scope";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Ma marque : le cahier de JP Coach vit en base seulement (dépôt public). Règles : personal-brand.ts. */
const KEY = "ma_marque";
const db = () => getSupabaseAdminClient() as any;

export async function getBrand(): Promise<BrandState> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", PERSO_ID).eq("key", KEY).maybeSingle();
  // Une lecture ratée ne doit jamais passer pour un cahier vide : le prochain enregistrement l'effacerait.
  if (error) throw new Error("Lecture de ta marque impossible pour l'instant : réessaie.");
  return normalizeBrand(data?.value ? JSON.parse(data.value) : null);
}

/** Change seulement ce qui est envoyé ; le reste du cahier est relu et gardé. */
export async function saveBrand(patch: Partial<BrandState>): Promise<BrandState> {
  const cur = await getBrand();
  const next = normalizeBrand({ ...cur, ...patch, sections: { ...cur.sections, ...patch.sections } });
  const { error } = await db().from("app_settings").upsert({ club_id: PERSO_ID, key: KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  return next;
}
