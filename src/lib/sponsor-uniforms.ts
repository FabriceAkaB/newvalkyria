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

/** Les concepts de boîte (JP, 22 déc. 2026) : le 2 est retenu pour l'été 2027. Images privées, on y voit de vraies joueuses. */
const BOX_CONCEPTS = [
  {
    title: "Concept de boîte 1 : l'écusson, gardé pour la box de Noël",
    text: "50 × 60,6 cm, 16,5 cm de profond. Couvercle à la forme de l'écusson à accrocher au mur, voile, plateau du haut qui se soulève, base aux séparateurs amovibles.",
    paths: ["2027/boite-ecusson.webp", "2027/boite-vue-eclatee.webp"]
  },
  {
    title: "Concept de boîte 2 : le coffret rectangulaire, la boîte de cette saison",
    text: "41 × 31 cm, 15 cm de haut. Couvercle qui s'ouvre comme un livre, écusson en relief noir sur noir, voile, étage du haut fixe, tiroir en bas qui sort au complet.",
    paths: ["2027/boite-concept-2.webp"]
  }
];
export interface BoxConceptView { title: string; text: string; images: string[] }
export async function getBoxConcepts(): Promise<BoxConceptView[]> {
  const { data, error } = await getSupabaseAdminClient().storage.from(UNIFORMS_BUCKET).createSignedUrls(BOX_CONCEPTS.flatMap((c) => c.paths), LINK_SECONDS);
  if (error) return [];
  const url = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  return BOX_CONCEPTS.map((c) => ({ title: c.title, text: c.text, images: c.paths.map((p) => url.get(p)).filter((u): u is string => Boolean(u)) }));
}

/** Le visuel de la box de Noël (JP, 22 déc. 2026), montré avec l'offre « rabais ou box ». */
export async function getChristmasBoxUrl(): Promise<string | null> {
  const { data, error } = await getSupabaseAdminClient().storage.from(UNIFORMS_BUCKET).createSignedUrl("2027/box-noel.webp", LINK_SECONDS);
  return error ? null : (data?.signedUrl ?? null);
}
