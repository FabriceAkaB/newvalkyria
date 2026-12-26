import { NextResponse } from "next/server";

import { cronGate } from "@/lib/cron-gate";
import { OWNER_NOTIFY_EMAIL } from "@/lib/email";
import { env } from "@/lib/env";
import { syncCoachSchedule } from "@/lib/mcs-robot-runner";
import { sendEveReminders } from "@/lib/coach-eve-reminder";
import { syncNewFamilyJourney } from "@/lib/new-family-journey";
import { runSeasonPointsEnd } from "@/lib/player-points-repo";
import { listPractices, mergeSameSlot } from "@/lib/practices-repo";
import { getResendClient, isEmailConfigured } from "@/lib/resend";
import { sendDueEmails } from "@/lib/scheduled-emails";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Éducateurs de chaque pratique d'après MonClubSportif (syncCoachSchedule), puis rappel des pratiques en rouge (AU21) : Vercel Cron 2 fois par jour (8 h et 16 h, heure de Montréal).
 *  Un courriel à JP seulement s'il y a au moins une pratique sans plan à 3 jours ou moins. */
export async function GET(request: Request) {
  const gate = await cronGate(request, "pratiques", { adminRoles: ["admin"] });
  if (!gate.ok) return gate.response;
  // Filet de sécurité : les courriels programmés (« prévenir les parents à 8 h ») partent aussi à ce passage de 8 h et 16 h,
  // au cas où le passage horaire (api/cron/mcs-robot) n'aurait pas roulé. Un courriel n'est jamais envoyé deux fois (réservé avant l'envoi).
  await sendDueEmails().catch(() => null);
  // Éducateurs d'après MonClubSportif (JP, 16 nov. 2026) : présents dans MCS = assignés d'avance ; absents = pas payés ;
  // moins de 2 présents = une tâche pour JP, due 3 jours avant la pratique, et un courriel pour chaque nouveau manque.
  const staffing = await syncCoachSchedule()
    .then((r) => ({ slots: r.slots, inserted: r.inserted, absent: r.absent, short: r.short.length, newShort: r.newShort.length, skipped: r.skipped }))
    .catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Points Valkyria (JP, 17 nov. 2026) : 21 jours avant la fin de saison, une tâche pour rappeler aux familles de
  // dépenser leurs points ; après la saison, le solde devient le cadeau par défaut et une tâche dit à qui le remettre.
  const points = await runSeasonPointsEnd().catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Rappel de la veille aux éducateurs (JP, 17 nov. 2026) : au passage de l'après-midi (16 h), un courriel par
  // éducateur assigné à une pratique de demain, avec ce qu'il doit avoir repéré avant d'arriver.
  const hour = Number(new Date().toLocaleString("en-CA", { timeZone: "America/Toronto", hour: "2-digit", hour12: false }));
  const eve = hour >= 12 ? await sendEveReminders().catch((e) => ({ error: e instanceof Error ? e.message : "erreur" })) : { skipped: "matin" };
  // Les 30 premiers jours d'une nouvelle famille (P4.2.03) : appel du 7e jour, mini-sondage des 30 jours (tâches).
  const journey = await syncNewFamilyJourney().catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Équipes préparées d'avance (JP, 20 nov. 2026) : les pratiques des 3 prochains jours reçoivent des équipes
  // nouvelles et leurs capitaines ; l'éducateur ou JP les confirme ou les corrige dans le rapport.
  const teams = await import("@/lib/practice-teams-repo").then((m) => m.planUpcomingTeams()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Maillot de la saison (JP, 4 déc. 2026) : 45 jours avant la date limite, la tâche « Commander les maillots » de la
  // saison (couleur, quantité, coût) arrive dans la journée de JP ; cochée, elle n'est jamais recréée.
  const jerseys = await import("@/lib/season-jersey-repo").then((m) => m.syncJerseyOrderTasks()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Académies partenaires (JP, 18 déc. 2026) : part à verser et offre sans réponse depuis 4 jours = une tâche pour JP.
  const partners = await import("@/lib/club-partners-repo").then((m) => m.syncPartnerTasks()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Commanditaires (JP, 23 déc. 2026) : la prochaine attention est toujours dans les tâches de JP.
  // Réservations de la prochaine saison (JP, 26 déc. 2026) : une tâche par semaine tant que la vente est ouverte.
  await import("@/lib/launch-reservations-repo").then((m) => m.syncReservationTask()).catch((e) => console.error("réservations", e));
  await import("@/lib/gym-repo").then((m) => m.syncWeighTask()).catch((e) => console.error("pesée", e));
  await import("@/lib/sponsor-care-repo").then((m) => m.syncSponsorCareTask()).catch((e) => console.error("commanditaires", e));
  // Vœux des Fêtes et de la nouvelle année : la tâche de JP (relire et valider) arrive d'avance.
  const wishes = await import("@/lib/courtesy-repo").then((m) => m.syncWishTasks().then(() => "ok")).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  const practices = mergeSameSlot(await listPractices());
  const red = practices.filter((p) => p.readiness === "rouge");
  const yellow = practices.filter((p) => p.readiness === "jaune");
  if (!red.length || !isEmailConfigured()) return NextResponse.json({ ok: true, red: red.length, emailed: false, staffing, points, eve, journey, teams, jerseys, partners });
  const li = (p: (typeof red)[number]) => `<li><strong>${p.date} ${p.start}</strong> — ${p.group}${p.organization ? ` (${p.organization})` : ""} · ${p.daysLeft === 0 ? "aujourd'hui" : `dans ${p.daysLeft} jour(s)`}</li>`;
  await getResendClient().emails.send({
    from: env.resendFrom,
    to: OWNER_NOTIFY_EMAIL,
    subject: `🔴 ${red.length} pratique${red.length > 1 ? "s" : ""} à préparer d'urgence`,
    html: `
      <div style="font-family:-apple-system,Arial,sans-serif;line-height:1.55;color:#161419;max-width:600px">
        <h1 style="font-size:20px">${red.length} pratique${red.length > 1 ? "s" : ""} sans plan à 3 jours ou moins</h1>
        <ul style="padding-left:18px">${red.map(li).join("")}</ul>
        ${yellow.length ? `<p>Et ${yellow.length} en jaune (cette semaine).</p>` : ""}
        <p style="margin:24px 0"><a href="${env.publicSiteUrl}/admin/pratiques" style="background:#7c4dff;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:bold">Préparer maintenant</a></p>
        <p style="color:#666;font-size:13px">Objectif : chaque pratique prête 2 semaines d'avance.</p>
      </div>`
  });
  return NextResponse.json({ ok: true, red: red.length, emailed: true, staffing, points, eve, journey, teams, jerseys, partners, wishes });
}
