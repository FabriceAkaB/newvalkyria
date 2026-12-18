import type { Metadata } from "next";

import { ChristmasBagOffer } from "@/components/christmas-bag-offer";
import { CHRISTMAS_BAG_HOLD_MINUTES, CHRISTMAS_BAG_LABEL, CHRISTMAS_BAG_MAX_QUANTITY, christmasBagStatus } from "@/lib/christmas-bag-offer";
import { countOfferItemsReserved, getSignupBonusProduct } from "@/lib/shop-repo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Le sac à dos New Valkyria à prix de Noël",
  description: "Offre réservée aux familles New Valkyria : le sac à dos officiel à prix de Noël, dernière chance, livré chez vous.",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  alternates: { canonical: "/prive/sac-noel" },
  openGraph: {
    title: "Le sac à dos New Valkyria à prix de Noël",
    description: "Seulement 20 sacs au prix de Noël, dernière chance, livré chez vous.",
    url: "/prive/sac-noel",
    type: "website",
    locale: "fr_CA",
    siteName: "New Valkyria",
    images: [{ url: "/offres/sac-noel.jpg", width: 1080, height: 1080, alt: "Sac à dos New Valkyria sous le sapin" }]
  }
};

/** Lien privé de l'offre de Noël du sac (JP, 11 déc. 2026) : pas de menu, pas dans la boutique, envoyé par courriel. */
export default async function SacNoelPage({ searchParams }: { searchParams: Promise<{ cancelled?: string }> }) {
  const { cancelled } = await searchParams;
  const bag = await getSignupBonusProduct();
  const reserved = bag ? await countOfferItemsReserved(CHRISTMAS_BAG_LABEL, CHRISTMAS_BAG_HOLD_MINUTES + 5) : 0;
  const status = bag ? christmasBagStatus(reserved, bag.price_cents) : null;
  return (
    <ChristmasBagOffer
      productId={bag?.id ?? null}
      inStock={bag ? bag.inventory_count : 0}
      status={status}
      maxQuantity={CHRISTMAS_BAG_MAX_QUANTITY}
      cancelled={cancelled === "1"}
    />
  );
}
