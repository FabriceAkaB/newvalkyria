import { NextResponse } from "next/server";

import { acquisitionColumns } from "@/lib/acquisition-core";
import { createMagnetLead } from "@/lib/content-machine-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** L'aimant à prospects (JP, 10 déc. 2026, $100M Leads) : la routine de ball mastery de 10 minutes à la maison contre
 *  le courriel du parent. Crée une fiche de prospect (ou une note) et envoie la routine (Christine en copie). */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return jsonError("Formulaire manquant", 400);
  // Champ piège : un robot le remplit, une personne ne le voit pas.
  if (typeof body.site === "string" && body.site.trim()) return NextResponse.json({ ok: true });
  const acq = acquisitionColumns(body.acquisition);
  try {
    const res = await createMagnetLead({
      parentName: body.parentName,
      parentEmail: body.parentEmail,
      girlFirstName: body.girlFirstName,
      birthYear: body.birthYear,
      source: acq?.acquisition_source ?? "reseaux",
      sourceDetail: acq?.acquisition_detail ?? null
    });
    if (!res.ok) return jsonError(res.error, 400);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Routine maison", err);
    return jsonError("Erreur, réessayez dans un instant.", 500);
  }
}
