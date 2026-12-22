import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Uniformes 2027 montrés dans Commandites 2027 (JP, 22 déc. 2026) : le noir (Phoenix) et le blanc (Valkyria Wing), bas blancs
 *  pour les deux, chacun avec les commanditaires et en version vierge (seulement notre écusson). Images fabriquées par les
 *  scripts de docs/marketing/chandail-2027/collection-6-vues/source. Compartiment privé : rien n'est annoncé aux commanditaires. */
export const UNIFORMS_BUCKET = "uniformes";
export type UniformVersion = "logos" | "vierge";
export type UniformView = "complet" | "angles";
export const UNIFORMS = [
  { key: "noir", label: "Uniforme noir", design: "Phoenix", files: { complet: "uniforme-noir", angles: "phoenix-6-vues" } },
  { key: "blanc", label: "Uniforme blanc", design: "Valkyria Wing", files: { complet: "uniforme-blanc", angles: "valkyria-wing-6-vues" } }
] as const;

export const uniformPath = (file: string, version: UniformVersion): string => `2027/${file}-${version}.jpg`;

export interface UniformImage {
  uniform: string;
  version: UniformVersion;
  view: UniformView;
  url: string;
  downloadUrl: string;
}

const LINK_SECONDS = 6 * 3600;

/** Toutes les images qui existent, avec un lien privé de 6 heures ; une image absente n'est simplement pas montrée. */
export async function getUniformImages(): Promise<UniformImage[]> {
  const wanted = UNIFORMS.flatMap((u) =>
    (["complet", "angles"] as const).flatMap((view) => (["logos", "vierge"] as const).map((version) => ({ uniform: u.key as string, view, version, path: uniformPath(u.files[view], version) })))
  );
  const bucket = getSupabaseAdminClient().storage.from(UNIFORMS_BUCKET);
  const { data, error } = await bucket.createSignedUrls(wanted.map((w) => w.path), LINK_SECONDS);
  if (error || !data) {
    console.error("Uniformes 2027 : images illisibles", error?.message);
    return [];
  }
  const url = new Map(data.map((d) => [d.path, d.error ? null : d.signedUrl]));
  return wanted.flatMap(({ path, ...w }) => {
    const u = url.get(path);
    return u ? [{ ...w, url: u, downloadUrl: `${u}&download=${encodeURIComponent(path.split("/")[1])}` }] : [];
  });
}

/** Le visuel de la boîte (JP, 22 déc. 2026 : coffret en forme de l'écusson, deux étages), montré dans Prochaine saison. */
export const BOX_IMAGE_PATH = "2027/boite-ecusson.webp";
/** La vue éclatée : couvercle, voile, plateau du haut, base (JP, 22 déc. 2026). */
export const BOX_PLAN_PATH = "2027/boite-vue-eclatee.webp";
export async function getBoxImageUrl(path: string = BOX_IMAGE_PATH): Promise<string | null> {
  const { data, error } = await getSupabaseAdminClient().storage.from(UNIFORMS_BUCKET).createSignedUrl(path, LINK_SECONDS);
  return error ? null : (data?.signedUrl ?? null);
}
