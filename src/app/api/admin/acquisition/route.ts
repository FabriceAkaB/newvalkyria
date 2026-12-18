import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { getCurrentAdminRole } from "@/lib/admin-auth";
import { addBusinessToSponsors, setFamilySource } from "@/lib/acquisition";
import { addGoogleReviewTotal, addManualProspects, recordTrialStep } from "@/lib/acquisition-goals-repo";
import { ACQ_TABLES, ACQUISITION_SOURCE_IDS, sourceLabel } from "@/lib/acquisition-core";
import { logAudit } from "@/lib/audit-repo";
import { jsonError } from "@/lib/http";
import { stageLabel, TRIAL_STEPS } from "@/lib/trial-funnel";
import { PROSPECT_STATUSES, TRIAL_KINDS } from "@/lib/trial-prospects";
import { addProspectNote, deleteProspect, linkProspect, saveProspect } from "@/lib/trial-prospects-repo";

export const dynamic = "force-dynamic";

// Les quatre tables ont un identifiant uuid : un autre format est refusé (400) au lieu d'une erreur de la base.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ref = z.object({ table: z.enum(ACQ_TABLES), id: z.string().regex(UUID) });
const text = (max: number) => z.string().max(max).nullable().optional();
const prospectFields = z
  .object({
    firstName: text(60),
    lastName: text(80),
    birthYear: z.union([z.number().int(), z.string().max(4)]).nullable().optional(),
    origin: text(120),
    via: text(160),
    parentName: text(120),
    parentEmail: text(200),
    parentPhone: text(40),
    owner: text(120),
    status: z.enum(PROSPECT_STATUSES).optional(),
    nextStep: text(200),
    nextStepOn: z.string().regex(DAY).or(z.literal("")).nullable().optional(),
    trialOn: z.string().regex(DAY).or(z.literal("")).nullable().optional(),
    trialKind: z.enum(TRIAL_KINDS).or(z.literal("")).nullable().optional(),
    trialDetail: text(200),
    source: z.enum(ACQUISITION_SOURCE_IDS).nullable().optional()
  })
  .strict();
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set-source"),
    refs: z.array(ref).min(1).max(50),
    source: z.enum(ACQUISITION_SOURCE_IDS),
    detail: z.string().max(200).nullable().optional(),
    familyLabel: z.string().max(200).optional()
  }),
  z.object({
    action: z.literal("add-sponsor"),
    businessName: z.string().trim().min(1).max(160),
    parentName: z.string().max(160),
    parentEmail: z.string().max(200),
    parentPhone: z.string().max(40).nullable().optional(),
    players: z.array(z.string().max(120)).max(10)
  }),
  // Entonnoir des essais (P3.6.10) : une étape faite pour un essai (« registrations:<id> », « boys_trials:<id> »…).
  z.object({ action: z.literal("trial-step"), ref: z.string().max(80), step: z.enum(TRIAL_STEPS), notes: z.string().max(500).nullable().optional() }),
  // Objectifs d'acquisition (P3.8.20) : prospects reçus hors du site, total d'avis Google de la fiche.
  z.object({ action: z.literal("manual-prospects"), day: z.string().regex(DAY), source: z.enum(ACQUISITION_SOURCE_IDS).nullable(), count: z.number().int().min(1).max(500), note: z.string().max(160).nullable().optional() }),
  z.object({ action: z.literal("google-reviews"), day: z.string().regex(DAY), total: z.number().int().min(0).max(100000) }),
  // Filles à suivre (hors plateforme) : fiche à la main, note au fil, liaison au formulaire d'essai, effacement.
  z.object({ action: z.literal("prospect-save"), id: z.string().regex(UUID).nullable().optional(), note: z.string().max(600).nullable().optional(), fiche: prospectFields }),
  z.object({ action: z.literal("prospect-note"), id: z.string().regex(UUID), text: z.string().trim().min(1).max(600) }),
  z.object({ action: z.literal("prospect-link"), id: z.string().regex(UUID), ref: z.string().regex(/^(registrations|boys_trials|sport_etudes_registrations):[0-9a-f-]{36}$/i).nullable() }),
  z.object({ action: z.literal("prospect-delete"), id: z.string().regex(UUID) }),
  // Avatar client vivant (/admin/acquisition/avatar) : recalculé tout de suite plutôt qu'au matin.
  z.object({ action: z.literal("avatar-refresh") })
]);

