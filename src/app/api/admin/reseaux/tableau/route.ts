import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";
import { addFollowers, addPost, deletePost } from "@/lib/marketing-posts";
import { saveBrand } from "@/lib/personal-brand-repo";
import { approveProfile, saveProfileText } from "@/lib/social-profiles-repo";
import { applyWinner, linkGroup, linkPost, saveReferenceUsernames, setManualStats, syncConnectionTasks, syncPersoTask, syncSocial } from "@/lib/social-board-repo";
import { disconnect, saveAppKeys } from "@/lib/social-connect";
import { isScope, type SocialScope } from "@/lib/social-scope";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const connection = z.enum(["meta", "youtube", "tiktok"]);
const network = z.enum(["instagram", "facebook", "youtube", "tiktok"]);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const count = z.number().int().min(0).max(2_000_000_000).nullable();
const stats = z.object({ views: count, likes: count, comments: count, shares: count, saves: count });
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("refresh") }),
  z.object({ action: z.literal("link"), postId: z.number().int().positive(), planRowId: z.string().uuid().nullable() }),
  z.object({ action: z.literal("winner"), planRowId: z.string().uuid(), monday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  z.object({ action: z.literal("references"), usernames: z.string().max(1000) }),
  // Clés de l'application et débranchement : admin seulement (ce sont des secrets).
  z.object({ action: z.literal("keys"), id: connection, appId: z.string().trim().min(4).max(200), appSecret: z.string().trim().min(8).max(300) }),
  z.object({ action: z.literal("disconnect"), id: connection, forgetKeys: z.boolean() }),
  // Ma marque (JP seulement) : le cahier, et la saisie à la main tant qu'un réseau n'est pas branché.
  z.object({
    action: z.literal("brand"),
    patch: z
      .object({
        handles: z.record(z.string().max(20), z.string().max(300)),
        goals: z.record(z.string().max(20), z.number().int().min(1).max(100_000_000)),
        goalDate: day.nullable(),
        perDay: z.number().int().min(1).max(4),
        startOn: day,
        bio: z.string().max(400),
        bios: z.string().max(3000),
        sections: z.record(z.string().max(30), z.string().max(6000))
      })
      .partial()
  }),
  z.object({ action: z.literal("followers"), day, entries: z.array(z.object({ network, followers: z.number().int().min(0).max(2_000_000_000) })).min(1).max(4) }),
  z.object({
    action: z.literal("post-add"),
    networks: z.array(network).min(1).max(4),
    postedOn: day,
    title: z.string().trim().min(2).max(300),
    url: z.string().trim().url().max(1000).nullable(),
    planRowId: z.string().uuid().nullable(),
    stats: stats.nullable()
  }),
  z.object({ action: z.literal("post-stats"), postId: z.number().int().positive(), stats: stats.extend({ followers_gained: count }) }),
  z.object({ action: z.literal("post-delete"), postId: z.number().int().positive() }),
  // Nos pages : JP approuve le profil d'un réseau, exactement tel qu'il l'a vu (`key`), ou change un texte.
  z.object({ action: z.literal("profile-approve"), network, key: z.string().min(1).max(4000), approved: z.boolean() }),
  z.object({ action: z.literal("profile-text"), network: network.nullable(), text: z.string().trim().min(2).max(1000) })
]);
const JP_ACTIONS = ["brand", "followers", "post-add", "post-stats", "post-delete", "profile-approve", "profile-text"];

/** Tableau de bord du contenu : actualiser maintenant, relier une publication au calendrier, inscrire le crochet
 *  gagnant dans les reprises, comptes de référence (admin et gérante) ; clés des apps et débranchement (admin). */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  const by = role === "admin" ? "JP" : "Gérante";
  try {
    const raw = await request.json();
    const scope: SocialScope = isScope(raw?.scope) ? raw.scope : "academie";
    const body = schema.parse(raw);
    // Le compte personnel de JP : lui seul.
    if (scope === "perso" && role !== "admin") return jsonError("Réservé à JP", 403);
    if (JP_ACTIONS.includes(body.action) && scope !== "perso") return jsonError("Seulement pour Ma marque", 400);
    if ((body.action === "keys" || body.action === "disconnect") && role !== "admin") return jsonError("Réservé à JP", 403);
    const mine = scope === "perso" ? " · compte personnel de JP" : "";
    switch (body.action) {
      case "refresh":
        return NextResponse.json({ ok: true, report: await syncSocial(scope) });
      case "link":
        await linkPost(body.postId, body.planRowId, scope);
        break;
      case "winner": {
        if (scope === "perso") return jsonError("Seulement pour le calendrier de l'académie", 400);
        const filled = await applyWinner(body.planRowId, body.monday);
        return NextResponse.json({ ok: true, filled });
      }
      case "references":
        return NextResponse.json({ ok: true, usernames: await saveReferenceUsernames(body.usernames, scope) });
      case "keys":
        await saveAppKeys(body.id, body.appId, body.appSecret, scope);
        await logAudit({ actorRole: role, actorLabel: by, action: "reseau_cles", entityType: "app_settings", entityId: `reseau_${body.id}`, entityLabel: `Clés de l'app ${body.id} entrées (chiffrées)${mine}` }).catch(() => null);
        break;
      case "disconnect":
        await disconnect(body.id, body.forgetKeys, scope);
        await logAudit({ actorRole: role, actorLabel: by, action: "reseau_debranche", entityType: "app_settings", entityId: `reseau_${body.id}`, entityLabel: `Réseau ${body.id} débranché${mine}` }).catch(() => null);
        await (scope === "perso" ? syncPersoTask() : syncConnectionTasks()).catch(() => undefined);
        break;
      case "brand":
        return NextResponse.json({ ok: true, brand: await saveBrand(body.patch) });
      case "profile-approve":
        await approveProfile(body.network, body.key, body.approved);
        break;
      case "profile-text":
        await saveProfileText(body.network, body.text);
        break;
      case "followers":
        await addFollowers(body.entries, body.day, "perso");
        break;
      case "post-add": {
        const { groupId } = await addPost({ networks: body.networks, format: "reel", paid: false, postedOn: body.postedOn, url: body.url, title: body.title, ...(body.stats ?? {}) }, "perso");
        if (body.planRowId) await linkGroup(groupId, body.planRowId, "perso");
        break;
      }
      case "post-stats":
        await setManualStats(body.postId, body.stats, "perso");
        break;
      case "post-delete":
        if (!(await deletePost(body.postId, "perso"))) return jsonError("Publication introuvable", 404);
        break;
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ZodError) return jsonError("Données invalides");
    return jsonError(e instanceof Error ? e.message : "Erreur", 500);
  }
}
