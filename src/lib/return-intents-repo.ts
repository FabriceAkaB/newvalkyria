import "server-only";

import { CLUB_ID } from "@/lib/club";
import { PROJECTS_2027, PROJECT_CHECKLIST_ID, projectOption, type Project } from "@/lib/project-pipeline";
import {
  buildDemand,
  byProgram,
  checkedIn,
  FAMILY_CHILDREN_ID,
  FAMILY_SOCCER_ID,
  familyPortrait,
  girlIntents,
  interestWithDates,
  NOTED_KEY,
  notedSignals,
  readNoted,
  referralFamilies,
  RETURN_QUESTION_ID,
  returnSignal,
  splitNames,
  summerSignal,
  type DemandPopulationGirl,
  type DemandSignal,
  type FamilyPortrait,
  type GirlIntent,
  type NotedStatus,
  type ProgramIntent,
  type ProjectDemand,
  type ReferralFamily,
  type ReferralSignal
} from "@/lib/return-intents";
import { getActiveSeasonId } from "@/lib/season-admin-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export interface ReturnOverview {
  seasonId: string | null;
  girls: GirlIntent[];
  programs: ProgramIntent[];
  totals: { oui: number; peutEtre: number; non: number; sansReponse: number; promisedCents: number; likelyCents: number };
}

/** Les filles payées de la saison active et ce que leur famille a répondu à « Comptez-vous la réinscrire ? » dans les
 *  sondages des bulletins (mi-saison puis fin de saison : la plus récente compte). */
