import { getPartnerByToken } from "@/lib/club-partners-repo";
import { partnerImage } from "@/lib/partner-image";

export const dynamic = "force-dynamic";

/** L'image aux deux logos, pour la page de l'académie (visible avant même sa réponse). */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const p = await getPartnerByToken((await params).token);
  return p ? partnerImage(p, false) : new Response("Introuvable", { status: 404 });
}
