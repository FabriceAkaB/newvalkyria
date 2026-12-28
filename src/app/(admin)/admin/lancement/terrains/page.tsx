import "@/components/plan-maitre-ete-2027.css";

import Link from "next/link";

import { FieldDensityGrid } from "@/components/field-density-card";
import { BASELINE_PROGRAMS, computeProgram } from "@/lib/plan-maitre-ete-2027";
import { summerFields } from "@/lib/venue-dimensions";
import { FieldContracts } from "@/components/field-contracts";
import { requireAdmin } from "@/lib/admin-auth";
import { getSeasonYear } from "@/lib/season-year-repo";

export const metadata = { title: "Contrats de terrain — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Quels terrains aller chercher pour que la saison ouvre, l'été puis l'automne-hiver (JP, 26 déc. 2026). */
export default async function FieldContractsPage() {
  await requireAdmin({ roles: ["admin"] });
  const seasons = await getSeasonYear();
  return (
    <div className="admin-content">
      <div className="admin-section mda"><FieldContracts seasons={seasons} /><div className="pm" style={{ marginTop: 24 }}><section><h2>Dimensions et occupation des terrains</h2><FieldDensityGrid groups={summerFields(BASELINE_PROGRAMS.map((p) => computeProgram(p, "18x1.25", 0.85, 0.3, false)))} /><p className="pm-soft">Été 2027 à 85 %. <Link href="/admin/lancement/plan-maitre/ete#s11">Changer le remplissage</Link> · <Link href="/admin/lancement/plan-maitre/hiver#h6">Terrains d&apos;hiver</Link></p></section></div></div>
    </div>
  );
}
