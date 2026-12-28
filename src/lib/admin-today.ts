import type { AdminRole } from "@/lib/admin-auth";
import { getPayrollRows, holdDetail, missingBeforePayroll } from "@/lib/coach-payroll-data";
import { activityEndMs } from "@/lib/coach-report";
import { STATUS_LABEL, fmtScore } from "@/lib/exercise-bank";
import { getBank } from "@/lib/exercises-repo";
import { isOpen } from "@/lib/mandalart-core";
import { getLiveTasks } from "@/lib/mandalart-repo";
import { cronAlerts, type CronRunRow } from "@/lib/cron-jobs";
import { getMcsStatus } from "@/lib/mcs-sync";
import { getDeliveryReport } from "@/lib/delivery-repo";
import { BOUNCE_KIND_LABEL, getRecentBounces } from "@/lib/email-bounces";
import { getRobotStatus } from "@/lib/mcs-robot-config";
import { getPendingMcsPlayers } from "@/lib/mcs-robot-runner";
import { getMcsRules } from "@/lib/mcs-rules-repo";
import { getLaunchAlerts } from "@/lib/launch-scenarios-repo";
import { getPracticeReads } from "@/lib/coach-portal-repo";
import { listPractices, mergeSameSlot } from "@/lib/practices-repo";
import { dateLong, getRefereesToPay, listMatches } from "@/lib/referees-repo";
import { getFamiliesToCall } from "@/lib/surveys-repo";
import { getOutreachSummary, type OutreachPerson } from "@/lib/outreach";
import { DISTRIBUTION_STATUS_LABELS, PROBLEM_TYPE_LABELS, type DistributionStatus, type ProblemType } from "@/lib/shop-repo";
import { getStripeClient } from "@/lib/stripe";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { isComplete, previousWeek, reviewWeekFor, weekLabel } from "@/lib/weekly-review";
import { getReview } from "@/lib/weekly-review-repo";
import { isLate as isLatePractice } from "@/lib/practice-history";
import { getPracticeHistory } from "@/lib/practice-history-repo";
import { getRecentPracticesForSurvey } from "@/lib/practice-survey-repo";
import { loadRosterSources, rosterForActivity } from "@/lib/coach-portal-repo";
import { getExpiringCertifications } from "@/lib/structure-repo";
import { getLabTodayItems } from "@/lib/valkyria-lab";

/** Page « Aujourd'hui » de l'admin : tout ce qui demande une action, recalculé à chaque
 *  visite à partir des mêmes données que l'Historique et les Relances. La gérante ne voit
 *  ni les finances (versements, remboursements, offres) ni les données RH (contrats). */

function db() {
  return getSupabaseAdminClient() as any;
}

async function rows<T = any>(query: PromiseLike<{ data: T[] | null }>): Promise<T[]> {
  try {
    const { data } = await query;
    return data ?? [];
  } catch {
    return [];
  }
}

export interface TodayItem {
  title: string;
  detail?: string | null;
  meta?: string | null;
  href?: string | null;
}

export interface TodaySection {
  key: string;
  title: string;
  level: "rouge" | "orange" | "info";
  count: number;
  /** Phrase affichée quand il n'y a rien à faire. */
  emptyText: string;
  href: string;
  hrefLabel: string;
  items: TodayItem[];
  more?: number;
}

const TZ = "America/Toronto";
const localDay = (d: Date | string) => new Date(d).toLocaleDateString("en-CA", { timeZone: TZ });
const shortDay = (d: string) => new Date(d).toLocaleDateString("fr-CA", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
const dayTime = (d: string) => new Date(d).toLocaleString("fr-CA", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });
const money = (c: number) => (c / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD" });
const fullName = (r: { player_first_name?: string | null; player_last_name?: string | null }) => `${r.player_first_name ?? ""} ${r.player_last_name ?? ""}`.replace(/\s+/g, " ").trim() || "—";
const MAX_ITEMS = 12;
function section(s: Omit<TodaySection, "count" | "more"> & { count?: number }): TodaySection {
  return { ...s, count: s.count ?? s.items.length, items: s.items.slice(0, MAX_ITEMS), more: Math.max(0, s.items.length - MAX_ITEMS) };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Combien de sujets se préparent en même temps : assez pour aller vite, pas assez pour étouffer la base. */
const TOGETHER = 6;

async function runBlocks(blocks: ((sections: TodaySection[]) => Promise<void>)[]): Promise<TodaySection[]> {
  const out: TodaySection[][] = blocks.map(() => []);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(TOGETHER, blocks.length) }, async () => {
      while (next < blocks.length) {
        const i = next++;
        await blocks[i](out[i]);
      }
    })
  );
  return out.flat();
}

