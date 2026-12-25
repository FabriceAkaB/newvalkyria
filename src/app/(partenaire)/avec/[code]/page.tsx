import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PartnerLanding } from "@/components/partner-landing";
import { getPartnerByCode } from "@/lib/club-partners-repo";
import { env } from "@/lib/env";
import { getSiteQuotes } from "@/lib/family-reviews-repo";
import { getSatisfaction } from "@/lib/launch-glance-repo";
import { parseChannel } from "@/lib/partner-kit";
import { TRIAL_YEARS } from "@/lib/partner-trial";
import { getGirlCount, getInvite, getSlotsByYear } from "@/lib/partner-trial-repo";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const p = await getPartnerByCode((await params).code);
  const title = p ? `${p.name} × New Valkyria : essai gratuit pour les filles` : "Un groupe 100 % filles | New Valkyria";
  const description = "Un essai de soccer gratuit, juste entre filles, avec un uniforme complet en cadeau.";
  const images = p ? [{ url: `${env.publicSiteUrl}/api/avec/${p.code}/image`, width: 1200, height: 630 }] : undefined;
  return { title, description, robots: { index: false, follow: false }, openGraph: { title, description, images }, twitter: { card: "summary_large_image", title, description, images } };
}
export const dynamic = "force-dynamic";

/** La page qu'une académie partenaire donne à ses familles (JP, 18 puis 24 déc. 2026). Lien inconnu ou entente fermée :
 *  l'essai gratuit ordinaire, jamais une page d'erreur. */
export default async function PartnerFamilyPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ amie?: string | string[]; par?: string | string[] }> }) {
  const p = await getPartnerByCode((await params).code);
  if (!p) redirect("/inscription/essai");
  const quiet = <T,>(x: Promise<T>, or: T, what: string) => x.catch((e) => (console.error(what, e), or));
  const [slots, quotes, satisfaction, girls, invite] = await Promise.all([
    quiet(getSlotsByYear(TRIAL_YEARS, p.city), null, "dates d'essai"),
    quiet(getSiteQuotes(20), [], "avis"),
    quiet(getSatisfaction(), null, "satisfaction"),
    quiet(getGirlCount(), null, "nombre de filles"),
    quiet(searchParams.then((s) => getInvite(p.code, s.amie).then((i) => i && { code: String(s.amie), from: i.from, year: i.year, slot: i.slot })), null, "invitation")
  ]);
  const last = satisfaction?.seasons.at(-1);
  return (
    <PartnerLanding
      code={p.code}
      club={p.name}
      clubCity={p.city}
      logo={p.logo}
      slots={slots}
      quotes={quotes.filter((q) => q.quote.length <= 190).slice(0, 3)}
      score={last && last.responses >= 20 ? { average: last.average, families: last.responses } : null}
      girls={girls}
      transfer={p.partner.transfer}
      invite={invite}
      par={(await searchParams).par === "apercu" ? "apercu" : parseChannel((await searchParams).par)}
    />
  );
}