export async function getReturnOverview(): Promise<ReturnOverview> {
  const db = getSupabaseAdminClient() as any;
  const seasonId = await getActiveSeasonId();
  const empty = { seasonId, girls: [], programs: [], totals: { oui: 0, peutEtre: 0, non: 0, sansReponse: 0, promisedCents: 0, likelyCents: 0 } };
  if (!seasonId) return empty;
  const [{ data: regs }, { data: programs }, { data: surveys }] = await Promise.all([
    db.from("registrations").select("player_first_name, player_last_name, parent_email, program_id").eq("season_id", seasonId).eq("status", "paid"),
    db.from("programs").select("id, name, price_cents").eq("season_id", seasonId),
    db.from("surveys").select("id").eq("kind", "bulletin")
  ]);
  const prog = new Map<string, any>(((programs ?? []) as any[]).map((p) => [p.id, p]));
  const ids = ((surveys ?? []) as any[]).map((s) => s.id);
  const { data: resp } = ids.length
    ? await db.from("survey_responses").select("answers, created_at, invite:survey_invites(parent_email, player_names)").in("survey_id", ids)
    : { data: [] };
  const seen = new Set<string>();
  const girls = ((regs ?? []) as any[])
    .map((r) => ({
      name: [r.player_first_name, r.player_last_name].map((s: any) => String(s ?? "").trim()).filter(Boolean).join(" "),
      parentEmail: String(r.parent_email ?? ""),
      program: prog.get(r.program_id)?.name ?? r.program_id ?? "Sans programme",
      priceCents: Number(prog.get(r.program_id)?.price_cents ?? 0)
    }))
    .filter((g) => {
      const k = g.name.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  const responses = ((resp ?? []) as any[])
    .filter((r) => r.invite?.parent_email)
    .map((r) => ({ parentEmail: r.invite.parent_email, playerNames: r.invite.player_names ?? null, answer: r.answers?.[RETURN_QUESTION_ID], at: r.created_at }));
  const list = girlIntents(responses, girls);
  const per = byProgram(list);
  const totals = per.reduce(
    (t, p) => ({ oui: t.oui + p.oui, peutEtre: t.peutEtre + p.peutEtre, non: t.non + p.non, sansReponse: t.sansReponse + p.sansReponse, promisedCents: t.promisedCents + p.promisedCents, likelyCents: t.likelyCents + p.likelyCents }),
    empty.totals
  );
  return { seasonId, girls: list, programs: per, totals };
}

/** Portrait des familles membres : réponses des sondages des bulletins (la plus récente de chaque famille). */
export async function getFamilyPortrait(): Promise<FamilyPortrait> {
  const db = getSupabaseAdminClient() as any;
  const { data: surveys } = await db.from("surveys").select("id").eq("kind", "bulletin");
  const ids = ((surveys ?? []) as any[]).map((s) => s.id);
  const { data: resp } = ids.length
    ? await db.from("survey_responses").select("answers, created_at, invite:survey_invites(parent_email)").in("survey_id", ids)
    : { data: [] };
  return familyPortrait(
    ((resp ?? []) as any[])
      .filter((r) => r.invite?.parent_email)
      .map((r) => ({ parentEmail: r.invite.parent_email, children: r.answers?.[FAMILY_CHILDREN_ID], soccer: r.answers?.[FAMILY_SOCCER_ID], at: r.created_at }))
  );
}

/* ── Clientes déjà là, projet par projet (JP, 16 déc. 2026) ── */

export interface DemandOverview {
  projects: ProjectDemand[];
  referral: ReferralFamily[];
  /** Familles qui ont répondu au sondage du bulletin, sur celles qui l'ont reçu. */
  bulletin: { responded: number; invited: number };
}

/** Prix de la grille d'offres (brouillon de JP, docs/strategie/offres-ete-2027-hiver-2028.md) tant que la fiche n'a pas de prix. */
const DRAFT_PRICE: Record<string, { cents: number; note: string }> = {
  "valkyria-ete-2027": { cents: 54_900, note: "549 $ : prix des réinscriptions avant le 31 mars, grille d'offres (brouillon)" },
  "camp-ete-2027": { cents: 30_900, note: "309 $ : une semaine au prix des membres, grille d'offres (brouillon)" }
};

const SLOT_WORD: Record<string, string> = {
  "valkyria-ete-2027": "Plage",
  "saison-2027-2028": "Groupe de cette saison",
  "tournoi-av-ontario": "Date",
  "voyage-2028": "Période"
};

type Signal = { bucket: DemandSignal["bucket"]; slots: string[] } | null;

/** Les filles et familles rangées par projet, d'après toutes les réponses des sondages déjà en base. Lecture seule. */
export async function getDemandOverview(): Promise<DemandOverview> {
  const db = getSupabaseAdminClient() as any;
  const seasonId = await getActiveSeasonId();
  const [{ data: regs }, { data: programs }, { data: surveys }, { data: scenarios }, noted] = await Promise.all([
    seasonId
      ? db.from("registrations").select("player_first_name, player_last_name, parent_email, program_id").eq("season_id", seasonId).eq("status", "paid")
      : Promise.resolve({ data: [] }),
    seasonId ? db.from("programs").select("id, name, price_cents").eq("season_id", seasonId) : Promise.resolve({ data: [] }),
    db.from("surveys").select("id, kind, title, questions").in("kind", ["bulletin", "interet"]),
    db.from("launch_scenarios").select("name, project_key, inputs").eq("club_id", CLUB_ID).not("project_key", "is", null),
    getNoted()
  ]);
  const prog = new Map<string, any>(((programs ?? []) as any[]).map((p) => [p.id, p]));
  const season: DemandPopulationGirl[] = ((regs ?? []) as any[]).map((r) => ({
    name: [r.player_first_name, r.player_last_name].map((x: any) => String(x ?? "").trim()).filter(Boolean).join(" "),
    familyKey: String(r.parent_email ?? "").toLowerCase(),
    program: prog.get(r.program_id)?.name ?? null,
    priceCents: Number(prog.get(r.program_id)?.price_cents ?? 0) || null
  }));

  const all = (surveys ?? []) as any[];
  const has = (sv: any, id: string) => (sv.questions ?? []).some((q: any) => q.id === id);
  const bulletinIds = all.filter((sv) => sv.kind === "bulletin").map((sv) => sv.id);
  const checklist = all.filter((sv) => sv.kind === "interet" && has(sv, PROJECT_CHECKLIST_ID));
  const tournament = all.filter((sv) => sv.kind === "interet" && has(sv, "tournoi-av-ontario"));
  const voyage = all.filter((sv) => sv.kind === "interet" && /voyage/i.test(String(sv.title ?? "")) && has(sv, "interet"));
  const ids = [...new Set([...bulletinIds, ...checklist, ...tournament, ...voyage].map((x: any) => (typeof x === "string" ? x : x.id)))];
  const [{ data: resp }, { data: invites }] = ids.length
    ? await Promise.all([
        db.from("survey_responses").select("survey_id, answers, created_at, invite:survey_invites(parent_email, player_names, segment)").in("survey_id", ids),
        db.from("survey_invites").select("survey_id, parent_email, player_names, segment, responded_at").in("survey_id", ids)
      ])
    : [{ data: [] }, { data: [] }];
  const responses = ((resp ?? []) as any[]).filter((r) => r.invite?.parent_email);
  const inv = (invites ?? []) as any[];
  const invitees = (surveyIds: string[], segment?: string): DemandPopulationGirl[] =>
    inv
      .filter((i) => surveyIds.includes(i.survey_id) && (!segment || String(i.segment ?? "").includes(segment)))
      .flatMap((i) => splitNames(i.player_names).map((name) => ({ name, familyKey: String(i.parent_email ?? "").toLowerCase() })));

  const signalsFrom = (surveyIds: string[], source: string, read: (answers: Record<string, unknown>, segment: string) => Signal): DemandSignal[] =>
    responses
      .filter((r) => surveyIds.includes(r.survey_id))
      .flatMap((r) => {
        const s = read(r.answers ?? {}, String(r.invite.segment ?? ""));
        return s ? [{ familyKey: String(r.invite.parent_email).toLowerCase(), playerNames: r.invite.player_names ?? null, bucket: s.bucket, slots: s.slots, at: r.created_at, source }] : [];
      });

  const checklistIds = checklist.map((sv) => sv.id);
  const offered = (p: Project) => checklist.some((sv) => (sv.questions ?? []).some((q: any) => q.id === PROJECT_CHECKLIST_ID && (q.options ?? []).includes(projectOption(p))));
  const fromChecklist = (p: Project, uncheckedIsNo = true) =>
    offered(p)
      ? signalsFrom(checklistIds, "Nos projets 2027", (a, segment) => {
          if (p.segment && !segment.includes(p.segment)) return null;
          const s = checkedIn(a[PROJECT_CHECKLIST_ID], projectOption(p));
          return s && s.bucket === "non" && !uncheckedIsNo ? null : s;
        })
      : [];
  const fromBulletin = (read: (a: Record<string, unknown>) => Signal) => signalsFrom(bulletinIds, "Sondage du bulletin", read);

  const sources: Record<string, { signals: DemandSignal[]; population: DemandPopulationGirl[]; from: string[] }> = {};
  for (const p of PROJECTS_2027) {
    if (p.dropped) continue;
    if (p.key === "valkyria-ete-2027") {
      sources[p.key] = { signals: fromBulletin(summerSignal), population: season, from: ["Sondage du bulletin (plage d'été et réinscription)"] };
    } else if (p.key === "saison-2027-2028") {
      // « Continuer » pas cochée dans la liste n'est pas un non : seule la question du bulletin peut le dire.
      sources[p.key] = { signals: [...fromChecklist(p, false), ...fromBulletin(returnSignal)], population: season, from: ["Sondage du bulletin (réinscription)", "Nos projets 2027"] };
    } else if (p.key === "tournoi-av-ontario") {
      const t = tournament.map((sv) => sv.id);
      sources[p.key] = { signals: signalsFrom(t, "Sondage des tournois", (a) => interestWithDates(a["tournoi-av-ontario"], a.tournois)), population: invitees(t), from: ["Sondage des tournois à Mississauga"] };
    } else if (p.key === "voyage-2028") {
      const v = voyage.map((sv) => sv.id);
      sources[p.key] = {
        signals: [...signalsFrom(v, "Sondage du voyage", (a) => interestWithDates(a.interet, a.dates)), ...fromBulletin((a) => checkedIn(a.projets, "Voyage 2028"))],
        population: invitees(v),
        from: ["Sondages du voyage 2028", "Sondage du bulletin"]
      };
    } else if (!p.ownSurvey) {
      const extra = p.key === "camp-ete-2027" ? fromBulletin((a) => checkedIn(a.projets, "Camp de jour d'été")) : [];
      sources[p.key] = {
        signals: [...fromChecklist(p), ...extra],
        population: [...(p.segment ? [] : season), ...invitees(checklistIds, p.segment)],
        from: extra.length ? ["Nos projets 2027", "Sondage du bulletin"] : ["Nos projets 2027"]
      };
    }
  }

  const scen = (scenarios ?? []) as any[];
  const projects = PROJECTS_2027.filter((p) => sources[p.key]).map((p) => {
    const fiche = scen.find((x) => x.project_key === p.key && Number(x.inputs?.priceCents) > 0);
    const draft = DRAFT_PRICE[p.key];
    const price = fiche
      ? { cents: Number(fiche.inputs.priceCents), note: `prix de la fiche « ${fiche.name} »` }
      : draft
        ? draft
        : p.key === "saison-2027-2028"
          ? { cents: null, note: "prix de cette saison de chaque fille" }
          : { cents: null, note: "prix à mettre dans la fiche du projet" };
    const src = sources[p.key];
    return buildDemand(
      { key: p.key, label: p.label, when: p.when, slotWord: SLOT_WORD[p.key] ?? "Plage", sources: src.from, priceCents: price.cents, priceNote: price.note, slotFromProgram: p.key === "saison-2027-2028" },
      [...src.signals, ...notedSignals(noted, p.key)],
      // Seule la réinscription reprend le prix de cette saison de chaque fille ; ailleurs, le prix du projet ou rien.
      p.key === "saison-2027-2028" ? src.population : src.population.map(({ name, familyKey }) => ({ name, familyKey }))
    );
  });
  const summer = projects.find((d) => d.key === "valkyria-ete-2027") ?? null;
  const referral = referralFamilies(
    responses.filter((r) => bulletinIds.includes(r.survey_id)).map((r): ReferralSignal => ({ familyKey: String(r.invite.parent_email).toLowerCase(), playerNames: r.invite.player_names ?? null, answer: r.answers?.parrainage_ete, at: r.created_at })),
    summer
  );
  const bInv = inv.filter((i) => bulletinIds.includes(i.survey_id));
  return {
    projects: projects.sort((a, b) => b.expected - a.expected || b.girls.sure - a.girls.sure),
    referral,
    bulletin: { responded: new Set(bInv.filter((i) => i.responded_at).map((i) => String(i.parent_email).toLowerCase())).size, invited: new Set(bInv.map((i) => String(i.parent_email).toLowerCase())).size }
  };
}

export async function getNoted(): Promise<NotedStatus[]> {
  const db = getSupabaseAdminClient() as any;
  const { data, error } = await db.from("app_settings").select("value").eq("key", NOTED_KEY).maybeSingle();
  if (error) throw new Error(error.message);
  return readNoted(data?.value ?? null);
}

/** Ce que la famille a dit de vive voix ; `bucket` null = on revient à la réponse du sondage. */
export async function noteStatus(project: string, girl: { key: string; name: string; familyKey: string }, bucket: NotedStatus["bucket"] | null): Promise<void> {
  const rest = (await getNoted()).filter((x) => !(x.project === project && x.key === girl.key));
  const next = bucket ? [...rest, { project, ...girl, bucket, at: new Date().toISOString() }] : rest;
  const { error } = await (getSupabaseAdminClient() as any).from("app_settings").upsert({ club_id: CLUB_ID, key: NOTED_KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}
