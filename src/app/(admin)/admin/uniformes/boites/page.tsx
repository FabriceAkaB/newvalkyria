import { AdminJerseyBoxes } from "@/components/admin-jersey-boxes";
import { requireAdmin } from "@/lib/admin-auth";
import { getActiveSeasonId, getSeasons } from "@/lib/season-admin-repo";
import { getBaseUniformList, getBoxCosts } from "@/lib/uniform-kits-repo";

export const metadata = { title: "Boîtes à livrer — Uniformes — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** La boîte New Valkyria livrée à la maison (JP, brainstorm du 20 déc. 2026) : fille par fille, des mesures à la vidéo de
 *  l'ouverture ; la tournée du jour au téléphone ; ce que coûte une boîte (JP seulement). */
export default async function JerseyBoxesPage({ searchParams }: { searchParams: Promise<{ saison?: string }> }) {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const [{ saison }, active, seasons] = await Promise.all([searchParams, getActiveSeasonId(), getSeasons()]);
  const usable = seasons.filter((s) => s.id !== "demo");
  const seasonId = usable.find((s) => s.id === saison)?.id ?? active ?? usable[0]?.id ?? "";
  const [rows, costs] = await Promise.all([getBaseUniformList(seasonId), role === "admin" ? getBoxCosts() : null]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  return <AdminJerseyBoxes key={seasonId} rows={rows} seasonId={seasonId} seasons={usable.map((s) => ({ id: s.id, label: s.label }))} costs={costs} today={today} />;
}
