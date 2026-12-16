import { NextResponse } from "next/server";

import { firstNameOnly, GATE_IDS, meetingTask, referralTask, shareChoice, showGoogleButton } from "@/lib/bulletin-gate";
import { getGoogleReviewUrl, getParentGate, markGateGoogleClick, syncGoogleLinkTask } from "@/lib/bulletin-gate-repo";
import { jsonError } from "@/lib/http";
import { getParentUserId } from "@/lib/parent-auth";
import { submitResponse } from "@/lib/surveys-repo";
import { syncRefTask } from "@/lib/team-tasks-repo";

/** Espace famille : le sondage avant le bulletin (P4.8.18) et le clic « Laisser cet avis sur Google » (P3.8.19).
 *  Le parent connecté répond pour sa propre invitation seulement (retrouvée par son compte, jamais par un jeton envoyé). */
export async function POST(request: Request) {
  const userId = await getParentUserId();
  if (!userId) return jsonError("Connectez-vous d'abord.", 401);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const period = body?.period === "mi-saison" || body?.period === "fin-saison" ? body.period : null;
  if (!period) return jsonError("Bulletin introuvable.", 400);
  const gate = await getParentGate(userId, period);
  if (!gate) return jsonError("Aucune joueuse reliée à votre compte.", 403);

  if (body?.action === "repondre") {
    const answers = body.answers && typeof body.answers === "object" && !Array.isArray(body.answers) ? (body.answers as Record<string, unknown>) : {};
    const result = await submitResponse(gate.invite.token, answers);
    if (!result.ok) return jsonError(result.error, 400);
    // Parrainage d'été (JP, 16 déc. 2026) : « Oui, quelqu'un me vient en tête » = une tâche de JP (envoyer le lien).
    if (answers[GATE_IDS.referral] === "Oui" || answers[GATE_IDS.referral] === true) {
      const { getFamilyRegistrations, getParentAccount } = await import("@/lib/parent-repo");
      const [family, account] = await Promise.all([getFamilyRegistrations(userId).catch(() => []), getParentAccount(userId).catch(() => null)]);
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
      const t = referralTask({ girls: family.map((f) => `${f.firstName} ${f.lastName}`.trim()), parentName: account?.fullName || null, email: gate.email, today });
      await syncRefTask(t.ref, { title: t.title, details: t.details, due: t.due, assignee: "JP" }).catch(() => undefined);
    }
    const rq = gate.survey.questions.find((q) => q.role === "recommandation");
    const score = rq && typeof answers[rq.id] !== "undefined" ? Number(answers[rq.id]) : null;
    // L'avis en quelques mots (JP, 16 déc. 2026) : le parent choisit qui le lit. Site = relu par JP avant d'être affiché.
    const share = shareChoice(answers);
    if (share) {
      const { saveSurveyQuote } = await import("@/lib/family-reviews-repo");
      const { getParentAccount } = await import("@/lib/parent-repo");
      const account = await getParentAccount(userId).catch(() => null);
      const text = typeof answers[GATE_IDS.sentence] === "string" ? (answers[GATE_IDS.sentence] as string) : "";
      const stars = score !== null && Number.isFinite(score) ? Math.min(5, Math.max(1, Math.round(score / 2))) : null;
      const saved = await saveSurveyQuote(userId, { text, share, firstName: firstNameOnly(account?.fullName), stars }).catch(() => ({ consented: false }));
      if (saved.consented) {
        await syncRefTask(`avis-site:${gate.email.toLowerCase()}`, {
          title: `Relire l'avis de ${account?.fullName || gate.email} avant de l'afficher sur le site`,
          details: `Le parent autorise son avis sur le site (prénom seulement). Le relire dans Voix des familles › Avis (aucun nom d'enfant, rien de privé), puis cocher « Afficher sur le site » (/admin/avis).\n\n« ${text.trim().slice(0, 600)} »`,
          due: new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }),
          assignee: "JP"
        }).catch(() => undefined);
      }
    }
    const url = await getGoogleReviewUrl();
    // 9 ou 10 sans lien Google : JP reçoit la tâche d'ajouter le lien (le bouton reste caché d'ici là).
    if (score !== null && score >= 9 && !url) await syncGoogleLinkTask().catch(() => undefined);
    return NextResponse.json({ ok: true, showGoogle: share === "reseaux" || share === null ? showGoogleButton(score, url) : false });
  }

  // Demande de rencontre (JP, 16 déc. 2026) : rubrique en haut et en bas du bulletin ; une tâche de JP « appeler la famille ».
  if (body?.action === "rencontre") {
    const { getFamilyRegistrations, getParentAccount } = await import("@/lib/parent-repo");
    const [family, account] = await Promise.all([getFamilyRegistrations(userId).catch(() => []), getParentAccount(userId).catch(() => null)]);
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) || null : null;
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
    const t = meetingTask({ period, girls: family.map((f) => `${f.firstName} ${f.lastName}`.trim()), parentName: account?.fullName || null, email: gate.email, note, today });
    await syncRefTask(t.ref, { title: t.title, details: t.details, due: t.due, assignee: "JP" });
    return NextResponse.json({ ok: true });
  }

  if (body?.action === "google") {
    if (!gate.response) return jsonError("Répondez d'abord au sondage.", 400);
    await markGateGoogleClick(gate.response.id, gate.email);
    return NextResponse.json({ ok: true });
  }
  return jsonError("Action inconnue", 400);
}