/** « D'où viennent nos familles ? » (/admin/acquisition) : JP indique la source d'une famille déjà inscrite,
 *  ou ajoute l'entreprise d'une famille au suivi des commanditaires. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (!role) return jsonError("Non autorisé", 401);
  try {
    const b = schema.parse(await request.json());
    const actor = role === "admin" ? "JP" : "Gérante";
    if (b.action === "avatar-refresh") {
      const stored = await (await import("@/lib/avatar-repo")).refreshAvatar();
      return NextResponse.json({ ok: true, voices: stored.avatar.voices, girls: stored.avatar.girls });
    }
    if (b.action === "trial-step") {
      const row = await recordTrialStep({ ref: b.ref, step: b.step, notes: b.notes ?? null, actor });
      return NextResponse.json({ ok: true, stage: row.stage, stageLabel: stageLabel(row.stage), next: row.next });
    }
    if (b.action === "prospect-save" || b.action === "prospect-note" || b.action === "prospect-link" || b.action === "prospect-delete") {
      const who = role === "admin" ? "JP" : "Christine";
      if (b.action === "prospect-save") {
        const saved = await saveProspect({ id: b.id ?? null, patch: b.fiche, note: b.note ?? null, actor: who });
        return NextResponse.json({ ok: true, id: saved.id, status: saved.status });
      }
      if (b.action === "prospect-note") await addProspectNote({ id: b.id, text: b.text, actor: who });
      else if (b.action === "prospect-link") await linkProspect({ id: b.id, ref: b.ref, actor: who });
      else await deleteProspect(b.id);
      return NextResponse.json({ ok: true });
    }
    if (b.action === "manual-prospects") {
      await addManualProspects({ day: b.day, source: b.source, count: b.count, note: b.note ?? null });
      return NextResponse.json({ ok: true });
    }
    if (b.action === "google-reviews") {
      await addGoogleReviewTotal({ day: b.day, total: b.total });
      return NextResponse.json({ ok: true });
    }
    if (b.action === "set-source") {
      const updated = await setFamilySource({ refs: b.refs, source: b.source, detail: b.detail ?? null });
      await logAudit({
        actorRole: role,
        actorLabel: role === "admin" ? "JP" : "Gérante",
        action: "acquisition_source_set",
        entityType: "family",
        entityId: b.refs[0].id,
        entityLabel: b.familyLabel ?? null,
        after: { source: b.source, label: sourceLabel(b.source), detail: b.detail ?? null, refs: b.refs, updated }
      }).catch(() => {});
      return NextResponse.json({ ok: true, updated });
    }
    const id = await addBusinessToSponsors({ businessName: b.businessName, parentName: b.parentName, parentEmail: b.parentEmail, parentPhone: b.parentPhone ?? null, players: b.players });
    await logAudit({
      actorRole: role,
      actorLabel: role === "admin" ? "JP" : "Gérante",
      action: "acquisition_business_to_sponsor",
      entityType: "sponsor",
      entityId: id,
      entityLabel: b.businessName,
      after: { status: "prospect", parentName: b.parentName, parentEmail: b.parentEmail }
    }).catch(() => {});
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    if (err instanceof ZodError) return jsonError("Données invalides", 400);
    const message = err instanceof Error ? err.message : "Erreur";
    if (/déjà dans le suivi|requis/.test(message)) return jsonError(message, 409);
    if (/Essai introuvable|pas de courriel|Fiche introuvable/.test(message)) return jsonError(message, 404);
    if (/Il faut au moins|note est vide/.test(message)) return jsonError(message, 400);
    console.error("Acquisition POST failed", err);
    return jsonError("Impossible d'enregistrer pour l'instant.", 500);
  }
}
