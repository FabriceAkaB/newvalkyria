/** Le suivi et le contexte des agents de chaque jour (JP, 16 déc. 2026). Lit ce que chaque agent a produit (scripts,
 *  contacts, leçon, veille, revue), ses passages notés par `scripts/agents/run.sh`, et bâtit le brief complet que
 *  chaque agent lit avant de travailler : contrainte n°1, priorités de JP, avatar, calendrier du contenu, Mandalart. */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { AGENT_HARD_RULES, JP_PRIORITIES, SCHEDULED_AGENTS, scheduledAgentOf, type ScheduledAgent } from "@/lib/agents-blueprint";
import { agentAlerts, agentDayState, localClock, type AgentDayState, type Production, type TaskPass } from "@/lib/agents-daily";
import { CLUB_ID } from "@/lib/club";
import { addDays } from "@/lib/content-machine";
import { getMachineSettings, readJson, writeJson } from "@/lib/content-machine-repo";
import { PLAN } from "@/lib/mandalart-plan";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

const PASSES_KEY = "agents_taches_passages";
const KEEP_PASSES = 30;

function db() {
  return getSupabaseAdminClient() as any;
}

/* ── Les passages (écrits par la tâche de l'app Claude) ──────────────── */

export async function getTaskPasses(): Promise<Record<string, TaskPass[]>> {
  return (await readJson<Record<string, TaskPass[]>>(PASSES_KEY))?.value ?? {};
}

/** Note un passage : « debut » quand l'agent a lu son contexte, « fin » quand il a rangé sa production (ou a échoué). */
export async function recordTaskPass(taskId: string, pass: { step: TaskPass["step"]; ok: boolean; summary: string }, now = new Date()): Promise<void> {
  if (!scheduledAgentOf(taskId)) throw new Error(`Agent inconnu : ${taskId}`);
  const all = await getTaskPasses();
  const entry: TaskPass = { at: now.toISOString(), day: localClock(now).day, step: pass.step, ok: pass.ok, summary: pass.summary.slice(0, 400) };
  all[taskId] = [entry, ...(all[taskId] ?? [])].slice(0, KEEP_PASSES);
  await writeJson(PASSES_KEY, all);
}

/* ── Ce que chaque agent a produit, jour par jour ─────────────────────── */

async function productions(since: string): Promise<Record<string, Production[]>> {
  const out: Record<string, Production[]> = {};
  const [scripts, contacts, lesson, veille, revues] = await Promise.all([
    db().from("jp_video_shoots").select("inspiration").eq("club_id", CLUB_ID).eq("agent", "scenariste").gte("created_at", `${addDays(since, -1)}T00:00:00Z`).then((r: any) => r.data ?? [], () => []),
    readJson<{ day: string; items: unknown[]; done: Record<string, unknown> }>("contacts_du_jour").catch(() => null),
    readJson<{ day: string; sample: number; rules: unknown[] }>("agent_apprentissage").catch(() => null),
    readJson<{ day: string; ideas?: { title?: string }[]; by?: string }[]>("veille_rapports").catch(() => null),
    db().from("team_tasks").select("ref, created_at").like("ref", "revue-admin:%").then((r: any) => r.data ?? [], () => [])
  ]);

  const byDay = new Map<string, { n: number; claude: number }>();
  for (const r of scripts as any[]) {
    const day = r.inspiration?.day;
    if (!day || day < since) continue;
    const cur = byDay.get(day) ?? { n: 0, claude: 0 };
    cur.n++;
    if (/claude/i.test(String(r.inspiration?.by ?? ""))) cur.claude++;
    byDay.set(day, cur);
  }
  out["nv-agent-scenariste"] = [...byDay].map(([day, v]) => ({ day, summary: `${v.n} scripts rangés${v.claude ? " (écrits par Claude)" : " (sans IA)"}.`, byClaude: v.claude > 0 }));

  const c = contacts?.value;
  out["nv-agent-contacts-du-jour"] = c?.day ? [{ day: c.day, summary: `${c.items?.length ?? 0} familles à joindre, ${Object.keys(c.done ?? {}).length} faites.`, byClaude: false }] : [];

  const l = lesson?.value;
  out["nv-agent-apprentissage"] = l?.day ? [{ day: l.day, summary: l.sample ? `${l.sample} reels lus, ${l.rules?.length ?? 0} leçon(s).` : "Aucun reel publié avec des vues : pas encore de leçon.", byClaude: false }] : [];

  out["nv-agent-veille"] = (Array.isArray(veille?.value) ? veille!.value : [])
    .filter((v) => v.day >= since)
    .map((v) => ({ day: v.day, summary: `Rapport rangé : ${(v.ideas ?? []).map((i) => i.title).filter(Boolean).slice(0, 3).join(" · ") || "3 idées"}.`, byClaude: true }));

  const { data: mails } = await db().from("inbox_messages").select("drafted_at, drafted_by").eq("club_id", CLUB_ID).gte("drafted_at", `${addDays(since, -1)}T00:00:00Z`).then((r: any) => r, () => ({ data: [] }));
  const mailDays = new Map<string, { n: number; claude: number }>();
  for (const m of (mails ?? []) as any[]) {
    const day = new Date(m.drafted_at).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
    if (day < since) continue;
    const cur = mailDays.get(day) ?? { n: 0, claude: 0 };
    cur.n++;
    if (/claude/i.test(String(m.drafted_by ?? ""))) cur.claude++;
    mailDays.set(day, cur);
  }
  out["nv-agent-courriels"] = [...mailDays].map(([day, v]) => ({ day, summary: `${v.n} courriel(s) classé(s), ${v.claude} réponse(s) rédigée(s) par Claude.`, byClaude: v.claude > 0 }));

  out["revue-hebdo-admin-newvalkyria"] = (revues as any[])
    .map((r) => String(r.ref).slice("revue-admin:".length))
    .filter((day) => day >= since)
    .map((day) => ({ day, summary: `Revue écrite (docs/revues/${day}.md) et tâche de JP créée.`, byClaude: true }));
  return out;
}

