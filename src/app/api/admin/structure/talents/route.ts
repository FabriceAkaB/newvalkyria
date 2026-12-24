import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";
import { STAGES } from "@/lib/structure-core";
import { eraseCandidate, setCandidateStage, StructureInputError } from "@/lib/structure-repo";
import { eraseTalentPhoto, followTalent, saveTalent, setTalentPhoto, talentLink } from "@/lib/talents-repo";

export const dynamic = "force-dynamic";

const uuid = z.string().uuid();
const who = { kind: z.enum(["membre", "talent"]), id: uuid.nullable(), coachId: uuid.nullable() };
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save"),
    ...who,
    name: z.string().trim().min(2, "Écris son nom.").max(120),
    role: z.string().max(160),
    email: z.union([z.string().trim().email("Courriel invalide."), z.literal("")]).nullable(),
    phone: z.string().max(40).nullable(),
    notes: z.string().max(2000).nullable(),
    profile: z.record(z.string(), z.unknown())
  }),
  z.object({ action: z.literal("stage"), id: uuid, stage: z.enum(STAGES) }),
  z.object({ action: z.literal("follow"), id: uuid, text: z.string().max(1500).nullable(), nextOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), nextStep: z.string().max(200).nullable() }),
  z.object({ action: z.literal("link"), ...who }),
  z.object({ action: z.literal("photo"), ...who, image: z.string().max(4_200_000, "Photo trop lourde.") }),
  z.object({ action: z.literal("erase"), id: uuid })
]);

/** Talents : l'équipe et les personnes à recruter (JP et la gérante). */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    const by = role === "gerante" ? "Christine" : "JP";
    const audit = (action: string, id: string, label: string) => logAudit({ actorRole: role, actorLabel: by, action, entityType: "talent", entityId: id, entityLabel: label });
    switch (b.action) {
      case "save": {
        const id = await saveTalent(b);
        await audit(b.id ? "update" : "create", id, b.name);
        return NextResponse.json({ ok: true, id });
      }
      case "stage": {
        const c = await setCandidateStage(b.id, b.stage);
        await audit(`stage:${b.stage}`, b.id, c.name);
        break;
      }
      case "follow":
        await followTalent(b.id, { ...b, by });
        break;
      case "link":
        return NextResponse.json({ ok: true, token: await talentLink(b.kind, b.id, b.coachId) });
      case "photo":
        await setTalentPhoto(b.kind, b.id, b.coachId, b.image);
        break;
      case "erase": {
        await eraseTalentPhoto(b.id);
        const c = await eraseCandidate(b.id);
        await audit("erase", b.id, c.name);
        break;
      }
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError(/^(invalid|too|expected|required)/i.test(err.issues[0]?.message ?? "invalid") ? "Données invalides." : err.issues[0].message, 400);
    if (err instanceof StructureInputError) return jsonError(err.message, 400);
    console.error("Talents POST failed", err);
    return jsonError("Pas enregistré : réessaie dans un moment.", 500);
  }
}
