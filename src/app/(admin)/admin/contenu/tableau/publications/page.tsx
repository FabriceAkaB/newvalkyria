import { SocialPublicationsView, type PublicationsSearch } from "@/components/social-publications-view";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Création de contenu — Mes publications", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Les publications de l'académie. Même écran que celles de Ma marque. */
export default async function PublicationsPage({ searchParams }: { searchParams: Promise<PublicationsSearch> }) {
  await requireAdmin({ roles: ["admin", "gerante"] });
  return <SocialPublicationsView scope="academie" sp={await searchParams} />;
}