export interface AgentBoardRow {
  agent: ScheduledAgent;
  state: AgentDayState;
  passes: TaskPass[];
  /** Les 7 derniers jours dus : fait par Claude, par le secours, ou raté. */
  week: { day: string; status: AgentDayState["status"] }[];
}

const href = "/admin/mandalart/agents#chaque-jour";

/** Le tableau des agents de chaque jour et les alertes d'Aujourd'hui. */
export async function getDailyAgentsBoard(now = new Date()): Promise<{ rows: AgentBoardRow[]; alerts: { title: string; detail: string; href: string }[] }> {
  const today = localClock(now).day;
  const since = addDays(today, -8);
  const [passes, prods, settings] = await Promise.all([getTaskPasses(), productions(since), getMachineSettings().catch(() => null)]);
  const rows = SCHEDULED_AGENTS.map((agent) => {
    const p = passes[agent.taskId] ?? [];
    const pr = prods[agent.taskId] ?? [];
    const paused = !!(agent.contentAgent && (settings?.paused as Record<string, boolean> | undefined)?.[agent.contentAgent]);
    const state = agentDayState(agent, { now, passes: p, productions: pr, paused });
    const week: AgentBoardRow["week"] = [];
    for (let i = 0; i < 7; i++) {
      // L'état « à la fin » de chaque jour passé : on rejoue le calcul à 23 h 59 de ce jour-là (ou maintenant pour aujourd'hui).
      const d = addDays(today, -i);
      const at = i === 0 ? now : new Date(Date.parse(`${addDays(d, 1)}T04:59:00Z`));
      const s = agentDayState(agent, { now: at, passes: p, productions: pr, paused });
      if (s.dueDay === d && !week.some((w) => w.day === d)) week.push({ day: d, status: s.status });
    }
    return { agent, state, passes: p.slice(0, 5), week: week.reverse() };
  });
  return { rows, alerts: agentAlerts(rows.map((r) => ({ name: r.agent.name, state: r.state, href }))) };
}

/* ── Le brief de chaque agent ─────────────────────────────────────────── */

/** Le récit de l'avatar (sections 1 à 5 de docs/marketing/avatar-client.md) ; les chiffres vivants viennent d'avatar-repo.ts. */
function avatarText(): string | null {
  try {
    const md = readFileSync(join(process.cwd(), "docs/marketing/avatar-client.md"), "utf8");
    const cut = md.indexOf("\n## 6");
    return (cut > 0 ? md.slice(0, cut) : md).slice(0, 6000);
  } catch {
    return null;
  }
}

