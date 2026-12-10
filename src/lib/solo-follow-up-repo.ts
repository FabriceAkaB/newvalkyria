import { CLUB_ID } from "@/lib/club";
import { SOLO_PROMISE } from "@/lib/delivery-core";
import { PROGRAMS, type ProgramCode } from "@/lib/season-2027";
import { isPersonSoloSession, soloSummary, type SoloPersonInput, type SoloSession, type SoloSummary } from "@/lib/solo-follow-up";
import { normName } from "@/lib/stripe-orphan-match";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

function db() {
  return getSupabaseAdminClient() as any;
}

/** Personnes ajoutées à la main (programme solo pas encore dans le site, ex. Elias, payé en partie) :
 *  `app_settings` « suivi_solo_manuel », JSON [{ name, program, promised, paidCents, totalCents, note }]. */
export const SOLO_MANUAL_KEY = "suivi_solo_manuel";

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const key = (first: string | null, last: string | null) => normName(`${first ?? ""} ${last ?? ""}`);

export async function getSoloFollowUp(): Promise<SoloSummary & { teamName: string | null }> {
  const { data: teams } = await db().from("mcs_teams").select("id, name").eq("club_id", CLUB_ID).ilike("name", "%solo%").eq("active", true);
  const teamIds = ((teams ?? []) as any[]).map((t) => t.id);
  const [{ data: members }, { data: evs }, { data: dels }, { data: regs }, { data: sprs }, { data: progs }, { data: dates }, { data: manual }] = await Promise.all([
    teamIds.length ? db().from("mcs_team_members").select("team_id, mcs_name, player_key, section, event_ids").in("team_id", teamIds).eq("section", "joueuse") : { data: [] },
    teamIds.length ? db().from("mcs_events").select("team_id, key, event_date, title").in("team_id", teamIds) : { data: [] },
    teamIds.length ? db().from("delivery_events").select("mcs_event_id, title, event_date, cancelled, removed_at").in("team_id", teamIds) : { data: [] },
    db().from("registrations").select("player_first_name, player_last_name, program_id, status").in("program_id", ["SV", "SVA"]).eq("status", "paid"),
    db().from("session_program_registrations").select("program_slug, player_first_name, player_last_name, status, price_cents, total_due_cents").like("program_slug", "solo%").eq("status", "paid"),
    db().from("session_programs").select("slug, name, practices_count").like("slug", "solo%"),
    db().from("session_program_dates").select("program_slug, session_date, start_time").like("program_slug", "solo%"),
    db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", SOLO_MANUAL_KEY).maybeSingle()
  ]);

  const cancelled = new Set(((dels ?? []) as any[]).filter((d) => d.cancelled || d.removed_at).map((d) => String(d.mcs_event_id)));
  const eventById = new Map<string, { date: string | null; title: string }>();
  for (const e of (evs ?? []) as any[]) {
    const id = String(e.key ?? "").match(/event-(\d+)@/)?.[1];
    if (id) eventById.set(id, { date: e.event_date ? String(e.event_date).slice(0, 10) : null, title: String(e.title ?? "").replace(/^Event\s+[^-]+-\s*/, "") });
  }
  // Le relevé de la saison (passé compris) complète le calendrier iCal, qui ne garde que les semaines proches.
  for (const d of (dels ?? []) as any[]) {
    const id = String(d.mcs_event_id);
    if (!eventById.has(id) && d.title) eventById.set(id, { date: d.event_date ? String(d.event_date).slice(0, 10) : null, title: String(d.title) });
  }
  const mcsSessions = new Map<string, SoloSession[]>();
  for (const m of (members ?? []) as any[]) {
    const first = String(m.mcs_name ?? "").split(/\s+/)[0] ?? "";
    const list = ((m.event_ids ?? []) as string[])
      .map((id) => ({ id: String(id), ev: eventById.get(String(id)) }))
      .filter((x) => x.ev && isPersonSoloSession(x.ev.title, first))
      .map((x) => ({ date: x.ev!.date, title: x.ev!.title, cancelled: cancelled.has(x.id) }));
    mcsSessions.set(normName(m.mcs_name), list);
  }

  const people = new Map<string, SoloPersonInput>();
  for (const r of (regs ?? []) as any[]) {
    const k = key(r.player_first_name, r.player_last_name);
    const price = Math.round((PROGRAMS[r.program_id as ProgramCode]?.price ?? 0) * 100);
    people.set(k, { name: `${String(r.player_first_name).trim()} ${String(r.player_last_name).trim()}`, program: `${PROGRAMS[r.program_id as ProgramCode]?.name ?? r.program_id} (${SOLO_PROMISE[r.program_id] ?? 5} séances solo dans la saison)`, promised: SOLO_PROMISE[r.program_id] ?? 5, sessions: [], paidCents: price, totalCents: price });
  }
  for (const r of (sprs ?? []) as any[]) {
    const k = key(r.player_first_name, r.player_last_name);
    const prog = ((progs ?? []) as any[]).find((p) => p.slug === r.program_slug);
    const own = ((dates ?? []) as any[]).filter((d) => d.program_slug === r.program_slug).map((d) => ({ date: String(d.session_date).slice(0, 10), title: prog?.name ?? r.program_slug, cancelled: false }));
    const paid = r.price_cents ?? 0;
    people.set(k, { name: `${String(r.player_first_name).trim()} ${String(r.player_last_name).trim()}`, program: prog?.name ?? r.program_slug, promised: prog?.practices_count ?? own.length, sessions: own, paidCents: paid, totalCents: r.total_due_cents ?? paid });
  }
  let manualRows: any[] = [];
  try {
    manualRows = manual?.value ? JSON.parse(manual.value) : [];
  } catch {
    manualRows = [];
  }
  for (const m of manualRows) {
    const k = normName(m.name);
    people.set(k, { name: m.name, program: m.program ?? "Programme solo", promised: m.promised ?? null, sessions: [], paidCents: m.paidCents ?? 0, totalCents: m.totalCents ?? null, note: m.note ?? null });
  }
  // Une joueuse de l'équipe solo de MonClubSportif sans achat retrouvé : elle apparaît quand même (à préciser).
  for (const [k, list] of mcsSessions) {
    if (!people.has(k) && list.length) {
      const m = ((members ?? []) as any[]).find((x) => normName(x.mcs_name) === k);
      people.set(k, { name: m?.mcs_name ?? k, program: "Dans l'équipe solo de MonClubSportif (achat à retrouver)", promised: null, sessions: [], paidCents: 0, totalCents: null });
    }
  }
  // Les dates de MonClubSportif font foi quand il y en a (JP place les dates lui-même).
  for (const [k, p] of people) {
    const fromMcs = mcsSessions.get(k);
    if (fromMcs?.length) p.sessions = fromMcs;
  }
  return { ...soloSummary([...people.values()], today()), teamName: ((teams ?? []) as any[])[0]?.name ?? null };
}