export async function getTodayActions(role: AdminRole): Promise<TodaySection[]> {
  const isAdmin = role === "admin";
  const now = Date.now();
  const today = localDay(new Date(now));
  const inAWeek = localDay(new Date(now + 7 * DAY_MS));

  const [seasons, regs, boysTrials, matchRequests, shopOrders, shopProblems, outreach, specialOffers, contracts, installments, boysRegs, sportEtudesRegs, refundAudit] =
    await Promise.all([
      rows(db().from("seasons").select("id, is_active")),
      rows(
        db()
          .from("registrations")
          .select("id, season_id, status, is_trial, trial_date, parent_name, parent_email, player_first_name, player_last_name, created_at, updated_at, stripe_payment_intent_id")
      ),
      rows(db().from("boys_trials").select("program_slug, status, trial_date, player_first_name, player_last_name, parent_name").eq("status", "confirmed").gte("trial_date", today)),
      rows(db().from("match_slot_requests").select("id, profile_id, status, created_at, message, profile:match_team_profiles(org_name, team_label, contact_name)").eq("status", "pending").order("created_at")),
      rows(db().from("shop_orders").select("id, customer_name, customer_email, registration_id, distribution_status, created_at, items:shop_order_items(product_name, variant_label, quantity, delivered_quantity)").eq("status", "paid").neq("distribution_status", "remis").order("created_at")),
      rows(db().from("shop_order_problems").select("id, order_id, problem_type, description, created_at, order:shop_orders(customer_name)").eq("status", "ouvert").order("created_at")),
      isAdmin ? getOutreachSummary().catch(() => null) : Promise.resolve(null),
      isAdmin ? rows(db().from("special_offers").select("token, title, parent_name, expires_at, paid_at").is("paid_at", null).gt("expires_at", new Date(now).toISOString())) : Promise.resolve([]),
      isAdmin ? rows(db().from("employee_contracts").select("employee_name, title, status, created_at").eq("status", "sent")) : Promise.resolve([]),
      isAdmin ? loadUnpaidInstallments() : Promise.resolve([]),
      isAdmin ? rows(db().from("session_program_registrations").select("id, status, stripe_payment_intent_id, player_first_name, player_last_name, updated_at")) : Promise.resolve([]),
      isAdmin ? rows(db().from("sport_etudes_registrations").select("id, status, stripe_payment_intent_id, player_first_name, player_last_name, updated_at")) : Promise.resolve([]),
      isAdmin ? rows(db().from("audit_log").select("entity_id").in("action", ["full_refund", "partial_refund", "refund_not_needed"])) : Promise.resolve([])
    ]);

  // Chaque sujet est indépendant : on les prépare ensemble (quelques-uns à la fois) et on les affiche dans cet ordre.
  const blocks: ((sections: TodaySection[]) => Promise<void>)[] = [];

  // ── Bilan de la semaine de JP (3 questions) et sa priorité n° 1 ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const due = reviewWeekFor(today);
      const [dueReview, lastReview] = await Promise.all([getReview(due.weekStart).catch(() => null), getReview(previousWeek(today)).catch(() => null)]);
      const items: TodayItem[] = [];
      if (lastReview?.nextPriority) items.push({ title: `Priorité n° 1 : ${lastReview.nextPriority}`, detail: "Ta réponse au bilan de la semaine passée", href: "/admin/mandalart/semaine" });
      if (!isComplete(dueReview))
        items.push({
          title: "Faire ton bilan de la semaine",
          detail: "Ce qui a bien marché, ce que tu ferais différemment, ta priorité n° 1",
          meta: `Semaine ${weekLabel(due.weekStart)}`,
          href: `/admin/mandalart/semaine?semaine=${due.weekStart}`
        });
      sections.push(
        section({
          key: "bilan-semaine",
          title: "Bilan de la semaine",
          level: !isComplete(dueReview) && due.late ? "orange" : "info",
          emptyText: "Bilan de la semaine fait.",
          href: "/admin/mandalart/semaine",
          hrefLabel: "Bilan de la semaine",
          items
        })
      );
    }
  });

  // ── Réponses des familles (outreach_log) ──
  blocks.push(async (sections) => {
    if (isAdmin && outreach) {
      // « refus » et « plus-tard » sont les réponses notées des familles (« reponse » = un envoi de l'académie dans le fil).
      const repliedRecently = (p: OutreachPerson) => p.history.some((h) => (h.kind === "refus" || h.kind === "plus-tard") && now - new Date(h.at).getTime() <= 14 * DAY_MS);
      const people = outreach.people.filter((p) => p.status === "plus-tard" || (repliedRecently(p) && p.status !== "inscrite" && p.status !== "deja-inscrite"));
      sections.push(
        section({
          key: "reponses",
          title: "Réponses des familles",
          level: people.some((p) => p.status === "plus-tard") ? "orange" : "info",
          emptyText: "Aucune réponse de famille à traiter.",
          href: "/admin/relances",
          hrefLabel: "Relances et suivi",
          items: people.map((p) => ({
            title: p.playerName ?? p.parentName ?? p.parentEmail,
            detail: p.status === "plus-tard" ? `À rappeler : ${p.statusDetail}` : p.statusDetail,
            meta: `Dernier échange ${shortDay(p.lastAt)}`
          }))
        })
      );
    }
  });

  // ── Offres spéciales qui expirent bientôt (72 h) ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const soon = specialOffers
        .filter((o: any) => new Date(o.expires_at).getTime() - now <= 3 * DAY_MS)
        .sort((a: any, b: any) => a.expires_at.localeCompare(b.expires_at));
      sections.push(
        section({
          key: "offres",
          title: "Offres spéciales qui expirent",
          level: soon.length ? "orange" : "info",
          emptyText: `Aucune offre n'expire dans les 3 prochains jours${specialOffers.length ? ` (${specialOffers.length} offre(s) encore ouverte(s))` : ""}.`,
          href: "/admin/relances",
          hrefLabel: "Relances et suivi",
          items: soon.map((o: any) => ({ title: o.title, detail: o.parent_name, meta: `Expire ${dayTime(o.expires_at)}`, href: `/offre/${o.token}` }))
        })
      );
    }
  });

  // ── Versements en retard (et ceux des 7 prochains jours) ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const overdue = installments.filter((i) => i.dueDay < today);
      const upcoming = installments.filter((i) => i.dueDay >= today && i.dueDay <= inAWeek);
      // Sans carte, le prélèvement de nuit saute le versement en silence : on le dit 30 jours d'avance.
      const in30 = new Date(now + 30 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
      const noCard = installments.filter((i) => i.noCard && i.dueDay >= today && i.dueDay <= in30);
      sections.push(
        section({
          key: "versements",
          title: overdue.length ? "Versements en retard" : "Prélèvements des 7 prochains jours",
          level: overdue.length || noCard.length ? "rouge" : "info",
          count: overdue.length + noCard.length || upcoming.length,
          emptyText: "Aucun versement en retard ni prélèvement cette semaine.",
          href: "/admin/revenus/paiements",
          hrefLabel: "Paiements échelonnés",
          items: [
            ...noCard.map((i) => ({ title: `${i.player} : aucune carte enregistrée`, detail: `${money(i.amountCents)} · ${i.program} · ne sera pas prélevé tout seul`, meta: `Dû le ${shortDay(`${i.dueDay}T12:00:00`)}` })),
            ...overdue.map((i) => ({ title: i.player, detail: `${money(i.amountCents)} · ${i.program}`, meta: `Dû le ${shortDay(`${i.dueDay}T12:00:00`)} (en retard)` })),
            ...upcoming.map((i) => ({ title: i.player, detail: `${money(i.amountCents)} · ${i.program}`, meta: `Prélèvement prévu le ${shortDay(`${i.dueDay}T12:00:00`)}` }))
          ]
        })
      );
    }
  });

  // ── Annulées après paiement : remboursement à confirmer ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const refunded = new Set(refundAudit.map((a: any) => String(a.entity_id)));
      // Annulations que JP a réglées sans que ça paraisse au journal d'audit (ex. « rien à rembourser » retiré du journal).
      const { data: ignored } = await db().from("app_settings").select("value").eq("key", "remboursements_ignores").maybeSingle();
      for (const id of (() => { try { return JSON.parse(ignored?.value ?? "[]") as string[]; } catch { return []; } })()) refunded.add(String(id));
      const all = [
        ...regs.map((r: any) => ({ ...r, program: "Filles" })),
        ...boysRegs.map((r: any) => ({ ...r, program: "Programme garçons" })),
        ...sportEtudesRegs.map((r: any) => ({ ...r, program: "Sport-Études" }))
      ];
      // Un transfert de programme copie le paiement sur la nouvelle fiche : l'ancienne, annulée, n'est pas à rembourser.
      const livePayments = new Set(all.filter((r) => r.status !== "cancelled" && r.stripe_payment_intent_id).map((r) => r.stripe_payment_intent_id));
      const candidates = new Map<string, any>();
      for (const r of all) {
        if (r.status !== "cancelled" || !r.stripe_payment_intent_id || refunded.has(String(r.id)) || livePayments.has(r.stripe_payment_intent_id)) continue;
        const prev = candidates.get(r.stripe_payment_intent_id);
        if (!prev || prev.updated_at < r.updated_at) candidates.set(r.stripe_payment_intent_id, r);
      }
      const toConfirm = (await Promise.all([...candidates.values()].map(async (r) => ({ r, state: await stripeRefundState(r.stripe_payment_intent_id) })))).filter(
        (x) => x.state.pending
      );
      sections.push(
        section({
          key: "remboursements",
          title: "Remboursements à confirmer",
          level: toConfirm.length ? "orange" : "info",
          emptyText: "Aucune inscription annulée en attente de remboursement.",
          href: "/admin/audit",
          hrefLabel: "Journal d'audit",
          items: toConfirm.map(({ r, state }) => ({
            title: fullName(r),
            detail: `${r.program} · annulée le ${shortDay(r.updated_at)}${state.amountCents ? ` · payé ${money(state.amountCents)}` : ""}`,
            meta: state.note
          }))
        })
      );
    }

    // Les inscriptions commencées non payées ne sont pas ici (JP, 2 nov. 2026) : ces familles n'ont pas été
    // approchées ; elles sont listées dans Relances et suivi (/admin/relances), à relancer quand on le décide.
  });

  // ── Essais des 7 prochains jours ──
  blocks.push(async (sections) => {
    {
      const girls = regs
        .filter((r: any) => r.is_trial && r.trial_date && r.trial_date.slice(0, 10) >= today && r.trial_date.slice(0, 10) <= inAWeek && !["cancelled", "unavailable"].includes(r.status))
        .map((r: any) => ({ date: r.trial_date.slice(0, 10), title: fullName(r), detail: "Essai filles", href: `/admin/saison/${r.season_id}/essais` }));
      const boys = boysTrials
        .filter((t: any) => String(t.trial_date).slice(0, 10) <= inAWeek)
        .map((t: any) => ({ date: String(t.trial_date).slice(0, 10), title: fullName(t), detail: `Essai gratuit garçons (${t.program_slug})`, href: "/admin/inscriptions-garcons" }));
      const trials = [...girls, ...boys].sort((a, b) => a.date.localeCompare(b.date));
      sections.push(
        section({
          key: "essais",
          title: "Essais cette semaine",
          level: "info",
          emptyText: "Aucun essai prévu dans les 7 prochains jours.",
          href: "/admin/essais-calendrier",
          hrefLabel: "Calendrier des essais",
          items: trials.map((t) => ({ title: t.title, detail: t.detail, meta: shortDay(`${t.date}T12:00:00`), href: t.href }))
        })
      );
    }
  });

  // ── Demandes de matchs à approuver (une double cédule = une demande par plage : regroupées par équipe) ──
  blocks.push(async (sections) => {
    const requestsByTeam = new Map<string, any[]>();
    for (const m of matchRequests) requestsByTeam.set(m.profile_id, [...(requestsByTeam.get(m.profile_id) ?? []), m]);
    sections.push(
      section({
        key: "matchs",
        title: "Demandes de matchs à approuver",
        level: matchRequests.length ? "orange" : "info",
        emptyText: "Aucune demande de match en attente.",
        href: "/admin/matchs",
        hrefLabel: "Vente de matchs",
        items: [...requestsByTeam.values()].map(([m, ...others]: any[]) => ({
          title: [m.profile?.org_name, m.profile?.team_label].filter(Boolean).join(" · ") || "Équipe",
          detail: [others.length ? `${others.length + 1} plages` : null, m.message ?? m.profile?.contact_name].filter(Boolean).join(" · ") || null,
          meta: `Reçue le ${shortDay(m.created_at)}`
        }))
      })
    );
  });

  // ── Plages de match du mois en cours et du suivant pas encore vendues (JP, 8 déc. 2026 : la priorité, c'est que
  blocks.push(async (sections) => {
    //    ces deux mois soient vendus au complet). Une plage sans invitation en cours = à inviter aujourd'hui.
    const unsold = await import("@/lib/match-invites-repo").then((m) => m.getUnsoldSoon()).catch(() => []);
    // Une plage réservée pour un club n'est pas à inviter : son rappel arrive à Christine avant la date limite.
    const toInvite = unsold.filter((u) => u.state !== "invitation" && u.state !== "reservee");
    sections.push(
      section({
        key: "plages-a-vendre",
        title: "Plages de match à vendre (ce mois-ci et le prochain)",
        level: toInvite.length ? "orange" : "info",
        emptyText: unsold.length ? "Chaque plage pas encore vendue a une invitation en cours." : "Ce mois-ci et le prochain sont vendus au complet.",
        href: "/admin/matchs",
        hrefLabel: "Vente de matchs",
        items: toInvite.map((u) => ({
          title: `${shortDay(`${u.date}T12:00:00Z`)} à ${u.start}${u.double ? " (double cédule)" : ""}`,
          detail: u.state === "attente" ? "En attente, sans invitation : inviter des clubs" : "Aucun club : inviter des clubs",
          href: `/admin/matchs#plage-${u.slotId}`
        }))
      })
    );
  });

  // ── Commandes boutique / uniformes : chaque article payé et pas encore remis est une priorité du jour (demande de JP) :
  blocks.push(async (sections) => {
    //    quoi (articles, tailles), pour qui, où en est la commande et la prochaine pratique de la joueuse pour le remettre. ──
    {
      const priority: Partial<Record<DistributionStatus, number>> = { pret_a_remettre: 0, partiellement_remis: 1, recu: 2, en_production: 3, a_commander: 4 };
      const orders = [...shopOrders].sort((a: any, b: any) => (priority[a.distribution_status as DistributionStatus] ?? 9) - (priority[b.distribution_status as DistributionStatus] ?? 9));
      const nextPractice = await nextPracticeForOrders(orders, today).catch(() => new Map<string, { player: string; when: string }>());
      sections.push(
        section({
          key: "commandes",
          title: "Articles commandés à distribuer",
          level: orders.length ? "orange" : "info",
          emptyText: "Toutes les commandes payées ont été remises.",
          href: "/admin/uniformes/a-remettre?saison=all",
          hrefLabel: "Uniformes à remettre",
          items: orders.map((o: any) => {
            const np = nextPractice.get(o.id);
            const items = ((o.items ?? []) as any[])
              .filter((i) => (i.quantity ?? 0) > (i.delivered_quantity ?? 0))
              .map((i) => `${(i.quantity ?? 1) - (i.delivered_quantity ?? 0)} × ${String(i.product_name).replace(/\s+New Valkyria$/i, "")}${i.variant_label ? ` (${i.variant_label})` : ""}`);
            return {
              title: np ? `${np.player} (${o.customer_name ?? "parent"})` : o.customer_name ?? "Commande",
              detail: `${items.join(", ") || "Articles"} · ${DISTRIBUTION_STATUS_LABELS[o.distribution_status as DistributionStatus] ?? o.distribution_status}`,
              meta: np ? `À remettre à sa pratique ${np.when}` : `Payée le ${shortDay(o.created_at)}`,
              href: `/admin/uniformes/commande/${o.id}`
            };
          })
        })
      );
      sections.push(
        section({
          key: "problemes",
          title: "Problèmes de commandes",
          level: shopProblems.length ? "orange" : "info",
          emptyText: "Aucun problème de commande ouvert.",
          href: "/admin/uniformes/problemes",
          hrefLabel: "Problèmes",
          items: shopProblems.map((p: any) => ({
            title: p.order?.customer_name ?? "Commande",
            detail: [PROBLEM_TYPE_LABELS[p.problem_type as ProblemType] ?? p.problem_type, p.description].filter(Boolean).join(" — "),
            meta: `Signalé le ${shortDay(p.created_at)}`,
            href: `/admin/uniformes/commande/${p.order_id}`
          }))
        })
      );
    }
  });

  // ── Promesses tenues : un groupe sous ce qui a été vendu (pratiques annulées sans reprise, horaire trop court) ──
  blocks.push(async (sections) => {
    {
      const report = await getDeliveryReport().catch(() => null);
      const short = (report?.groups ?? []).filter((g) => g.shortfall > 0);
      if (short.length) {
        sections.push(
          section({
            key: "promesses",
            title: "Promesses de la saison",
            level: "orange",
            emptyText: "Toutes les promesses sont couvertes.",
            href: "/admin/promesses",
            hrefLabel: "Promesses tenues",
            items: short.slice(0, 6).map((g) => ({ title: `${g.teamName} : ${g.shortfall} séance${g.shortfall > 1 ? "s" : ""} à remettre`, detail: `Promis ${g.promised}, donné ${g.given}, à venir ${g.upcoming}${g.cancelled.length ? `, annulé ${g.cancelled.length}` : ""}. Ajouter une reprise, ou prévoir un rabais ou un crédit.`, href: "/admin/promesses" }))
          })
        );
      }
    }
  });

  // ── Courriels de fête : tout est-il parti ? (JP, 26 déc. 2026) ──
  blocks.push(async (sections) => {
    const { getBirthdayChecks } = await import("@/lib/birthday-party-repo");
    const { longDay } = await import("@/lib/birthday-party");
    const missing = await getBirthdayChecks().catch(() => null);
    if (missing && !missing.length) return;
    const href = "/admin/communications/anniversaires";
    sections.push(
      section({
        key: "anniversaires-verification",
        title: "Courriels d'anniversaire pas partis",
        level: "orange",
        emptyText: "Tous les courriels d'anniversaire sont partis.",
        href,
        hrefLabel: "Anniversaires",
        items: missing
          ? missing.map((m) => ({ title: m.name, detail: `${m.what === "avis" ? "Le parent n'a pas encore été prévenu de la fête à la pratique" : "La bonne fête n'est pas partie"}. Sa fête : ${longDay(m.birthday)}.${m.error ? ` Raison : ${m.error}` : ""}`, href }))
          : [{ title: "Vérification impossible en ce moment", detail: "La lecture des anniversaires a échoué. Rouvrir la page dans quelques minutes.", href }]
      })
    );
  });

  // ── Nouvelle inscrite sans club noté (JP, 26 déc. 2026) : il sert à bâtir l'horaire ──
  blocks.push(async (sections) => {
    const { getActiveSeasonId } = await import("@/lib/season-admin-repo");
    const { getClubGirls } = await import("@/lib/player-clubs-repo");
    const seasonId = await getActiveSeasonId();
    const missing = seasonId ? (await getClubGirls(seasonId).catch(() => [])).filter((g) => !g.club) : [];
    if (!missing.length) return;
    const href = `/admin/saison/${seasonId}/clubs`;
    sections.push(section({ key: "clubs-joueuses", title: "Dans quel club joue-t-elle ?", level: "info", emptyText: "Chaque fille a son club.", href, hrefLabel: "Clubs des filles", items: missing.map((g) => ({ title: g.name, detail: "Son club n'est pas noté : il sert à placer ses pratiques sans conflit.", href })) }));
  });

  // ── Anniversaires : qui on fête aujourd'hui et cette semaine (JP, 20 déc. 2026) ──
  blocks.push(async (sections) => {
    {
      const { getPartyBoard } = await import("@/lib/birthday-party-repo");
      const { splitPeople, whenLabel } = await import("@/lib/birthday-party");
      const board = await getPartyBoard({ horizon: 7 }).catch(() => null);
      if (board) {
        const { now: fete, soon } = splitPeople(board.people, board.today);
        const href = "/admin/communications/anniversaires";
        sections.push(
          section({
            key: "anniversaires",
            title: fete.length ? "On fête aujourd'hui" : "Bientôt leur fête",
            level: fete.length ? "orange" : "info",
            count: fete.length,
            emptyText: "Aucune fête dans les 7 prochains jours.",
            href,
            hrefLabel: "Anniversaires",
            items: [...fete, ...soon].map((p) => ({
              title: p.name,
              detail: p.party ? `À souligner à la pratique : ${whenLabel(p.party.date, board.today)}, ${p.party.start.replace(":", " h ")}.` : p.kind === "coach" ? "Un mot part tout seul le matin de sa fête." : null,
              meta: whenLabel(p.birthday, board.today),
              href
            }))
          })
        );
      }
    }
  });

  // ── Agent des courriels (JP, 16 déc. 2026) : courriels de familles qui attendent JP et réponses préparées à approuver ──
  blocks.push(async (sections) => {
    {
      const { getInboxAlerts } = await import("@/lib/inbox-agent-repo");
      const { CATEGORY_LABEL } = await import("@/lib/inbox-agent");
      const inbox = await getInboxAlerts().catch(() => null);
      if (inbox) {
        const href = "/admin/communications/courriels";
        sections.push(
          section({
            key: "courriels-agent",
            title: inbox.waitingJp.length ? "Annie : courriels urgents à décider" : "Annie : courriels de familles",
            level: inbox.waitingJp.length ? "rouge" : inbox.toApprove ? "orange" : "info",
            count: inbox.waitingJp.length + inbox.toApprove,
            emptyText: "Aucun courriel n'attend de réponse.",
            href,
            hrefLabel: "Courriels à répondre",
            items: [
              ...inbox.waitingJp.map((r) => ({ title: `${r.from_name || r.from_email} · ${r.subject ?? "(sans sujet)"}`, detail: `${CATEGORY_LABEL[r.category ?? "autre"] ?? "À vérifier"} : brouillon prêt, ${isAdmin ? "à corriger et envoyer" : "JP doit l'approuver"}.`, meta: shortDay(r.received_at), href })),
              ...(inbox.toApprove ? [{ title: `${inbox.toApprove} réponse${inbox.toApprove > 1 ? "s" : ""} préparée${inbox.toApprove > 1 ? "s" : ""} à approuver d'un clic`, detail: "Relues par l'agent : chaque fait vient de la base de connaissances.", meta: "À approuver", href }] : []),
              ...(inbox.sentAlone24h ? [{ title: `L'agent a répondu seul à ${inbox.sentAlone24h} courriel${inbox.sentAlone24h > 1 ? "s" : ""} depuis 24 h`, detail: "Le rapport montre chaque message et notre réponse.", meta: "Rapport", href: `${href}#rapport` }] : [])
            ]
          })
        );
      }
    }
  });

  // ── Courriels refusés par la boîte du destinataire (rebonds lus chaque heure dans info@) ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const bounces = await getRecentBounces(7).catch(() => []);
      const auth = bounces.filter((b) => b.kind === "authentification").length;
      sections.push(
        section({
          key: "courriels-refuses",
          title: "Courriels qui ne se sont pas rendus",
          level: bounces.length ? "rouge" : "info",
          emptyText: "Aucun courriel refusé cette semaine.",
          href: "/admin/communications",
          hrefLabel: "Messages",
          items: [
            ...(auth ? [{ title: `${auth} courriel(s) refusé(s) parce que le domaine n'est pas authentifié`, detail: "Hotmail/Outlook refuse tout ce qui part d'info@ : vérifier l'enregistrement DMARC de newvalkyria.com (Squarespace, DNS).", meta: "Urgent" }] : []),
            ...bounces.slice(0, 10).map((b) => ({ title: `${b.recipient ?? "Destinataire inconnu"} · ${b.subject ?? "(sans sujet)"}`, detail: BOUNCE_KIND_LABEL[b.kind], meta: shortDay(b.bounced_at) }))
          ]
        })
      );
    }
  });

  // ── Robot MonClubSportif : ce qui demande JP (compte, activation, erreur récente) ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const [robot, rules, { data: lastRuns }, { count: lateEmails }, { count: failedEmails }, pendingMcs] = await Promise.all([
        getRobotStatus().catch(() => null),
        getMcsRules().catch(() => null),
        db().from("audit_log").select("created_at, after").eq("action", "mcs_robot_run").gte("created_at", new Date(now - 24 * 3_600_000).toISOString()).order("created_at", { ascending: false }).limit(5),
        // Courriels programmés encore en attente plus d'une heure après leur heure : l'envoi automatique n'a pas roulé.
        db().from("scheduled_emails").select("id", { count: "exact", head: true }).eq("status", "en_attente").lt("send_at", new Date(now - 3_600_000).toISOString()),
        db().from("scheduled_emails").select("id", { count: "exact", head: true }).eq("status", "echec").gte("send_at", new Date(now - 3 * 24 * 3_600_000).toISOString()),
        // Nouvelles joueuses payées pas encore dans toutes leurs équipes MonClubSportif (vu ou ajouté par le robot).
        getPendingMcsPlayers(14).catch(() => [])
      ]);
      const errors = ((lastRuns ?? []) as any[]).flatMap((r) => (r.after?.errors ?? []) as string[]);
      if (lateEmails) errors.push(`${lateEmails} courriel(s) programmé(s) pas encore partis plus d'une heure après l'heure prévue`);
      if (failedEmails) errors.push(`${failedEmails} courriel(s) programmé(s) en échec`);
      if (pendingMcs.length) errors.push(`${pendingMcs.length} joueuse(s) payée(s) pas encore dans MonClubSportif`);
      const items = [
        ...pendingMcs.slice(0, 8).map((p) => ({ title: `${p.name} n'est pas dans MonClubSportif`, detail: `Payée le ${new Date(p.createdAt).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "America/Toronto" })}. À ajouter dans : ${p.missingTeams.join(", ")}.`, href: "/admin/monclubsportif/robot" })),
        ...(!robot ? [{ title: "Enregistrer le compte robot", detail: "Accepte l'invitation reçue à info+robot@, puis entre son courriel et son mot de passe (chiffré).", href: "/admin/monclubsportif/robot" }] : []),
        ...(robot && rules && !rules.robotActive ? [{ title: "Voir ce que le robot ferait, puis l'activer", detail: "Tant qu'il n'est pas activé, rien ne se fait tout seul dans MonClubSportif.", href: "/admin/monclubsportif/robot" }] : []),
        ...[...new Set(errors)].filter((e) => !/payée\(s\) pas encore dans MonClubSportif/.test(e)).slice(0, 5).map((e) => ({ title: "Le robot a eu un problème", detail: e, href: "/admin/monclubsportif/robot" }))
      ];
      sections.push(
        section({
          key: "monclubsportif",
          title: "Robot MonClubSportif",
          level: errors.length ? "rouge" : items.length ? "orange" : "info",
          emptyText: "Le robot tient MonClubSportif à jour tout seul.",
          href: "/admin/monclubsportif/robot",
          hrefLabel: "Robot et règles",
          items
        })
      );
    }
  });

  // ── Tâches automatiques (cron) : une tâche qui n'a pas roulé, ou Vercel qui appelle avec un mauvais secret ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const [{ data: runs }, { data: cfg }] = await Promise.all([
        db().from("cron_runs").select("name, source, ok, ran_at").gte("ran_at", new Date(now - 8 * 24 * 3_600_000).toISOString()).order("ran_at", { ascending: false }).limit(2000),
        db().from("cron_backup_config").select("created_at").eq("id", 1).maybeSingle()
      ]);
      const alerts = cronAlerts((runs ?? []) as CronRunRow[], new Date(now), (cfg?.created_at as string | undefined) ?? null);
      sections.push(
        section({
          key: "taches-automatiques",
          title: "Tâches automatiques",
          level: alerts.length ? "rouge" : "info",
          emptyText: "Toutes les tâches automatiques ont roulé à l'heure (Vercel, avec secours Supabase).",
          href: "/admin/audit",
          hrefLabel: "Journal",
          items: alerts.map((a) => ({ title: a.label, detail: a.detail }))
        })
      );
    }
  });

  // ── Agents IA de chaque jour (tâches programmées de l'app Claude, JP 16 déc. 2026) : pas tourné, rien produit, arrêté en route ──
  blocks.push(async (sections) => {
    {
      const { getDailyAgentsBoard } = await import("@/lib/agents-daily-repo");
      const board = await getDailyAgentsBoard(new Date(now)).catch(() => null);
      if (board)
        sections.push(
          section({
            key: "agents-ia",
            title: "Agents IA du jour",
            level: board.alerts.some((a) => !/sans IA/.test(a.title)) ? "orange" : "info",
            emptyText: "Chaque agent a fait sa tâche du jour.",
            href: "/admin/mandalart/agents#chaque-jour",
            hrefLabel: "Agents de chaque jour",
            items: board.alerts.map((a) => ({ title: a.title, detail: a.detail, href: a.href }))
          })
        );
    }
  });

  // ── Espaces familles : la liste des équipes lue dans MonClubSportif doit être fraîche (sinon un changement d'équipe n'y est pas) ──
  blocks.push(async (sections) => {
    {
      const { data: reads } = await db().from("mcs_teams").select("name, members_read_at, mcs_team_id, active").not("mcs_team_id", "is", null);
      const late = ((reads ?? []) as any[]).filter((t) => t.active !== false && (!t.members_read_at || now - Date.parse(t.members_read_at) > 24 * 3_600_000));
      if (late.length)
        sections.push(
          section({
            key: "espaces-familles",
            title: "Espaces des familles",
            level: "orange",
            emptyText: "Les équipes de MonClubSportif sont relues toutes les 3 heures.",
            href: "/admin/apercu",
            hrefLabel: "Voir",
            items: late.map((t) => ({ title: t.name, detail: "Équipe pas relue dans MonClubSportif depuis plus de 24 h : un changement d'équipe n'est pas encore dans l'espace des familles." }))
          })
        );
    }
  });

  // ── Contrats d'embauche non signés ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      sections.push(
        section({
          key: "contrats",
          title: "Contrats d'embauche non signés",
          level: contracts.length ? "orange" : "info",
          emptyText: "Tous les contrats envoyés sont signés.",
          href: "/admin/contrats",
          hrefLabel: "Contrats",
          items: contracts.map((k: any) => ({ title: k.employee_name, detail: k.title, meta: `Envoyé le ${shortDay(k.created_at)}` }))
        })
      );
    }
  });

  // ── Certifications des éducateurs et du personnel expirées ou qui expirent dans 30 jours (P8.2.05, AU23) — RH : admin ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const certs = await getExpiringCertifications(30).catch(() => []);
      sections.push(
        section({
          key: "certifications",
          title: "Certifications à renouveler",
          level: certs.some((c) => c.expired) ? "rouge" : certs.length ? "orange" : "info",
          emptyText: "Aucune certification n'expire dans les 30 prochains jours.",
          href: "/admin/structure#a-regler",
          hrefLabel: "Structure et recrutement",
          items: certs.map((c) => ({
            title: `${c.name} : ${c.certification}`,
            detail: c.expired ? `Expirée depuis le ${c.expiresLabel}` : c.daysLeft === 0 ? "Expire aujourd'hui" : `Expire le ${c.expiresLabel} (dans ${c.daysLeft} jour${c.daysLeft > 1 ? "s" : ""})`,
            meta: "Demander la preuve renouvelée",
            href: c.href
          }))
        })
      );
    }
  });

  // ── Mes pratiques (JP, 25 nov. 2026) : regarder la pratique, évaluer les filles du jour et faire mon rapport sur un écran ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const { getMyPracticesToReport } = await import("@/lib/admin-my-practices");
      const mine = (await getMyPracticesToReport(new Date(now)).catch(() => [])).filter((p) => p.missing.length > 0);
      sections.push(
        section({
          key: "mes-pratiques",
          title: "Mes pratiques : évaluer les filles et faire mon rapport",
          level: mine.some((p) => !p.isToday) ? "orange" : "info",
          emptyText: "Aucune pratique à évaluer aujourd'hui, aucun rapport en retard.",
          href: "/admin/coaching#mes-pratiques",
          hrefLabel: "Mes pratiques",
          items: mine.map((p) => ({
            title: `${p.isToday ? "Aujourd'hui" : shortDay(`${p.date}T12:00:00`)} ${p.start} · ${p.label}`,
            detail: p.missing.join(" · "),
            meta: p.present ? `${p.evaluated}/${p.present} évaluées` : `${p.expected} attendues`,
            href: "/admin/coaching#mes-pratiques"
          }))
        })
      );
    }
  });

  // ── Présences et rapports des éducateurs à compléter avant la paie (P8.3.05, AU20) — données RH : admin ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const missing = missingBeforePayroll(await getPayrollRows().catch(() => []), now);
      const late = missing.filter((r) => activityEndMs(String(r.activityDate).slice(0, 10), r.activityEnd) + DAY_MS <= now);
      sections.push(
        section({
          key: "presences-educateurs",
          title: "Présences des éducateurs",
          level: late.length ? "orange" : "info",
          emptyText: "Chaque éducateur a confirmé sa présence.",
          href: "/admin/entraineurs/paie",
          hrefLabel: "Paie",
          items: missing.map((r) => ({
            title: `${r.coachName} · ${shortDay(`${String(r.activityDate).slice(0, 10)}T12:00:00`)} ${r.activityStart}`,
            detail: `${holdDetail(r)} · ${r.activityLabel}`,
            meta: r.reminderSentAt ? `Relancé ${shortDay(r.reminderSentAt)}` : r.coachHasEmail ? "Relance à 24 h" : "Pas de courriel : appeler",
            href: `/admin/entraineurs/activites/${r.activityId}`
          }))
        })
      );
    }
  });

  // ── Suivi du soir (JP, 24 déc. 2026) : rapports en retard ou près de leur limite, relevé du soir manquant, paie pas couverte ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const { getEveningBoard, getEveningState } = await import("@/lib/evening-check-repo");
      const { missingRecord } = await import("@/lib/evening-check");
      const { getPayBudget } = await import("@/lib/pay-budget-repo");
      const known = await getPayrollRows().catch(() => null);
      const [board, state, budget] = await Promise.all([known ? getEveningBoard(now, known).catch(() => null) : null, getEveningState().catch(() => null), known ? getPayBudget(today, known).catch(() => null) : null]);
      const hour = Number(new Date(now).toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: TZ })) % 24;
      const last = state?.records.at(-1);
      const open = (board?.reports ?? []).filter((r) => r.state === "bientot" || r.state === "en-retard");
      const items: TodayItem[] = [
        ...(state && missingRecord(state, today, hour) ? [{ title: "La vérification d'hier soir n'a pas roulé", detail: `Dernier relevé : ${shortDay(`${last!.day}T12:00:00`)}.`, href: "/admin/entraineurs/soir" }] : []),
        ...(last?.mcsProblem ? [{ title: "MonClubSportif n'a pas été lu au dernier passage", detail: last.mcsProblem, href: "/admin/entraineurs/soir" }] : []),
        ...(budget?.shortOn ? [{ title: `Budget paie : il manque ${money(budget.shortCents)}`, detail: `L'argent mis de côté ne couvre plus la paie du ${shortDay(`${budget.shortOn}T12:00:00`)}.`, href: "/admin/entraineurs/budget" }] : []),
        ...open.map((r) => ({ title: `${r.name} · ${shortDay(`${r.date}T12:00:00`)} ${r.start}`, detail: r.state === "en-retard" ? `En retard depuis ${r.deadline}` : `À finir avant ${r.deadline}`, meta: r.missing.join(", ") || null, href: `/admin/entraineurs/activites/${r.activityId}` }))
      ];
      sections.push(
        section({
          key: "suivi-soir",
          title: "Rapports et budget paie",
          level: !board || !state || !budget || items.length ? "orange" : "info",
          emptyText: !board || !state || !budget ? "Lecture impossible en ce moment : ouvre Suivi du soir pour réessayer." : "Aucun rapport en retard, et rien à signaler dans le budget paie.",
          href: "/admin/entraineurs/soir",
          hrefLabel: "Suivi du soir",
          items
        })
      );
    }
  });

  // ── Photos à prendre aux pratiques d'aujourd'hui (filles sans photo sur leur fiche), groupe par groupe ──
  blocks.push(async (sections) => {
    {
      const todays = (await listPractices({ from: today, to: today }).catch(() => [])).filter((p) => !p.organization && p.source !== "programme");
      const { slots, regs: rosterRegs } = todays.length ? await loadRosterSources().catch(() => ({ slots: [], regs: [] })) : { slots: [], regs: [] };
      const seen = new Set<string>();
      const items: TodayItem[] = [];
      for (const p of todays) {
        const missing = rosterForActivity({ activity_date: p.date, start_time: p.start, category: p.group }, slots, rosterRegs).filter((r) => !r.photoUrl && !seen.has(r.registrationId));
        missing.forEach((r) => seen.add(r.registrationId));
        if (!missing.length) continue;
        items.push({
          title: `${p.start} · ${p.group} · ${missing.length} photo${missing.length > 1 ? "s" : ""} à prendre`,
          detail: missing.map((r) => `${r.firstName} ${r.lastName.slice(0, 1)}.`).join(", "),
          meta: p.location,
          href: "/admin/photos"
        });
      }
      sections.push(
        section({
          key: "photos",
          title: "Photos des filles à prendre aujourd'hui",
          level: items.length ? "orange" : "info",
          count: seen.size,
          emptyText: "Aucune photo à prendre aux pratiques d'aujourd'hui.",
          href: "/admin/photos",
          hrefLabel: "Photos des joueuses",
          items
        })
      );
    }
  });

  // ── Contenu : toujours 14 jours de publications prêtes d'avance (gardien de la réserve, stratégie section 14) ──
  blocks.push(async (sections) => {
    {
      const { PLAN90_END, REALIGN_FROM, RESERVE_DAYS } = await import("@/lib/content-plan-90");
      if (today >= REALIGN_FROM && today <= PLAN90_END) {
        const { getReserve } = await import("@/lib/content-agents-repo");
        const r = await getReserve(new Date(now)).catch(() => null);
        const items: TodayItem[] = [];
        if (r && r.days < RESERVE_DAYS) {
          items.push({
            title: `${r.days} jour${r.days > 1 ? "s" : ""} de publications prêts sur ${RESERVE_DAYS}`,
            detail: `${r.missing} publication${r.missing > 1 ? "s" : ""} à tourner ou monter d'ici 14 jours. Will filme d'abord ce qui sort le plus tôt :`,
            href: "/admin/contenu/agents/monteur"
          });
          for (const f of r.first.slice(0, 5)) items.push({ title: f.title, detail: f.hook ? `Crochet : ${f.hook}` : null, meta: shortDay(f.date), href: "/admin/contenu/agents/monteur" });
        }
        if (r)
          sections.push(
            section({
              key: "contenu-reserve",
              title: "Contenu : 14 jours d'avance",
              level: r.days < 3 ? "rouge" : r.days < RESERVE_DAYS ? "orange" : "info",
              count: r.days < RESERVE_DAYS ? 1 : 0,
              emptyText: `${RESERVE_DAYS} jours de publications prêts d'avance.`,
              href: "/admin/contenu/agents/monteur",
              hrefLabel: "Monteur",
              items
            })
          );
      }
    }
  });

  // ── Voix des familles : chaque idée ou commentaire reçoit une réponse ; plus de 3 jours sans réponse = rouge ──
  blocks.push(async (sections) => {
    {
      const { listIdeas } = await import("@/lib/idea-box-repo");
      const { ideaDelay } = await import("@/lib/idea-box-core");
      const open = (await listIdeas().catch(() => []))
        .map((i) => ({ i, d: ideaDelay(i) }))
        .filter(({ i, d }) => i.status === "nouvelle" || d.late)
        .sort((a, b) => Number(b.d.late) - Number(a.d.late) || b.d.days - a.d.days);
      const late = open.filter((x) => x.d.late).length;
      sections.push(
        section({
          key: "idees",
          title: late ? `Idées et commentaires sans réponse depuis 3 jours (${late})` : "Idées reçues à lire",
          level: late ? "rouge" : "info",
          emptyText: "Aucune idée en attente de réponse.",
          href: "/admin/idees",
          hrefLabel: "Voix des familles",
          items: open.map(({ i, d }) => ({
            title: i.message.length > 90 ? `${i.message.slice(0, 90)}…` : i.message,
            detail: `${i.author_name ?? "Anonyme"}${i.player_name ? ` (${i.player_name})` : ""} · ${i.source === "espace" ? "espace parent" : "site"} · ${i.owner ? `responsable : ${i.owner}` : "sans responsable"}`,
            meta: d.late ? `${d.days} jours sans réponse` : d.days ? `il y a ${d.days} jour${d.days > 1 ? "s" : ""}` : "aujourd'hui",
            href: "/admin/idees"
          }))
        })
      );
    }
  });

  // ── Sondage de fin des pratiques d'hier et d'aujourd'hui (plaisir, fatigue) : un bouton qui l'ouvre directement ──
  blocks.push(async (sections) => {
    {
      const recent = (await getRecentPracticesForSurvey().catch(() => [])).filter((p) => p.daysLeft >= -1 && p.daysLeft <= 0 && (!p.present || p.answered < p.present));
      sections.push(
        section({
          key: "sondage-fin",
          title: "Sondage de fin à remplir",
          level: "info",
          emptyText: "Le sondage de fin des pratiques d'hier et d'aujourd'hui est fait.",
          href: "/admin/sondage",
          hrefLabel: "Ouvrir le sondage",
          items: recent.map((p) => ({
            title: `${shortDay(`${p.date}T12:00:00`)} · ${p.start} · Filles ${p.group.replace(/^Filles /, "")}`,
            detail: p.present ? `${p.answered} sur ${p.present} présentes ont répondu` : `${p.expected} joueuses attendues : présences et sondage à faire`,
            href: p.activityId ? `/admin/coaching/sondage/${p.activityId}` : "/admin/sondage"
          }))
        })
      );
    }
  });

  // ── Pratiques passées pas encore déposées (diapos ou plan) : l'historique exact de chaque pratique ──
  blocks.push(async (sections) => {
    {
      const since = localDay(new Date(now - 14 * DAY_MS));
      const late = (await getPracticeHistory().catch(() => [])).filter((r) => r.date >= since && isLatePractice(r, today));
      sections.push(
        section({
          key: "pratiques-a-deposer",
          title: "Pratiques à déposer",
          level: late.length ? "orange" : "info",
          emptyText: "Les pratiques des 2 dernières semaines sont déposées.",
          href: "/admin/coaching/historique",
          hrefLabel: "Historique des pratiques",
          items: late.map((r) => ({
            title: `${shortDay(`${r.date}T12:00:00`)} · ${r.start} · Filles ${r.group}`,
            detail: "Lien des diapos ou plan de séance, puis l'analyse d'après pratique",
            href: "/admin/coaching/historique"
          }))
        })
      );
    }
  });

  // ── Pratiques à préparer (rouge ≤ 3 jours, jaune ≤ 7, vert ≤ 14) — admin et gérante ──
  blocks.push(async (sections) => {
    {
      const practices = mergeSameSlot(await listPractices().catch(() => [])).filter((p) => ["rouge", "jaune", "vert"].includes(p.readiness));
      const dot = { rouge: "🔴", jaune: "🟡", vert: "🟢" } as Record<string, string>;
      sections.push(
        section({
          key: "pratiques",
          title: "Pratiques à préparer",
          level: practices.some((p) => p.readiness === "rouge") ? "rouge" : practices.some((p) => p.readiness === "jaune") ? "orange" : "info",
          emptyText: "Toutes les pratiques des 2 prochaines semaines sont prêtes.",
          href: "/admin/pratiques",
          hrefLabel: "Pratiques",
          items: practices.map((p) => ({
            title: `${dot[p.readiness]} ${p.group}${p.organization ? ` (${p.organization})` : ""}`,
            detail: `${shortDay(`${p.date}T12:00:00`)} · ${p.start} · ${p.location}`,
            meta: p.daysLeft === 0 ? "Aujourd'hui" : `Dans ${p.daysLeft} jour${p.daysLeft > 1 ? "s" : ""}`,
            href: p.activityId ? `/admin/entraineurs/activites/${p.activityId}` : "/admin/pratiques"
          }))
        })
      );
    }
  });

  // ── Pratiques d'aujourd'hui et de demain que l'éducateur assigné n'a pas encore lues (portail, étape « Avant ») ──
  blocks.push(async (sections) => {
    {
      const soon = (await listPractices({ from: today, to: localDay(new Date(now + DAY_MS)) }).catch(() => [])).filter((p) => p.activityId && p.activityType === "Pratique");
      const reads = (await getPracticeReads(soon.map((p) => p.activityId!)).catch(() => [])).filter((r) => r.status.hasContent && !r.status.confirmed);
      const items = reads.map((r) => {
        const p = soon.find((x) => x.activityId === r.activityId)!;
        return {
          title: `${r.coachName} n'a pas lu la pratique`,
          detail: `${p.daysLeft === 0 ? "Aujourd'hui" : "Demain"} · ${p.start} · ${p.group} · ${r.status.seen}/${r.status.total} vus`,
          href: `/admin/entraineurs/activites/${r.activityId}`,
          today: p.daysLeft === 0
        };
      });
      sections.push(
        section({
          key: "pratiques-a-lire",
          title: "Pratiques pas encore lues par les éducateurs",
          level: items.some((i) => i.today) ? "orange" : "info",
          emptyText: "Les éducateurs d'aujourd'hui et de demain ont lu leur pratique.",
          href: "/admin/pratiques",
          hrefLabel: "Pratiques",
          items: items.map(({ today: _t, ...i }) => i)
        })
      );
    }
  });

  // ── Banque d'exercices : à valider par JP (2 éducateurs à 8+), à changer (note sous 8) ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const bank = await getBank().catch(() => null);
      const toDecide = (bank?.entries ?? []).filter((e) => e.bank.status === "a-valider" || e.bank.status === "a-changer");
      if (bank && bank.entries.length) {
        sections.push(
          section({
            key: "exercices",
            title: "Banque d'exercices",
            level: toDecide.length ? "orange" : "info",
            emptyText: "Aucun exercice à valider ni à changer.",
            href: "/admin/exercices",
            hrefLabel: "Banque d'exercices",
            items: toDecide.map((e) => ({
              title: e.bank.status === "a-valider" ? `Valider « ${e.title} »` : `Changer « ${e.title} »`,
              detail: e.bank.reason,
              meta: `${STATUS_LABEL[e.bank.status]} · ${fmtScore(e.bank.average)}/10`,
              href: `/admin/exercices/${e.id}`
            }))
          })
        );
      }
    }
  });

  // ── Valkyria Lab : vidéos des joueuses à regarder, routine du mois à publier, liens à envoyer ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const lab = await getLabTodayItems(today).catch(() => null);
      if (lab)
        sections.push(
          section({ key: "valkyria-lab", title: "Valkyria Lab", level: lab.level, emptyText: "Aucune vidéo à regarder ; la routine du mois est en ligne.", href: "/admin/valkyria-lab", hrefLabel: "Vidéos reçues", items: lab.items })
        );
    }
  });

  // ── Matchs joués depuis 45 jours sans score ou sans résumé (P1.8.05) : la fiche nourrit les leçons pour les pratiques ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const matchItems = await import("@/lib/match-results").then((m) => m.getMatchResultsTodayItems(today)).catch(() => []);
      if (matchItems.length)
        sections.push(
          section({
            key: "fiches-match",
            title: "Fiches de match à compléter",
            level: matchItems.some((i) => i.urgent) ? "orange" : "info",
            emptyText: "Tous les matchs joués ont leur score et leur résumé.",
            href: "/admin/matchs/resultats",
            hrefLabel: "Nos matchs",
            items: matchItems.map(({ title, detail, meta, href }) => ({ title, detail, meta, href }))
          })
        );
    }
  });

  // ── Mandalart : tâches en retard et ⭐ dues dans les 7 prochains jours ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const tasks = await getLiveTasks(today).catch(() => []);
      const overdue = tasks.filter((t) => t.overdue).sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""));
      const soon = tasks.filter((t) => isOpen(t) && !t.overdue && t.priority === "star" && t.due && t.due <= inAWeek).sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""));
      const items = [...overdue, ...soon];
      sections.push(
        section({
          key: "mandalart",
          title: "Plan 1,5 M$ : tâches à faire",
          level: overdue.length ? "rouge" : soon.length ? "orange" : "info",
          emptyText: "Aucune tâche du plan en retard ni due cette semaine.",
          href: "/admin/mandalart",
          hrefLabel: "Ce mois-ci",
          items: items.map((t) => ({
            title: `${t.priority === "star" ? "⭐ " : ""}${t.title}`,
            detail: `${t.code} · ${t.objectiveName}${t.owner ? ` · ${t.owner}` : ""}`,
            meta: t.overdue ? `En retard (${shortDay(`${t.due}T12:00:00`)})` : `Pour le ${shortDay(`${t.due}T12:00:00`)}`,
            href: `/admin/mandalart/piliers/${t.pillar.toLowerCase()}#${t.objective}`
          }))
        })
      );
    }
  });

  // ── Lieu en préparation : dernier jour pour annuler le terrain sans frais, et pas assez de familles (JP, 24 déc. 2026) ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const { getCancelAlerts } = await import("@/lib/venue-launch-repo");
      const venues = await getCancelAlerts(today).catch(() => []);
      if (venues.length) {
        sections.push(
          section({
            key: "lieux-a-annuler",
            title: "Terrains à annuler ou à remplir",
            level: "rouge",
            emptyText: "Aucun terrain à annuler.",
            href: "/admin/methode-lieux",
            hrefLabel: "Livres de lancement",
            items: venues.map((v) => ({ title: v.name, detail: v.text, href: `/admin/methode-lieux/${v.id}` }))
          })
        );
      }
    }
  });

  // ── Calculateur de lancement : début dans 14 jours ou moins, préventes sous le seuil de survie (AU11) ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const launches = await getLaunchAlerts(today).catch(() => []);
      if (launches.length) {
        sections.push(
          section({
            key: "lancements",
            title: "Lancements sous le seuil de survie",
            level: "rouge",
            emptyText: "Aucun lancement sous le seuil de survie.",
            href: "/admin/lancement",
            hrefLabel: "Calculateur de lancement",
            items: launches.map((a) => ({
              title:
                a.presales === null
                  ? `${a.name} : entrer les inscrites à ce jour`
                  : a.breakEvenCount === null
                    ? `${a.name} : le prix ne couvre jamais les coûts`
                    : `${a.name} : ${a.presales} inscrite${a.presales > 1 ? "s" : ""} sur ${a.breakEvenCount} nécessaires`,
              detail: "Remplir, reporter, fusionner avec un autre groupe ou annuler",
              meta: `Début ${shortDay(`${a.startDate}T12:00:00`)}${a.daysToStart === 0 ? " (aujourd'hui)" : ` (dans ${a.daysToStart} j)`}`,
              href: `/admin/lancement/projet?scenario=${a.scenarioId}`
            }))
          })
        );
      }
    }
  });

  // ── Arbitres : à payer, et matchs des 7 prochains jours sans arbitres ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const [toPay, soonMatches] = await Promise.all([getRefereesToPay().catch(() => []), listMatches({ from: today, to: inAWeek }).catch(() => [])]);
      const uncovered = soonMatches.filter((m) => m.bookingStatus === "paid" && m.assignments.filter((a) => a.status === "reserve").length < m.refereesNeeded);
      sections.push(
        section({
          key: "arbitres",
          title: "Arbitres",
          level: uncovered.length ? "rouge" : toPay.length ? "orange" : "info",
          emptyText: "Aucun arbitre à payer ni match de la semaine sans arbitre.",
          href: "/admin/arbitres",
          hrefLabel: "Arbitres et bilan",
          items: [
            ...uncovered.map((m) => ({
              title: `Match sans arbitre : ${dateLong(m.date)} ${m.start}`,
              detail: `${m.opponent ?? "Adversaire"} · ${m.assignments.filter((a) => a.status === "reserve").length}/${m.refereesNeeded} arbitre(s)`,
              meta: "Envoyer la liste aux arbitres",
              href: "/admin/arbitres"
            })),
            ...toPay.map((p) => ({ title: `Payer ${p.name} : ${money(p.feeCents)}`, detail: `Match du ${dateLong(p.date)} · Interac ${p.interac ?? "—"}`, meta: "Virement à faire", href: "/admin/arbitres" }))
          ]
        })
      );
    }
  });

  // ── MonClubSportif : nouveautés à importer, joueuses à retirer ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const mcs = await getMcsStatus().catch(() => null);
      if (mcs && (mcs.syncedMembers || mcs.syncedEvents)) {
        const items = [
          ...(mcs.newMembers.length ? [{ title: `${mcs.newMembers.length} nouvelle(s) inscrite(s) à importer`, detail: "Télécharger le fichier, l'importer, toucher « Importé »", href: "/admin/monclubsportif" }] : []),
          ...(mcs.newEvents.length ? [{ title: `${mcs.newEvents.length} activité(s) à importer`, detail: "Pratiques, matchs et événements à venir", href: "/admin/monclubsportif" }] : []),
          ...mcs.toRemove.map((r) => ({ title: `Retirer ${r.label}`, detail: "N'est plus inscrite", href: "/admin/monclubsportif" }))
        ];
        sections.push(section({ key: "monclubsportif", title: "MonClubSportif", level: items.length ? "orange" : "info", emptyText: "MonClubSportif est à jour.", href: "/admin/monclubsportif", hrefLabel: "À faire dans MonClubSportif", items }));
      }
    }
  });

  // ── Signes de départ (P4.7.01) : 2 pratiques manquées de suite ou fréquence en baisse → appeler la famille ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const departures = await import("@/lib/departure-signals-repo").then((m) => m.getDepartureCalls(new Date(now).toLocaleDateString("en-CA", { timeZone: "America/Toronto" }))).catch(() => []);
      sections.push(
        section({
          key: "signes-depart",
          title: "Signes de départ : familles à appeler",
          level: departures.length ? "orange" : "info",
          emptyText: "Aucune joueuse ne décroche en ce moment.",
          href: "/admin/relances",
          hrefLabel: "Relances et suivi",
          items: departures.map((d) => ({
            title: `${d.playerName} : ${d.reason}`,
            detail: `Appeler ${d.parentName ?? "la famille"}${d.parentPhone ? ` au ${d.parentPhone}` : ""} : « Comment ça va pour elle ? » Noter la réponse dans Relances et suivi.`,
            meta: d.lastPresent ? `Dernière présence ${shortDay(`${d.lastPresent}T12:00:00`)}` : "Aucune présence récente",
            href: "/admin/relances"
          }))
        })
      );
    }
  });

  // ── Sondages : familles à rappeler (note sous 7 ou demande d'appel) ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const toCall = await getFamiliesToCall().catch(() => []);
      sections.push(
        section({
          key: "sondages",
          title: "Familles à rappeler (sondages)",
          level: toCall.length ? "rouge" : "info",
          emptyText: "Aucune famille à rappeler suite aux sondages.",
          href: "/admin/sondages",
          hrefLabel: "Voix des familles",
          items: toCall.map((c) => ({
            title: c.parentName ?? "Famille",
            detail: `${c.playerNames ?? ""}${c.score !== null ? ` · note ${c.score}/10` : " · a demandé un appel"} · ${c.surveyTitle}`,
            meta: `Répondu ${shortDay(c.at)}`,
            href: `/admin/sondages/${c.surveyId}#r-${c.responseId}`
          }))
        })
      );
    }
  });

  // ── Machine d'acquisition (P3.6.10, P3.8.20) : essais à contacter ou relancer aujourd'hui (aucune demande perdue),
  blocks.push(async (sections) => {
    if (isAdmin) {
      //    et le lundi, la revue des objectifs de la semaine dernière ──
      const acqGoals = await import("@/lib/acquisition-goals-repo").then((m) => m.getAcquisitionGoalsToday(new Date(now))).catch(() => null);
      if (acqGoals) {
        sections.push(
          section({
            key: "entonnoir-essais",
            title: "Essais : familles à contacter ou relancer",
            level: acqGoals.late ? "rouge" : acqGoals.funnel.length ? "orange" : "info",
            emptyText: "Toutes les demandes d'essai ont une réponse et les relances sont à jour.",
            href: "/admin/relances/essais",
            hrefLabel: "Entonnoir des essais",
            items: acqGoals.funnel
          })
        );
        if (acqGoals.monday) {
          sections.push(
            section({
              key: "objectifs-acquisition",
              title: "Objectifs d'acquisition de la semaine",
              level: "orange",
              emptyText: "",
              href: "/admin/acquisition#objectifs",
              hrefLabel: "D'où viennent nos familles",
              items: [acqGoals.monday]
            })
          );
        }
      }
    }
  });

  // ── D'où viennent nos familles (AU05, P6.1.02) : entreprises déclarées dans les 30 derniers jours, pas encore dans
  blocks.push(async (sections) => {
    if (isAdmin) {
      //    le suivi des commanditaires, et inscriptions payées des 14 derniers jours sans source ──
      const acquisition = await import("@/lib/acquisition").then((m) => m.getAcquisitionToday(new Date(now))).catch(() => null);
      if (acquisition?.items.length) {
        sections.push(
          section({
            key: "acquisition",
            title: "Commandites possibles et sources à compléter",
            level: acquisition.businesses ? "orange" : "info",
            emptyText: "Aucune entreprise à approcher, toutes les nouvelles familles ont une source.",
            href: "/admin/acquisition",
            hrefLabel: "D'où viennent nos familles",
            items: acquisition.items
          })
        );
      }
    }
  });

  // ── Contrôle des dépenses (P7.6, AU10) : contrats à 90 jours de l'échéance (60 pour une commandite), matériel à remplacer ──
  blocks.push(async (sections) => {
    if (isAdmin) {
      const [{ contractTodayItems, getContractAlerts }, { getInventoryAlerts, inventoryTodayItems }] = await Promise.all([import("@/lib/contracts-registry"), import("@/lib/inventory-repo")]);
      const [contractAlerts, gear] = await Promise.all([getContractAlerts(today).catch(() => []), getInventoryAlerts(today).catch(() => null)]);
      sections.push(
        section({
          key: "contrats-echeances",
          title: "Échéances des contrats",
          level: contractAlerts.some((c) => c.state === "echu" || (c.daysLeft ?? 99) <= 30) ? "rouge" : contractAlerts.length ? "orange" : "info",
          emptyText: "Aucun contrat n'arrive à échéance dans les 90 prochains jours.",
          href: "/admin/registre-contrats",
          hrefLabel: "Échéances des contrats",
          items: contractTodayItems(contractAlerts)
        })
      );
      if (gear && gear.itemCount > 0) {
        sections.push(
          section({
            key: "materiel",
            title: "Matériel à remplacer",
            level: gear.dueNow.length ? "orange" : "info",
            emptyText: "Aucun matériel à remplacer maintenant.",
            href: "/admin/inventaire",
            hrefLabel: "Inventaire du matériel",
            items: inventoryTodayItems(gear.dueNow)
          })
        );
      }
    }
  });

  // ── Tâches confiées (espace JP) : à JP, celles en retard et celles terminées depuis 2 jours ; à la gérante, les siennes ──
  blocks.push(async (sections) => {
    {
      const { listTeamTasks } = await import("@/lib/team-tasks-repo");
      const tasks = await listTeamTasks().catch(() => []);
      const open = (t: { status: string }) => t.status === "a_faire" || t.status === "en_cours";
      if (isAdmin) {
        const late = tasks.filter((t) => t.assignee !== "JP" && open(t) && t.due && t.due < today);
        const done = tasks.filter((t) => t.assignee !== "JP" && t.status === "fait" && t.done_at && now - Date.parse(t.done_at) <= 2 * DAY_MS);
        const items: TodayItem[] = [
          ...late.map((t) => ({ title: `${t.assignee} : ${t.title}`, detail: t.seen_at ? (t.status === "en_cours" ? "S'en occupe, pas terminée" : "Vue, pas commencée") : "Pas encore ouverte", meta: `En retard · prévue ${shortDay(`${t.due}T12:00:00Z`)}`, href: "/admin/moi/confiees" })),
          ...done.map((t) => ({ title: `Fait par ${t.assignee} : ${t.title}`, detail: t.done_note, meta: dayTime(t.done_at!), href: "/admin/moi/confiees" }))
        ];
        // Mes tâches (demande de JP, 15 nov. 2026 : tout ce qu'il demande et qui reste à faire doit être ici) :
        // en retard, du jour et de la semaine, avec celles sans date.
        const limit = new Date(Date.parse(`${today}T12:00:00Z`) + 7 * DAY_MS).toISOString().slice(0, 10);
        const mine = tasks
          .filter((t) => t.assignee === "JP" && open(t) && !t.mandalart_code && (!t.due || t.due <= limit))
          .sort((x, y) => (x.due ?? "9999").localeCompare(y.due ?? "9999"));
        if (mine.length)
          sections.push(
            section({
              key: "mes-taches-jp",
              title: "Mes tâches",
              level: mine.some((t) => t.due && t.due < today) ? "rouge" : mine.some((t) => t.due && t.due <= today) ? "orange" : "info",
              emptyText: "Rien à faire cette semaine.",
              href: "/admin/moi",
              hrefLabel: "Ma journée",
              items: mine.map((t) => ({ title: t.title, detail: t.details, meta: t.due ? `${t.due < today ? "En retard · " : t.due === today ? "Aujourd'hui · " : ""}pour ${shortDay(`${t.due}T12:00:00Z`)}` : "Sans date", href: "/admin/moi" }))
            })
          );
        if (items.length)
          sections.push(section({ key: "taches-confiees", title: "Tâches confiées", level: late.length ? "orange" : "info", emptyText: "Rien en retard.", href: "/admin/moi/confiees", hrefLabel: "Tâches confiées", items }));
      } else {
        const mine = tasks.filter((t) => /christine/i.test(t.assignee) && open(t) && t.token).sort((x, y) => (x.due ?? "9999").localeCompare(y.due ?? "9999"));
        sections.push(
          section({
            key: "mes-taches",
            title: "Mes suivis",
            level: mine.some((t) => t.due && t.due <= today) ? "orange" : "info",
            emptyText: "Aucun suivi en attente.",
            href: "/admin/suivis",
            hrefLabel: "Mes suivis",
            items: mine.map((t) => ({ title: t.title, detail: t.details, meta: t.due ? `${t.due < today ? "En retard · " : ""}pour ${shortDay(`${t.due}T12:00:00Z`)}` : null, href: "/admin/suivis" }))
          })
        );
      }
    }
  });

  return runBlocks(blocks);
}

