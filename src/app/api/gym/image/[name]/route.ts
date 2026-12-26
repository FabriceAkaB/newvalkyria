import { canSeeGym, getGymImage } from "@/lib/gym-repo";

export const dynamic = "force-dynamic";

/** Une image de la gym, seulement pour JP. Gardée sur son appareil : elle s'affiche même quand le réseau de la salle est faible. */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  if (!(await canSeeGym())) return new Response(null, { status: 401 });
  const file = await getGymImage((await params).name);
  if (!file) return new Response(null, { status: 404 });
  return new Response(file, { headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=2592000" } });
}
