import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { createMontageScript, montageSources, setBeforeAfterCycle } from "@/lib/before-after-repo";
import {
  approveReel,
  deleteScript,
  ignoreInbox,
  prepareReel,
  publishReelNow,
  reelUploadUrl,
  runApprentissage,
  runScenariste,
  sendReply,
  setMachineSetting,
  syncInbox,
  unapproveReel,
  updateScript
} from "@/lib/content-machine-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const id = z.string().uuid();
const agent = z.enum(["scenariste", "publicateur", "apprentissage", "communaute", "contacts"]);
const schema = z.discriminatedUnion("action", [
  // Interrupteurs : JP seulement (publier et répondre au nom de l'académie).
  z.object({ action: z.literal("settings"), publish: z.boolean().optional(), community: z.boolean().optional() }),
  z.object({ action: z.literal("pause"), agent, paused: z.boolean() }),
  z.object({ action: z.literal("scenariste") }),
  z.object({ action: z.literal("apprentissage") }),
  z.object({ action: z.literal("script"), id, title: z.string().max(160).optional(), hook: z.string().max(200).optional(), message: z.string().max(2000).optional(), shots: z.string().max(2000).optional(), status: z.enum(["idee", "planifie", "tourne", "monte", "publie"]).optional() }),
  z.object({ action: z.literal("delete"), id }),
  z.object({ action: z.literal("upload"), id, fileName: z.string().max(200) }),
  z.object({
    action: z.literal("prepare"),
    id,
    videoPath: z.string().max(300).optional(),
    caption: z.string().max(2200).optional(),
    publishAt: z.string().datetime({ offset: true }).nullable().optional(),
    trialReel: z.boolean().optional(),
    trialStrategy: z.enum(["MANUAL", "SS_PERFORMANCE"]).optional()
  }),
  z.object({ action: z.literal("approve"), id, consent: z.boolean().optional() }),
  z.object({ action: z.literal("unapprove"), id }),
  z.object({ action: z.literal("publish-now"), id }),
  z.object({ action: z.literal("inbox") }),
  z.object({ action: z.literal("reply"), id, text: z.string().min(1).max(1000) }),
  z.object({ action: z.literal("ignore"), id }),
  // Studio avant-après : réglage du cycle, sources signées, création du reel.
  z.object({ action: z.literal("cycle"), start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), weeks: z.number().int().min(4).max(20).optional(), gestures: z.array(z.string().max(80)).max(3).optional(), captures: z.array(z.object({ id: z.string().max(40).optional(), label: z.string().max(80).optional(), from: z.string(), to: z.string(), week: z.number().int().min(0).max(40) })).max(8).optional() }),
  z.object({ action: z.literal("montage-sources"), registrationId: id, beforeId: id, afterId: id }),
  z.object({ action: z.literal("montage-create"), registrationId: id, beforeId: id, afterId: id })
]);

const ADMIN_ONLY = new Set(["settings", "pause", "approve", "unapprove", "publish-now", "cycle"]);

/** Agents du contenu (machine à contenu, JP 10 déc. 2026). Admin et gérante : scripts, préparation des reels,
 *  communauté (Christine valide aussi les réponses). JP seulement : interrupteurs, approuver et publier. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  const by = role === "admin" ? "JP" : "Christine";
  try {
    const body = schema.parse(await request.json());
    if (ADMIN_ONLY.has(body.action) && role !== "admin") return jsonError("Réservé à JP", 403);
    switch (body.action) {
      case "settings": {
        const s = await setMachineSetting({ publish: body.publish, community: body.community }, by);
        await logAudit({ actorRole: role, actorLabel: by, action: "machine_contenu_reglage", entityType: "app_settings", entityId: "machine_contenu", entityLabel: `Publier : ${s.publish ? "oui" : "non"} · Communauté : ${s.community ? "oui" : "non"}` }).catch(() => null);
        return NextResponse.json({ ok: true, settings: s });
      }
      case "pause":
        await setMachineSetting({ pause: { agent: body.agent, paused: body.paused } }, by);
        break;
      case "cycle":
        return NextResponse.json({ ok: true, cycle: await setBeforeAfterCycle({ start: body.start, weeks: body.weeks, gestures: body.gestures, captures: body.captures }) });
      case "montage-sources":
        return NextResponse.json({ ok: true, ...(await montageSources(body.registrationId, body.beforeId, body.afterId)) });
      case "montage-create":
        return NextResponse.json({ ok: true, ...(await createMontageScript({ registrationId: body.registrationId, beforeId: body.beforeId, afterId: body.afterId, by })) });
      case "scenariste":
        return NextResponse.json({ ok: true, ...(await runScenariste({ by: `Scénariste (lancé par ${by})` })) });
      case "apprentissage":
        return NextResponse.json({ ok: true, learnings: await runApprentissage() });
      case "script":
        await updateScript(body.id, { title: body.title, hook: body.hook, message: body.message, shots: body.shots, status: body.status });
        break;
      case "delete":
        await deleteScript(body.id);
        break;
      case "upload":
        return NextResponse.json({ ok: true, ...(await reelUploadUrl(body.id, body.fileName)) });
      case "prepare":
        await prepareReel(body.id, { videoPath: body.videoPath, caption: body.caption, publishAt: body.publishAt, trialReel: body.trialReel, trialStrategy: body.trialStrategy });
        break;
      case "approve": {
        const blockers = await approveReel(body.id, by, body.consent === true);
        await logAudit({ actorRole: role, actorLabel: by, action: "reel_approuve", entityType: "jp_video_shoots", entityId: body.id, entityLabel: "Reel d'essai approuvé pour publication" }).catch(() => null);
        return NextResponse.json({ ok: true, blockers });
      }
      case "unapprove":
        await unapproveReel(body.id);
        break;
      case "publish-now": {
        const r = await publishReelNow(body.id);
        await logAudit({ actorRole: role, actorLabel: by, action: "reel_publie", entityType: "jp_video_shoots", entityId: body.id, entityLabel: `Publier maintenant : ${r.published ? "publié" : "en attente"}` }).catch(() => null);
        return NextResponse.json({ ok: true, ...r });
      }
      case "inbox":
        return NextResponse.json({ ok: true, ...(await syncInbox()) });
      case "reply":
        await sendReply(body.id, body.text, by);
        break;
      case "ignore":
        await ignoreInbox(body.id, by);
        break;
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Données invalides");
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}
