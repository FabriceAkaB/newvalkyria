import { SocialConnectionsView } from "@/components/social-connections-view";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Ma marque — Branchements", robots: "noindex" };
export const dynamic = "force-dynamic";

export default async function MarqueBranchementsPage({ searchParams }: { searchParams: Promise<{ ok?: string; erreur?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  return <SocialConnectionsView scope="perso" sp={await searchParams} />;
}
