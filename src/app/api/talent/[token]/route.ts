import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { jsonError } from "@/lib/http";
import { clientIp, isLimited, recordAttempt } from "@/lib/login-guard";
import { StructureInputError } from "@/lib/structure-repo";
import { submitForm } from "@/lib/talents-repo";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(3, "Écris ton prénom et ton nom.").max(120),
  email: z.string().trim().email("Ton courriel n'est pas complet.").max(160),
  phone: z.string().trim().min(7, "Écris ton numéro de téléphone.").max(40),
  profile: z.record(z.string(), z.unknown()),
  photo: z.string().max(4_200_000, "Ta photo est trop lourde.").nullable(),
  consent: z.literal(true, { message: "Coche la case pour nous permettre de garder ta fiche." }),
  /** Champ caché : une personne ne le voit pas, un robot le remplit. */
  site: z.string().max(200).optional()
});

/** Fiche remplie par une personne de l'équipe ou quelqu'un qui veut travailler avec nous. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const b = schema.parse(await request.json());
    if (b.site) return NextResponse.json({ ok: true });
    const key = `talent:ip:${clientIp(request)}`;
    if (await isLimited(key, 8)) return jsonError("Trop d'envois : réessaie dans 15 minutes.", 429);
    await recordAttempt([key], false);
    if (!(await submitForm(token, b))) return jsonError("Ce lien n'est plus bon. Écris-nous à info@newvalkyria.com.", 404);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError(/^(invalid|too|expected|required)/i.test(err.issues[0]?.message ?? "invalid") ? "Vérifie tes réponses." : err.issues[0].message, 422);
    if (err instanceof StructureInputError) return jsonError(err.message, 422);
    console.error("Formulaire talent", err);
    return jsonError("Ta fiche n'est pas partie : réessaie dans un moment.", 500);
  }
}
