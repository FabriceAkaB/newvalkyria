import "@/components/jp-hub.css";

import type { Metadata } from "next";

import { JpHub } from "@/components/jp-hub";
import { networkParam } from "@/lib/jp-hub";
import { FOLLOWER_NETWORKS, networkLabel } from "@/lib/marketing-posts-core";
import { academyLink, profileUrl } from "@/lib/personal-brand";
import { getBrand } from "@/lib/personal-brand-repo";

const TITLE = "JP Coach | Coach de soccer, Québec";
const DESCRIPTION = "Prends plus de plaisir et deviens meilleur dans ton sport. Dis-moi ce que tu cherches, je te montre par où commencer. Gratuit, 30 secondes.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: "noindex",
  openGraph: { title: TITLE, description: DESCRIPTION, type: "profile", images: [{ url: "/brand/jp-coach/salle-entrainement.jpg", width: 640, height: 480 }] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/brand/jp-coach/salle-entrainement.jpg"] }
};
export const dynamic = "force-dynamic";

/** La page de JP Coach, au bout du lien de chaque bio (JP, 25 déc. 2026). Sa marque à lui : ni logo ni menu de l'académie. */
export default async function JpPage({ searchParams }: { searchParams: Promise<{ de?: string }> }) {
  const network = networkParam((await searchParams).de);
  const handles = await getBrand().then((b) => b.handles).catch(() => ({}) as Partial<Record<string, string>>);
  const socials = FOLLOWER_NETWORKS.flatMap((n) => (handles[n] ? [{ id: n, label: networkLabel(n), url: profileUrl(n, handles[n]!) }] : []));
  return <JpHub network={network} socials={socials} academy={academyLink(network)} />;
}