/** Tout ce qu'un agent doit savoir avant de travailler, à jour du jour. Lu par `run.sh brief <tâche>`. */
export async function getAgentBrief(taskId: string, now = new Date()) {
  const agent = scheduledAgentOf(taskId);
  if (!agent) throw new Error(`Agent inconnu : ${taskId}. Connus : ${SCHEDULED_AGENTS.map((a) => a.taskId).join(", ")}`);
  const today = localClock(now).day;
  const [{ getLiveTasks, getKpiValues }, { listPlanRows }, avatarBrief, board] = await Promise.all([
    import("@/lib/mandalart-repo"),
    import("@/lib/social-board-repo"),
    import("@/lib/avatar-repo").then((m) => m.getAvatarBrief()),
    getDailyAgentsBoard(now)
  ]);
  const [tasks, kpiValues, planRows] = await Promise.all([getLiveTasks().catch(() => []), getKpiValues().catch(() => []), listPlanRows().catch(() => [])]);
  const c = PLAN.constraint;
  const daysLeft = c?.until ? Math.max(0, Math.round((Date.parse(`${c.until}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000)) : null;
  const constraintTasks = new Set(c?.tasks ?? []);
  const taskLine = (code: string) => {
    const t = tasks.find((x) => x.code === code);
    return t ? { code, titre: t.title, statut: t.status, echeance: t.due, enRetard: t.overdue, contrainteN1: constraintTasks.has(code) } : { code, titre: "(introuvable dans le plan)", statut: null, echeance: null, enRetard: false, contrainteN1: false };
  };
  const kpiLine = (id: string) => {
    const k = PLAN.kpis.find((x) => x.id === id);
    const last = [...kpiValues].reverse().find((v) => v.kpi_id === id);
    return { id, nom: k?.label ?? id, cible: k?.target ?? null, derniereValeur: last ? { valeur: last.value, le: last.measured_at, source: last.source } : null };
  };
  const own = board.rows.find((r) => r.agent.taskId === taskId);
  return {
    jour: today,
    agent: { tache: agent.taskId, nom: agent.name, horaire: agent.schedule, caseDuCahier: agent.blueprint },
    tesTachesDuJour: agent.missions,
    regles: AGENT_HARD_RULES,
    // Ce que nos propres chiffres ont montré : refaire ce qui marche, ne pas reproposer ce qui a été coupé.
    leconsDeNosDecisions: await import("@/lib/growth-repo").then((m) => m.getGrowth()).then((g) => g.lessons).catch(() => null),
    contrainteN1: c ? { titre: c.title, enUnePhrase: c.statement, reussieQuand: c.doneWhen, jusquAu: c.until, joursRestants: daysLeft, enPause: c.paused } : null,
    prioritesDeJP: JP_PRIORITIES.filter((p) => !p.until || p.until >= today),
    avatar: {
      // L'avatar vivant (avatar-repo.ts), recalculé chaque matin d'après toutes les voix des parents et les inscriptions.
      vivant: avatarBrief,
      ouVoirTout: "https://www.newvalkyria.com/admin/acquisition/avatar",
      fiche: "docs/marketing/avatar-client.md",
      recit: avatarText()
    },
    calendrierDuContenu: planRows
      .filter((r) => r.publishOn && r.publishOn >= today)
      .sort((a, b) => String(a.publishOn).localeCompare(String(b.publishOn)))
      .slice(0, 12)
      .map((r) => ({ le: r.publishOn, titre: r.title, crochet: r.hook, statut: r.status, famille: r.family, entonnoir: r.funnel })),
    mandalart: {
      objectifs: agent.mandalart.objectives.map((code) => {
        const o = PLAN.pillars.flatMap((p) => p.objectives).find((x) => x.code === code);
        return { code, nom: o?.name ?? code };
      }),
      taches: agent.mandalart.tasks.map(taskLine),
      indicateurs: agent.mandalart.kpis.map(kpiLine),
      note: "Tes tâches du Mandalart d'abord ; celles marquées contrainteN1 passent avant tout le reste jusqu'au 28 févr. 2027."
    },
    tonDernierEtat: own ? { statut: own.state.label, detail: own.state.detail } : null,
    lesAutresAgents: board.rows.filter((r) => r.agent.taskId !== taskId).map((r) => ({ nom: r.agent.name, statut: r.state.label, detail: r.state.detail })),
    pourFinir: `Quand ta production est rangée, termine par : scripts/agents/run.sh passage ${agent.taskId} ok "<ce que tu as produit en une phrase>" (ou « erreur » et la raison).`
  };
}

/* ── Contacts du jour : l'agent relit et personnalise les messages ────── */

/** Les 10 contacts du jour, sans courriel ni téléphone, pour que l'agent réécrive les messages. */
export async function getContactsForAgent() {
  const s = (await readJson<{ day: string; items: any[]; done: Record<string, unknown> }>("contacts_du_jour"))?.value;
  if (!s) return { jour: null, contacts: [] };
  const { contactKindLabel, CONTACT_KINDS } = await import("@/lib/content-machine");
  const avatar = await (await import("@/lib/avatar-repo")).getAvatarBrief().catch(() => null);
  return {
    jour: s.day,
    // Les mots des parents (avatar vivant) : à reprendre tels quels, sans jamais citer une famille à une autre.
    motsDesParents: avatar?.words ?? [],
    freinsAEviter: avatar?.objections ?? [],
    consigne:
      "Relis chaque message et rends-le plus personnel et plus utile pour la famille : prénom du parent et de la fille, ce que tu sais d'elle (« contexte »), au « tu », court comme un texto. Garde le lien d'invitation s'il y en a un. Pour une famille actuelle : demande-lui d'inviter une amie à l'essai (lien) ; pour une ancienne famille : dis-lui en premier que l'été 2027 ouvre en février ; pour un prospect : la prochaine étape. Jamais de prix, de rabais ni de montant. Les familles de l'essai gardent le merci prévu (ne les renvoie pas). Ne change pas un contact déjà fait.",
    sortes: CONTACT_KINDS.map((k) => ({ sorte: k.id, nom: k.label, pourquoi: k.why })),
    contacts: s.items.map((i) => ({
      cle: i.key,
      sorte: i.kind,
      nomDeLaSorte: contactKindLabel(i.kind),
      fille: String(i.girl ?? "").trim(),
      parent: String(i.parentName ?? "").trim().split(/\s+/)[0] || null,
      contexte: i.context,
      canal: i.channel,
      lienInvitation: i.inviteUrl ?? null,
      message: i.message,
      dejaFait: !!s.done?.[i.key]
    })),
    forme: "Tableau JSON [{ \"cle\": \"…\", \"message\": \"…\" }] pour les messages réécrits seulement."
  };
}

/** Remplace les messages réécrits par l'agent (refusés : familles de l'essai, contacts déjà faits, prix ou montants). */
export async function rewriteContactMessages(raw: unknown): Promise<{ changed: number; refused: { cle: string; raison: string }[] }> {
  const { contactRewriteProblem } = await import("@/lib/agents-daily");
  const saved = await readJson<{ day: string; items: any[]; done: Record<string, unknown> } & Record<string, unknown>>("contacts_du_jour");
  if (!saved?.value) return { changed: 0, refused: [{ cle: "*", raison: "Aucune liste du jour." }] };
  const state = saved.value;
  const list = Array.isArray(raw) ? raw : [];
  const refused: { cle: string; raison: string }[] = [];
  let changed = 0;
  for (const r of list as any[]) {
    const key = String(r?.cle ?? r?.key ?? "");
    const item = state.items.find((i) => i.key === key);
    if (!item) {
      refused.push({ cle: key, raison: "Contact inconnu." });
      continue;
    }
    if (state.done?.[key]) {
      refused.push({ cle: key, raison: "Déjà fait : message gardé." });
      continue;
    }
    const problem = contactRewriteProblem(item.kind, r?.message);
    if (problem) {
      refused.push({ cle: key, raison: problem });
      continue;
    }
    if (item.inviteUrl && !String(r.message).includes(item.inviteUrl)) {
      refused.push({ cle: key, raison: "Le lien d'invitation de la famille doit rester dans le message." });
      continue;
    }
    item.message = String(r.message).trim();
    item.rewrittenBy = "Claude (tâche programmée)";
    changed++;
  }
  if (changed) await writeJson("contacts_du_jour", state);
  return { changed, refused };
}
