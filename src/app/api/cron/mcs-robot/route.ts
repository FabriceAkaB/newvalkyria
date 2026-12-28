import { NextResponse } from "next/server";

import { syncBounces } from "@/lib/email-bounces";

import { cronGate } from "@/lib/cron-gate";
import { runMcsRobot, sendPresenceReminders, syncMcsAttendance } from "@/lib/mcs-robot-runner";
import { syncStaleTeams } from "@/lib/mcs-teams-repo";
import { sendDueEmails, sendDueMcsPosts } from "@/lib/scheduled-emails";
import { sendJpMonthlyList, sendTeamTaskReminders } from "@/lib/team-tasks-repo";
import { syncVeo } from "@/lib/veo-robot";
import { archiveVideos } from "@/lib/video-archive";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Chaque heure : envoie les courriels programmés dont l'heure est passée, relit les calendriers MonClubSportif, fait ce qui manque (joueuses payées dans leurs équipes, photos,
 *  adversaires, présences modifiables en tout temps) puis envoie les rappels de présence dus (48 h, 24 h, le jour même) et les rappels des tâches confiées par JP. */
export async function GET(request: Request) {
  const started = Date.now();
  const gate = await cronGate(request, "mcs-robot", { adminRoles: ["admin"] });
  if (!gate.ok) return gate.response;
  // D'abord les courriels programmés (ex. « prévenir les parents à 8 h ») : ils ne doivent pas attendre le robot.
  // Accueil des nouvelles familles (30 premiers jours) : programmé avant l'envoi, pour que la bienvenue parte dans l'heure
  // (éteint tant que « accueil_30_jours_actif » n'est pas activé dans l'admin).
  const onboarding = await import("@/lib/onboarding-30-days-repo").then((m) => m.scheduleOnboardingForNewFamilies({})).then((r) => ({ ok: true, r })).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Tournois : une place non payée à la date limite expire et passe à la suivante (avant l'envoi des rappels programmés).
  const tournaments = await import("@/lib/tournaments-repo").then((m) => m.runTournamentDeadlines()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  const emails = await sendDueEmails().catch((e) => ({ sent: 0, failed: 0, error: e instanceof Error ? e.message : "erreur" }));
  // Puis les publications MonClubSportif programmées (ex. un sondage, un lien personnel par famille).
  const mcsPosts = await sendDueMcsPosts().catch((e) => ({ posted: 0, failed: 0, error: e instanceof Error ? e.message : "erreur" }));
  // Avant le robot MonClubSportif (JP, 26 déc. 2026) : en fin de tâche, la limite de 5 minutes coupait les bonnes fêtes.
  // Anniversaires des filles : à 7 h les messages sont créés ou refaits, de 8 h à 20 h les fêtes du jour partent au parent.
  const birthdays = await import("@/lib/birthday-messages-repo").then((m) => m.runBirthdays()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Éducateurs fêtés le jour même ; gâteaux commandés et parents prévenus 7 jours avant, si JP l'a activé (JP, 20 déc. 2026).
  const parties = await import("@/lib/birthday-party-repo").then((m) => m.runBirthdayParties()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Relances des sondages : 2, 5 et 7 jours après l'envoi, aux familles qui n'ont pas répondu (le jour seulement).
  // Invitations de match aux clubs : relances à 24 h, 2 et 4 jours, au 5e jour la plage passe au club suivant (JP, 8 déc. 2026).
  const matchInvites = await import("@/lib/match-invites-repo").then((m) => m.runMatchInvites()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Plages réservées pour un club (JP, 16 déc. 2026) : rappel à Christine la veille de la date limite si le club n'a pas payé.
  const matchReservations = await import("@/lib/match-slots-repo").then((m) => m.runReservationReminders()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  const trialEve = await import("@/lib/trial-schedule-repo").then((m) => m.runTrialEveReminders()).catch((e) => ({ sent: 0, failed: 0, error: e instanceof Error ? e.message : "erreur" }));
  const trialToday = await import("@/lib/partner-trial-repo").then((m) => m.runTrialTodayEmails()).catch((e) => ({ sent: 0, failed: 0, error: e instanceof Error ? e.message : "erreur" }));
  const surveyReminders = await import("@/lib/surveys-repo").then((m) => m.runSurveyReminders()).catch((e) => ({ sent: 0, failed: 0, error: e instanceof Error ? e.message : "erreur" }));
  // Courriels refusés (rebonds dans info@) : rangés pour qu'Aujourd'hui les montre le jour même.
  const bounces = await syncBounces().catch((e) => ({ found: 0, added: 0, error: e instanceof Error ? e.message : "erreur" }));
  // En même temps que le robot (chacun sa connexion) : sans ça, seules 2 équipes par heure étaient relues.
  const membersPromise = import("@/lib/family-access-repo").then((m) => m.refreshTeamMembers({ max: 6, deadline: started + 170_000 })).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  const synced = await syncStaleTeams(50, 8000).catch(() => 0);
  const robot = await runMcsRobot({ reason: "cron horaire" }).catch((e) => ({ ok: false, error: e instanceof Error ? e.message : "erreur" }));
  // Qui est dans quelle équipe et assignée à quoi : chaque équipe relue aux 3 heures. L'espace famille ne montre un match
  // ou une vidéo que d'après cette liste (JP, 30 nov. 2026).
  const members = await membersPromise;
  const reminders = await sendPresenceReminders().catch((e) => ({ sent: 0, error: e instanceof Error ? e.message : "erreur" }));
  // Le soir (22 h et 23 h) : les présences de la journée, jeunes et entraîneurs, entrent dans le site (bulletin, paie).
  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Toronto" }));
  // À partir de 8 h : rappel aux personnes qui ont une tâche de JP (la veille de l'échéance, puis aux 2 jours en retard).
  const tasks = hour >= 8 && hour < 21 ? await sendTeamTaskReminders().catch((e) => ({ sent: 0, error: e instanceof Error ? e.message : "erreur" })) : null;
  // Le 1er du mois à partir de 8 h (une seule fois) : la liste du mois à JP, ses tâches et celles qu'il a confiées.
  const month = hour >= 8 ? await sendJpMonthlyList().catch((e) => ({ sent: false, error: e instanceof Error ? e.message : "erreur" })) : null;
  const attendance = hour >= 22 || new URL(request.url).searchParams.has("presences") ? await syncMcsAttendance().catch((e) => ({ error: e instanceof Error ? e.message : "erreur" })) : null;
  // Juste après, la vérification du soir (JP, 24 déc. 2026) : qui était là, rapports manquants ou près de leur limite, budget paie.
  const evening = hour >= 22 ? await import("@/lib/evening-check-repo").then((m) => m.runEveningCheck(attendance)).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" })) : null;
  // Vidéo du match pas encore chez les parents 6 h après le match : tâche pour JP (JP, 15 déc. 2026).
  const matchVideos = await import("@/lib/match-video-watch-repo").then((m) => m.syncMatchVideoTasks()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // 23 h : la présence du bulletin relue dans toutes les pratiques de la période dans MonClubSportif (JP, 15 déc. 2026).
  const bulletinPresences = hour === 23 ? await import("@/lib/bulletin-presence-repo").then((m) => m.refreshBulletinPresences()).then((r) => ({ girls: r.girls, failed: r.failed.length, skipped: r.skipped })).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" })) : null;
  // De 8 h à 21 h : les présences du jour indiquées dans MonClubSportif (absentes en X, joueuses ajoutées) entrent dans
  // le site avant la pratique, pour que la borne du sondage de fin n'affiche que les filles attendues.
  const todayPresences = hour >= 8 && hour < 22 ? await syncMcsAttendance({ today: true, pages: 1 }).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" })) : null;
  // 18 h : le résumé du jour aux parents (nouvelle vidéo de progression, bulletin remis, championne), un par famille.
  const hourNow = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Toronto" }));
  const parentNews = hourNow === 18 ? await import("@/lib/parent-notifications-repo").then((m) => m.runParentNotifications()).then((r) => ({ sent: r.sent, errors: r.errors.length })).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" })) : null;
  // Merci automatique au gestionnaire d'un terrain, le lendemain de la fin du contrat (JP, 20 déc. 2026).
  const courtesy = await import("@/lib/courtesy-repo").then((m) => m.runCourtesy()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Le message de la semaine aux parents : la fonction n'envoie que le jour et à l'heure réglés, une fois par semaine,
  // et seulement s'il est activé dans l'admin (Communications › Message de la semaine).
  const weeklyMessage = await import("@/lib/weekly-parent-message-repo").then((m) => m.runWeeklyParentMessage({ dryRun: false })).then(() => ({ ok: true })).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Une heure après chaque pratique : rappel aux éducateurs de noter les exercices (thème de la semaine).
  const exerciseRatings = await import("@/lib/exercise-rating-reminder").then((m) => m.remindExerciseRatings()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Toutes les heures (secours) : un coach dont les rapports d'une journée sont tous finis reçoit son avis
  // « heure ajoutée à ta banque d'heures » (normalement envoyé dès l'enregistrement, une fois par jour).
  const reportNotices = await import("@/lib/coach-report-notice").then((m) => m.sweepReportNotices(new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }))).then((sent) => ({ sent })).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // De 8 h à 21 h : absences annoncées à l'avancé (pratiques de semaine) → filles de l'intermédiaire proposées à JP ;
  // les « oui » des parents sont ajoutés à la pratique dans MonClubSportif.
  const practiceInvites = hour >= 8 && hour < 22 ? await import("@/lib/practice-invites-repo").then((m) => m.runPracticeInvites()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" })) : null;
  // De 8 h à 23 h : la demande de vidéos de progression du jour (et des 3 jours d'avant) → tâche de JP
  // « videos-progression:<date> » tant qu'il reste des filles sans vidéo ni absence, cochée toute seule quand tout est fait.
  const progressVideos = hour >= 8 ? await import("@/lib/progress-videos-repo").then((m) => m.syncRecentVideoRequestTasks()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" })) : null;
  // Machine à contenu (JP, 10 déc. 2026) : publie les reels d'essai que JP a approuvés (jamais avant le 14 déc., jamais
  // sans l'interrupteur qu'il active lui-même) et prépare une réponse pour chaque nouveau commentaire ou message.
  const contentMachine = await import("@/lib/content-machine-repo").then((m) => m.runContentMachineHourly()).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Toutes les heures : les enregistrements Veo « Newval … » prêts sont rangés (match → familles, pratique → éducateurs) ;
  // un match que Veo prépare encore est repris à l'heure suivante, jusqu'à ce qu'il soit disponible.
  const veo = await syncVeo().then((r) => ({ ok: r.ok, skipped: r.skipped, rangees: r.results.filter((x) => x.outcome === "rangee").length })).catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  // Puis, avec le temps qui reste : les vidéos sont téléchargées pour que l'académie les garde (Veo les efface après
  // environ un an). Un fichier commencé reprend à l'heure suivante, là où il s'était arrêté.
  const archive = await archiveVideos({ deadline: started + (maxDuration - 20) * 1000 })
    .then((r) => ({ done: r.done.length, progress: r.progress, errors: r.errors.map((e) => e.error) }))
    .catch((e) => ({ error: e instanceof Error ? e.message : "erreur" }));
  return NextResponse.json({ ok: true, onboarding, tournaments, trialEve, trialToday, parentNews, birthdays, parties, courtesy, weeklyMessage, emails, mcsPosts, matchInvites, matchReservations, surveyReminders, todayPresences, practiceInvites, progressVideos, contentMachine, exerciseRatings, reportNotices, bounces, synced, robot, members, reminders, tasks, month, attendance, evening, bulletinPresences, matchVideos, veo, archive });
}
