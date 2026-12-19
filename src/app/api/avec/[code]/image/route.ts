import { getPartnerByCode } from "@/lib/club-partners-repo";
import { partnerImage } from "@/lib/partner-image";

export const dynamic = "force-dynamic";

/** Aperçu du lien /avec/CODE dans les messageries. Seulement une académie qui a accepté. */
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const p = await getPartnerByCode((await params).code);
  return p ? partnerImage(p, true) : new Response("Introuvable", { status: 404 });
}
