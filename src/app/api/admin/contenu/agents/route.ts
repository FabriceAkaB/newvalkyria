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
import * as agents from "@/lib/content-agents-repo";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const id = z.string().uuid();
const agent = z.enum(["scenariste", "publicateur", "apprentissage", "communaute", "contacts", "monteur", "multi-reseaux", "vigie", "veille", "gardien", "rapport", "recycleur", "pubs"]);
const cents = z.number().int().min(0).max(10_000_000);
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
  z.object({ action: z.literal("montage-create"), registrationId: id, beforeId: id, afterId: id }),
  // Section 16 : les 7 agents de plus.
  z.object({ action: z.literal("monteur-raw-upload"), id, fileName: z.string().max(200) }),
  z.object({ action: z.literal("monteur-source"), path: z.string().max(200) }),
  z.object({ action: z.literal("monteur-kit"), id, rawPath: z.string().max(200).nullable().optional(), text: z.string().max(3000).nullable().optional(), duration: z.number().positive().max(600).nullable().optional() }),
  z.object({ action: z.literal("monteur-claim"), id }),
  z.object({ action: z.literal("network"), network: z.enum(["facebook", "youtube", "tiktok"]), on: z.boolean() }),
  z.object({ action: z.literal("tiktok-direct"), on: z.boolean() }),
  z.object({ action: z.literal("vigie-run") }),
  z.object({ action: z.literal("vigie-accounts"), accounts: z.array(z.object({ username: z.string().max(40), country: z.string().max(4) })).max(30) }),
  z.object({ action: z.literal("vigie-retain"), id, name: z.string().min(1).max(120), what: z.string().min(1).max(1500), hooks: z.array(z.string().max(200)).length(3) }),
  z.object({ action: z.literal("vigie-dismiss"), id }),
  z.object({ action: z.literal("rapport-run") }),
  z.object({ action: z.literal("recycle"), id, hook: z.string().min(1).max(200) }),
  z.object({ action: z.literal("ad-propose"), shootId: id.nullable(), title: z.string().min(1).max(200) }),
  z.object({ action: z.literal("ad-approve"), id, approvedCents: cents, dailyCents: z.number().int().min(0).max(10_000) }),
  z.object({ action: z.literal("ad-update"), id, spentCents: cents.optional(), trials: z.number().int().min(0).max(100_000).optional(), status: z.enum(["en_cours", "arrete"]).optional(), note: z.string().max(500).optional() })
]);

const ADMIN_ONLY = new Set(["settings", "pause", "approve", "unapprove", "publish-now", "cycle", "network", "tiktok-direct", "vigie-retain", "recycle", "ad-approve"]);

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
      case "monteur-raw-upload":
        return NextResponse.json({ ok: true, ...(await agents.rawUploadUrl(body.id, body.fileName)) });
      case "monteur-source":
        return NextResponse.json({ ok: true, url: await agents.rawSourceUrl(body.path) });
      case "monteur-kit":
        return NextResponse.json({ ok: true, kit: await agents.makeEditKit(body.id, { rawPath: body.rawPath, text: body.text, duration: body.duration }) });
      case "monteur-claim":
        return NextResponse.json({ ok: true, ...(await agents.claimForQueue(body.id)) });
      case "network": {
        await setMachineSetting({ network: { id: body.network, on: body.on } }, by);
        await logAudit({ actorRole: role, actorLabel: by, action: "machine_contenu_reseau", entityType: "app_settings", entityId: "machine_contenu", entityLabel: `Publier sur ${body.network} : ${body.on ? "oui" : "non"}` }).catch(() => null);
        break;
      }
      case "tiktok-direct":
        await setMachineSetting({ tiktokDirect: body.on }, by);
        break;
      case "vigie-run":
        return NextResponse.json({ ok: true, ...(await agents.runVigie(new Date(), { force: true })) });
      case "vigie-accounts":
        return NextResponse.json({ ok: true, accounts: await agents.saveWatchAccounts(body.accounts) });
      case "vigie-retain":
        return NextResponse.json({ ok: true, ...(await agents.retainConcept(body.id, { name: body.name, what: body.what, hooks: body.hooks }, by)) });
      case "vigie-dismiss":
        await agents.dismissConcept(body.id, by);
        break;
      case "rapport-run":
        return NextResponse.json({ ok: true, report: await agents.runMondayReport(new Date(), { force: true }) });
      case "recycle":
        return NextResponse.json({ ok: true, id: await agents.recycleVideo(body.id, body.hook, by) });
      case "ad-propose":
        await agents.proposeAd({ shootId: body.shootId, title: body.title });
        break;
      case "ad-approve": {
        const warnings = await agents.approveAd(body.id, { approvedCents: body.approvedCents, dailyCents: body.dailyCents }, by);
        await logAudit({ actorRole: role, actorLabel: by, action: "pub_approuvee", entityType: "content_ads", entityId: body.id, entityLabel: `Montant approuvé : ${(body.approvedCents / 100).toFixed(2)} $, ${(body.dailyCents / 100).toFixed(2)} $ par jour` }).catch(() => null);
        return NextResponse.json({ ok: true, warnings });
      }
      case "ad-update":
        await agents.updateAd(body.id, { spentCents: body.spentCents, trials: body.trials, status: body.status, note: body.note });
        break;
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Données invalides");
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}