interface UnpaidInstallment {
  player: string;
  program: string;
  amountCents: number;
  /** Date d'échéance (AAAA-MM-JJ, colonne date). */
  dueDay: string;
  /** Aucune carte enregistrée sur le plan : le prélèvement automatique sautera ce versement. */
  noCard: boolean;
}

/** Versements non payés des trois plans de paiement (filles, programmes garçons, Sport-Études). */
async function loadUnpaidInstallments(): Promise<UnpaidInstallment[]> {
  const kinds = [
    { prefix: "registration", regTable: "registrations", program: "Filles" },
    { prefix: "session_program", regTable: "session_program_registrations", program: "Programme garçons" },
    { prefix: "sport_etudes", regTable: "sport_etudes_registrations", program: "Sport-Études" }
  ];
  const out = await Promise.all(
    kinds.map(async (k) => {
      const inst = await rows(db().from(`${k.prefix}_payment_plan_installments`).select("plan_id, amount_cents, due_date, status").not("status", "in", "(paid,cancelled)"));
      if (!inst.length) return [];
      const plans = await rows(db().from(`${k.prefix}_payment_plans`).select("id, registration_id, stripe_payment_method_id").in("id", [...new Set(inst.map((i: any) => i.plan_id))]));
      const regs = await rows(db().from(k.regTable).select("id, player_first_name, player_last_name, status").in("id", [...new Set(plans.map((p: any) => p.registration_id))]));
      const regByPlan = new Map(plans.map((p: any) => [p.id, regs.find((r: any) => r.id === p.registration_id)]));
      const cardByPlan = new Map(plans.map((p: any) => [p.id, Boolean(p.stripe_payment_method_id)]));
      return inst
        .filter((i: any) => i.due_date && regByPlan.get(i.plan_id)?.status !== "cancelled")
        .map((i: any) => ({
          player: fullName(regByPlan.get(i.plan_id) ?? {}),
          program: k.program,
          amountCents: i.amount_cents ?? 0,
          dueDay: String(i.due_date).slice(0, 10),
          noCard: !cardByPlan.get(i.plan_id)
        }));
    })
  );
  return out.flat().sort((a, b) => a.dueDay.localeCompare(b.dueDay));
}

