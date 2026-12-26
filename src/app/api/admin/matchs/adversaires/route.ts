import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { addReferrer, removeReferrer } from "@/lib/club-partners-repo";
import { jsonError } from "@/lib/http";
import { addClub, addClubNote, addManualTeam, removeClub, removeClubNote, removeManualTeam, setClubInfo, setClubKind, setClubPlace, setClubStatus, setOpponentArchived, updateClubContact, updateTeam } from "@/lib/match-opponents-repo";

export const dynamic = "force-dynamic";

const year = z.number().int().min(2000).max(2030);
const status = z.enum(["discussion", "a-joue", "ne-plus-inviter"]);
const girls = z.enum(["groupe", "quelques", "aucune"]);
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("add"),
    orgName: z.string().trim().min(1).max(120),
    teamLabel: z.string().trim().max(80).default(""),
    gender: z.enum(["filles", "garcons", "mixte"]).nullable().default(null),
    birthYear: year.nullable().default(null),
    birthYearTo: year.nullable().default(null),
    level: z.string().trim().max(40).default(""),
    players: z.number().int().min(1).max(60).nullable().default(null),
    count: z.number().int().min(1).max(20).default(1),
    contactName: z.string().trim().max(120).default(""),
    contactEmail: z.string().trim().max(160).default(""),
    contactPhone: z.string().trim().max(40).default(""),
    notes: z.string().trim().max(500).nullable().default(null),
    referrer: z.boolean().default(false)
  }),
  z.object({ action: z.literal("update"), id: z.string().uuid(), count: z.number().int().min(1).max(20).optional(), players: z.number().int().min(1).max(60).nullable().optional(), level: z.string().trim().max(40).optional(), notes: z.string().trim().max(500).nullable().optional() }),
  z.object({ action: z.literal("remove"), id: z.string().uuid() }),
  z.object({ action: z.literal("club_remove"), key: z.string().min(1).max(120) }),
  z.object({ action: z.literal("archive"), key: z.string().min(1).max(120), archived: z.boolean() }),
  // Carnet des clubs (Christine, 16 déc. 2026)
  z.object({
    action: z.literal("club_add"),
    orgName: z.string().trim().min(1).max(120),
    contactName: z.string().trim().max(120).default(""),
    contactEmail: z.string().trim().max(160).default(""),
    contactPhone: z.string().trim().max(40).default(""),
    website: z.string().trim().max(200).default(""),
    city: z.string().trim().max(80).default(""),
    status: status.nullable().default(null),
    kind: z.enum(["academie", "federation"]).nullable().default(null),
    note: z.string().trim().max(2000).default(""),
    noteId: z.string().uuid().optional(),
    /** Pourrait nous envoyer des filles : entre dans les partenaires à proposer. */
    referrer: z.boolean().default(false)
  }),
  z.object({ action: z.literal("club_referrer"), key: z.string().min(1).max(120), orgName: z.string().trim().min(1).max(120), on: z.boolean() }),
  z.object({ action: z.literal("club_contact"), key: z.string().min(1).max(120), contactName: z.string().trim().max(120), contactEmail: z.string().trim().max(160), contactPhone: z.string().trim().max(40), website: z.string().trim().max(200) }),
  z.object({ action: z.literal("club_status"), key: z.string().min(1).max(120), status: status.nullable() }),
  // Carte des clubs (JP, 18 déc. 2026) : une ville, ou l'endroit touché sur la carte.
  z.object({ action: z.literal("club_place"), key: z.string().min(1).max(120), city: z.string().trim().max(80).default(""), lat: z.number().min(40).max(63).nullable().default(null), lng: z.number().min(-85).max(-56).nullable().default(null) }),
  z.object({ action: z.literal("club_info"), key: z.string().min(1).max(120), girls: girls.nullable(), info: z.string().trim().max(500) }),
  z.object({ action: z.literal("club_note"), key: z.string().min(1).max(120), on: z.string().max(10).optional(), withWho: z.string().trim().max(200).optional(), text: z.string().trim().min(1).max(2000), noteId: z.string().uuid().optional() }),
  z.object({ action: z.literal("club_note_remove"), key: z.string().min(1).max(120), id: z.string().min(1).max(60) })
]);

/** Adversaires (Matchs & arbitres) : ajouter un club ou une équipe à la main, sa catégorie et combien d'équipes,
 *  archiver un club. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  const actor = role === "admin" ? "JP" : "Christine";
  try {
    const b = schema.parse(await request.json());
    if (b.action === "club_add") {
      const r = await addClub({ ...b, actor });
      if (b.city) await setClubPlace(r.key, { city: b.city, lat: null, lng: null }, actor);
      if (b.kind) await setClubKind(r.key, b.kind, actor);
      if (b.referrer) await addReferrer(r.name, actor);
      return NextResponse.json({ ok: true, ...r });
    }
    if (b.action === "club_referrer") await (b.on ? addReferrer(b.orgName, actor) : removeReferrer(b.key));
    else if (b.action === "club_remove") await removeClub(b.key, { role, label: actor });
    else if (b.action === "club_contact") await updateClubContact(b.key, b, actor);
    else if (b.action === "club_place") await setClubPlace(b.key, b, actor);
    else if (b.action === "club_info") await setClubInfo(b.key, b, actor);
    else if (b.action === "club_status") await setClubStatus(b.key, b.status, actor);
    else if (b.action === "club_note") await addClubNote(b.key, b, actor);
    else if (b.action === "club_note_remove") await removeClubNote(b.key, b.id);
    else if (b.action === "add") {
      if (b.contactEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.contactEmail)) return jsonError("Courriel invalide.", 422);
      await addManualTeam({ ...b, birthYearTo: b.birthYearTo });
      if (b.referrer) await addReferrer(b.orgName, actor);
    } else if (b.action === "update") await updateTeam(b.id, b);
    else if (b.action === "remove") await removeManualTeam(b.id);
    else await setOpponentArchived(b.key, b.archived);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ZodError) return jsonError("Données invalides", 400);
    return jsonError(err instanceof Error ? err.message : "Erreur", 422);
  }
}
