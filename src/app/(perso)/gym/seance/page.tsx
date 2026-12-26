import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";

import { GymLoader } from "@/components/gym-loader";
import { canSeeGym, getGymDays, getGymSettings } from "@/lib/gym-repo";

export const metadata: Metadata = { title: "Ma gym", robots: "noindex, nofollow", manifest: null, appleWebApp: { capable: true, title: "Ma gym", statusBarStyle: "black" } };
export const viewport: Viewport = { themeColor: "#0e0c12", width: "device-width", initialScale: 1, viewportFit: "cover" };
export const dynamic = "force-dynamic";

/** La gym de JP (JP, 26 déc. 2026) : son code court à la connexion de l'admin mène ici, droit sur la séance du jour. */
export default async function GymPage() {
  if (!(await canSeeGym())) redirect("/admin");
  const [days, settings] = await Promise.all([getGymDays(), getGymSettings()]);
  return <GymLoader days={days} settings={settings} offline />;
}