/** Vérifie dans Stripe qu'un paiement annulé a réellement été encaissé et pas encore remboursé. */
/** État Stripe d'un paiement d'inscription annulée, gardé 15 minutes : « Aujourd'hui » n'interroge plus Stripe pour
 *  chaque annulation à chaque chargement (c'était le plus lent de la page). */
const refundStateCache = new Map<string, { at: number; value: { pending: boolean; amountCents?: number; note?: string } }>();
const REFUND_CACHE_MS = 15 * 60 * 1000;

async function stripeRefundState(paymentIntentId: string): Promise<{ pending: boolean; amountCents?: number; note?: string }> {
  const hit = refundStateCache.get(paymentIntentId);
  if (hit && Date.now() - hit.at < REFUND_CACHE_MS) return hit.value;
  const value = await stripeRefundStateLive(paymentIntentId);
  // Une erreur Stripe n'est pas gardée : on réessaie au prochain chargement.
  if (!value.note?.startsWith("Vérification Stripe impossible")) refundStateCache.set(paymentIntentId, { at: Date.now(), value });
  return value;
}

async function stripeRefundStateLive(paymentIntentId: string): Promise<{ pending: boolean; amountCents?: number; note?: string }> {
  try {
    const intent = await getStripeClient().paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge"] });
    if (intent.status !== "succeeded") return { pending: false };
    const charge = intent.latest_charge && typeof intent.latest_charge === "object" ? intent.latest_charge : null;
    if (charge && charge.amount_refunded > 0) return { pending: false };
    return { pending: true, amountCents: intent.amount_received, note: "Aucun remboursement dans Stripe" };
  } catch {
    return { pending: true, note: "Vérification Stripe impossible : à confirmer" };
  }
}

