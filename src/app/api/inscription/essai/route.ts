import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { acquisitionMissing } from "@/lib/acquisition-core";
import { acquisitionField, saveAcquisition } from "@/lib/acquisition";
import { attachPartner } from "@/lib/club-partners-repo";
import { sendLeadNotificationEmail, sendSeasonTrialConfirmationEmail } from "@/lib/email";
import { jsonError } from "@/lib/http";
import { createRegistration, getTrialSlotById } from "@/lib/season-admin-repo";
import { finishQuizLead, saveTrialAnswers } from "@/lib/trial-quiz-repo";
import { isLeadToken, quizLine, readLeadDraft } from "@/lib/trial-quiz";
import { SEASON_DB_ID } from "@/lib/season-2027-db-map";
import { seasonTrialSchema } from "@/lib/validations";

// « Comment nous avez-vous connus ? » + entreprise : facultatif ici (anciens clients), obligatoire dans le formulaire.
// Adresse et réponses de « Trouver son groupe » (JP, 22 déc. 2026). `site` : champ piège, invisible pour une famille.
const trialSchema = seasonTrialSchema.extend({ ...acquisitionField, postalAddress: z.string().max(200).optional(), postalCode: z.string().max(12).optional(), mailConsent: z.boolean().optional(), quiz: z.unknown().optional(), leadToken: z.string().max(40).optional(), site: z.string().max(200).optional() });

export async function POST(request: Request) {
  try {
    const payload = trialSchema.parse(await request.json());
    if (payload.site) return NextResponse.json({ ok: true }, { status: 201 });
    const unanswered = acquisitionMissing(payload.acquisition);
    if (unanswered) return jsonError(unanswered, 422);

    let trialDate: string | null = null;
    let slotSummary: string | null = null;
    if (payload.trialSlotId) {
      const slot = await getTrialSlotById(payload.trialSlotId);
      if (!slot) return jsonError("Cette date d'essai n'existe plus.", 404);
      if (slot.isFull) return jsonError("Cette date d'essai est déjà complète — merci d'en choisir une autre.", 409);
      trialDate = slot.slot_date;
      slotSummary = `${new Date(slot.slot_date + "T00:00:00").toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" })} · ${slot.start_time}–${slot.end_time} · ${slot.location}`;
    }

    const id = await createRegistration({
      seasonId: SEASON_DB_ID,
      programId: null,
      categoryId: null,
      timeSlotTemplateId: null,
      parentName: payload.parentName,
      parentEmail: payload.parentEmail,
      parentPhone: payload.parentPhone,
      city: payload.city,
      playerFirstName: payload.playerFirstName,
      playerLastName: payload.playerLastName,
      playerDob: payload.playerDob ?? null,
      advancedGroup: false,
      isTrial: true,
      trialSlotId: payload.trialSlotId ?? null,
      trialDate
    });
    await saveAcquisition("registrations", id, payload.acquisition);
    await attachPartner(id, payload.partnerCode);
    // L'essai est déjà enregistré : une erreur ici ne doit pas faire recommencer la famille.
    const quiz = await saveTrialAnswers(id, { level: payload.playerLevel, address: payload.postalAddress, postal: payload.postalCode, mailConsent: payload.mailConsent, quiz: payload.quiz }).catch((err) => {
      console.error("réponses de l'essai pas gardées", err);
      return null;
    });

    if (isLeadToken(payload.leadToken)) await finishQuizLead(payload.leadToken, id, { first: payload.playerFirstName, last: payload.playerLastName }, readLeadDraft({ ...quiz, girl: payload.playerFirstName, city: payload.city }), quiz?.wish ?? null).catch((err) => console.error("fiche de la page de l'académie", err));

    void sendLeadNotificationEmail({
      parent_name: payload.parentName,
      email: payload.parentEmail,
      phone: payload.parentPhone,
      player_age: payload.playerDob ? payload.playerDob.slice(0, 4) : "essai",
      player_level: (["Débutante", "Intermédiaire", "Élite", "D1", "D2", "D3"] as const).includes(payload.playerLevel as any)
        ? (payload.playerLevel as "Débutante" | "Intermédiaire" | "Élite" | "D1" | "D2" | "D3")
        : "Intermédiaire",
      city: payload.city,
      goal: "Essai gratuit — Automne/Hiver 2026",
      availability: slotSummary ?? (quiz ? quizLine(quiz) : "À planifier avec la famille"),
      consent: true,
      player_name: `${payload.playerFirstName} ${payload.playerLastName}`.trim()
    }).catch((err) => console.error("Trial admin notification email error:", err));

    void sendSeasonTrialConfirmationEmail({
      to: payload.parentEmail,
      parentName: payload.parentName
    }).catch((err) => console.error("Trial client confirmation email error:", err));

    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      const firstMessage = error.issues[0]?.message ?? "Données invalides";
      return jsonError(firstMessage, 422);
    }
    if (error instanceof Error) {
      return jsonError(error.message, 422);
    }
    return jsonError("Erreur serveur", 500);
  }
}
