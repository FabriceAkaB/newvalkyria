import { familyLink } from "@/lib/club-partners";
import { getPartnerByCode } from "@/lib/club-partners-repo";
import { env } from "@/lib/env";
import { partnerPhoto } from "@/lib/partner-image";
import { channelLink } from "@/lib/partner-kit";

export const dynamic = "force-dynamic";

/** La photo que l'académie publie ou envoie, avec son code à scanner. Seulement une académie qui a accepté. */
export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const p = await getPartnerByCode((await params).code);
  return p ? partnerPhoto(p, channelLink(familyLink(env.publicSiteUrl, p.code), "photo")) : new Response("Introuvable", { status: 404 });
}