const DAYS_FR = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/** Pour chaque commande : la joueuse (liée à la commande, sinon trouvée par le courriel du parent) et sa prochaine
 *  pratique selon l'horaire de son groupe, pour savoir quand remettre les articles. */
async function nextPracticeForOrders(orders: any[], today: string): Promise<Map<string, { player: string; when: string }>> {
  const out = new Map<string, { player: string; when: string }>();
  if (!orders.length) return out;
  const ids = orders.map((o) => o.registration_id).filter(Boolean);
  const emails = orders.filter((o) => !o.registration_id && o.customer_email).map((o) => String(o.customer_email).trim().toLowerCase());
  const select = "id, parent_email, player_first_name, player_last_name, status, is_trial, created_at, slot:time_slot_templates(day, start_time)";
  const [byId, byEmail] = await Promise.all([
    ids.length ? rows(db().from("registrations").select(select).in("id", ids)) : Promise.resolve([]),
    emails.length ? rows(db().from("registrations").select(select).eq("status", "paid").eq("is_trial", false).order("created_at", { ascending: false })) : Promise.resolve([])
  ]);
  for (const o of orders) {
    const r: any = o.registration_id ? byId.find((x: any) => x.id === o.registration_id) : byEmail.find((x: any) => String(x.parent_email ?? "").trim().toLowerCase() === String(o.customer_email ?? "").trim().toLowerCase());
    if (!r) continue;
    const dow = DAYS_FR.indexOf(String(r.slot?.day ?? "").toLowerCase());
    let when = "";
    if (dow >= 0) {
      const base = new Date(`${today}T12:00:00Z`);
      const start = String(r.slot?.start_time ?? "23:59").slice(0, 5);
      const nowHm = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
      // Déjà commencée aujourd'hui : on vise la semaine suivante.
      const delta = ((dow - base.getUTCDay() + 7) % 7) || (nowHm >= start ? 7 : 0);
      const d = new Date(base.getTime() + delta * 86_400_000).toISOString().slice(0, 10);
      when = `${delta === 0 ? "aujourd'hui" : `du ${shortDay(`${d}T12:00:00`)}`}${r.slot?.start_time ? ` à ${String(r.slot.start_time).slice(0, 5).replace(":", " h ")}` : ""}`;
    }
    out.set(o.id, { player: fullName(r), when: when || "suivante" });
  }
  return out;
}
