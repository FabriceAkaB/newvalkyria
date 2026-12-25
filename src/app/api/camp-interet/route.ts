import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { jsonError } from "@/lib/http";
import { clientIp, isLimited, recordAttempt } from "@/lib/login-guard";
import { listProspects, saveProspect, addProspectNote } from "@/lib/trial-prospects-repo";

export const dynamic = "force-dynamic";
const schema = z.object({
  parentName: z.string().trim().min(2, "Écrivez votre nom.").max(120),
  email: z.string().trim().toLowerCase().email("Votre courriel n'est pas complet.").max(160),
  birthYear: z.coerce.number().int().min(2008, "Choisissez l'année de naissance.").max(2024),
  city: z.string().trim().min(2, "Écrivez votre ville.").max(60),
  site: z.string().max(200).optional()
});

/** La liste du camp d'été 2027 : la famille entre dans les prospects, relancée quand les dates sont prêtes. */
export async function POST(request: Request) {
  try {
    const b = schema.parse(await request.json());
    if (b.site) return NextResponse.json({ ok: true });
    const key = `camp:ip:${clientIp(request)}`;
    if (await isLimited(key, 8)) return jsonError("Trop d'envois : attendez 15 minutes.", 429);
    await recordAttempt([key], false);
    const note = `Liste du camp d'été 2027 : fille née en ${b.birthYear}, de ${b.city}. Lui écrire les dates et les prix en premier.`;
    const known = (await listProspects()).find((p) => p.parentEmail?.toLowerCase() === b.email);
    if (known) await addProspectNote({ id: known.id, text: note, actor: "Page du camp" });
    else await saveProspect({ patch: { via: "Liste du camp d'été 2027", parentName: b.parentName, parentEmail: b.email, birthYear: b.birthYear, owner: "JP", status: "a-contacter", nextStep: "Lui écrire les dates et les prix du camp", nextStepOn: "2027-02-01", source: null }, note, actor: "Page du camp" });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError(err.issues[0]?.message ?? "Vérifiez vos réponses.", 422);
    console.error("liste du camp", err);
    return jsonError("Ça n'a pas fonctionné de notre côté. Réessayez dans un instant.", 500);
  }
}
