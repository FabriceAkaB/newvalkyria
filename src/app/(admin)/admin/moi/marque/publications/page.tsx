import "@/components/personal-brand.css";

import { SocialPublicationsView, type PublicationsSearch } from "@/components/social-publications-view";
import { requireAdmin } from "@/lib/admin-auth";

export const metadata = { title: "Ma marque — Mes publications", robots: "noindex" };
export const dynamic = "force-dynamic";

export default async function MarquePublicationsPage({ searchParams }: { searchParams: Promise<PublicationsSearch> }) {
  await requireAdmin({ roles: ["admin"] });
  return <SocialPublicationsView scope="perso" sp={await searchParams} />;
}
