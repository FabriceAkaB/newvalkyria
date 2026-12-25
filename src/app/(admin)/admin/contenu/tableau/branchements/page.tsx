import { SocialConnectionsView } from "@/components/social-connections-view";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Création de contenu — Branchements", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Branchements des comptes de l'académie (admin seulement). Même écran que ceux de Ma marque. */
export default async function BranchementsPage({ searchParams }: { searchParams: Promise<{ ok?: string; erreur?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  return <SocialConnectionsView scope="academie" sp={await searchParams} />;
}
