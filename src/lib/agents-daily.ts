/** Le suivi des agents de chaque jour (JP, 16 déc. 2026) : pour chaque tâche programmée de l'app Claude, son dernier
 *  passage, ce qu'il a produit et s'il a raté sa tâche du jour. Règles pures (testées) ; la lecture est dans
 *  `agents-daily-repo.ts`. Un agent « fait par le secours » veut dire que le cron du site a rangé sa production sans IA :
 *  la tâche de l'app, elle, n'a pas tourné (Mac éteint, app fermée ou permission pas encore acceptée). */

import type { ScheduledAgent } from "@/lib/agents-blueprint";

const TZ = "America/Toronto";
const DAY_MS = 86_400_000;

/** Un passage écrit par `scripts/agents/run.sh` (donc par la tâche de l'app Claude). */
export interface TaskPass {
  at: string;
  /** Jour local (AAAA-MM-JJ) du passage. */
  day: string;
  /** « debut » : il a lu son contexte ; « fin » : il a rangé sa production. */
  step: "debut" | "fin";
  ok: boolean;
  summary: string;
}

/** Ce que le site trouve pour un jour donné, peu importe qui l'a produit. */
export interface Production {
  day: string;
  summary: string;
  /** Vrai si la production dit elle-même venir de Claude (ex. scripts « réécrits par Claude »). */
  byClaude: boolean;
}

export type AgentDayStatus = "fait" | "secours" | "commence" | "erreur" | "rate" | "pause" | "pas-encore";

export interface AgentDayState {
  status: AgentDayStatus;
  /** Le jour de la dernière tâche due (déjà passée, délai compris). */
  dueDay: string | null;
  label: string;
  detail: string;
  lastPass: TaskPass | null;
  production: Production | null;
}

export const STATUS_LABEL: Record<AgentDayStatus, string> = {
  fait: "Fait",
  secours: "Fait sans IA (secours)",
  commence: "Commencé, rien rangé",
  erreur: "Erreur",
  rate: "Raté",
  pause: "En pause",
  "pas-encore": "Pas encore dû"
};

export const STATUS_TONE: Record<AgentDayStatus, "good" | "warn" | "bad" | "info"> = {
  fait: "good",
  secours: "warn",
  commence: "bad",
  erreur: "bad",
  rate: "bad",
  pause: "info",
  "pas-encore": "info"
};

/** Jour local et minutes depuis minuit, à Montréal. */
export function localClock(now: Date): { day: string; minutes: number } {
  const day = now.toLocaleDateString("en-CA", { timeZone: TZ });
  const hm = now.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
  const [h, m] = hm.split(":").map(Number);
  return { day, minutes: (h % 24) * 60 + m };
}

const dayIndex = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);
const isoOf = (idx: number) => new Date(idx * DAY_MS).toISOString().slice(0, 10);
const weekday = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();

/** Le dernier jour où la tâche était due ET où son délai est passé (null si aucune dans les 8 derniers jours). */
export function lastDueDay(agent: Pick<ScheduledAgent, "days" | "dueMinutes" | "graceMinutes"> & { since?: string }, now: Date): string | null {
  const { day, minutes } = localClock(now);
  const nowAbs = dayIndex(day) * 1440 + minutes;
  for (let back = 0; back <= 8; back++) {
    const d = dayIndex(day) - back;
    const iso = isoOf(d);
    if (agent.since && iso < agent.since) return null;
    if (agent.days.length && !agent.days.includes(weekday(iso))) continue;
    if (d * 1440 + agent.dueMinutes + agent.graceMinutes <= nowAbs) return iso;
  }
  return null;
}

/** L'état d'un agent : la dernière tâche due a-t-elle été faite, par Claude ou par le secours, ou ratée ? */
export function agentDayState(
  agent: Pick<ScheduledAgent, "days" | "dueMinutes" | "graceMinutes"> & { since?: string },
  input: { now: Date; passes: TaskPass[]; productions: Production[]; paused?: boolean }
): AgentDayState {
  const sorted = [...input.passes].sort((a, b) => b.at.localeCompare(a.at));
  const lastPass = sorted[0] ?? null;
  const dueDay = lastDueDay(agent, input.now);
  const production = (dueDay ? input.productions.find((p) => p.day === dueDay) : null) ?? null;
  const base = { dueDay, lastPass, production };
  if (input.paused) return { ...base, status: "pause", label: STATUS_LABEL.pause, detail: "Arrêté dans l'admin : il ne produit rien tant qu'on ne le relance pas." };
  if (!dueDay) return { ...base, status: "pas-encore", label: STATUS_LABEL["pas-encore"], detail: "Sa première tâche n'est pas encore due." };
  const ofDay = sorted.filter((p) => p.day === dueDay);
  const end = ofDay.find((p) => p.step === "fin");
  const start = ofDay.find((p) => p.step === "debut");
  if (end && !end.ok) return { ...base, status: "erreur", label: STATUS_LABEL.erreur, detail: end.summary || "La commande a échoué." };
  if (end?.ok || production?.byClaude)
    return { ...base, status: "fait", label: STATUS_LABEL.fait, detail: production?.summary ?? end?.summary ?? "Tâche du jour faite." };
  if (start && !production) return { ...base, status: "commence", label: STATUS_LABEL.commence, detail: "Il a lu son contexte, mais rien n'est rangé : la tâche s'est arrêtée en route (permission refusée ou en attente ?)." };
  if (production)
    return { ...base, status: "secours", label: STATUS_LABEL.secours, detail: `${production.summary} Rangé par le secours du site : la tâche de l'app Claude n'a pas tourné.` };
  return { ...base, status: "rate", label: STATUS_LABEL.rate, detail: "Rien n'a été produit : la tâche de l'app n'a pas tourné (Mac éteint, app fermée ou permission en attente)." };
}

/** Les alertes pour Aujourd'hui : un agent qui n'a pas tourné, n'a rien produit ou s'est arrêté en route. */
export function agentAlerts(rows: { name: string; state: AgentDayState; href: string }[]): { title: string; detail: string; href: string }[] {
  return rows
    .filter((r) => r.state.status === "rate" || r.state.status === "erreur" || r.state.status === "commence" || r.state.status === "secours")
    .map((r) => ({
      title: `${r.name} : ${r.state.label.toLowerCase()}${r.state.dueDay ? ` (${r.state.dueDay})` : ""}`,
      detail: r.state.detail,
      href: r.href
    }));
}

/** Les messages des contacts du jour réécrits par l'agent : jamais pour une famille de l'essai (merci seulement),
 *  jamais un prix, un rabais ou un montant, et ni trop court ni trop long. Renvoie la raison du refus, sinon null. */
export function contactRewriteProblem(kind: string, text: unknown): string | null {
  if (kind === "essai") return "Famille de l'essai : le message reste le merci prévu, jamais réécrit.";
  if (typeof text !== "string") return "Message vide.";
  const t = text.trim();
  if (t.length < 40) return "Message trop court.";
  if (t.length > 700) return "Message trop long (700 caractères au plus).";
  if (/\$|\bprix\b|rabais|\d+\s?%|gratuit à vie|paiement/i.test(t.replace(/l'essai est gratuit|essai gratuit/gi, ""))) return "Pas de prix, de rabais ni de montant dans un contact du jour.";
  if (/https?:\/\/(?!www\.newvalkyria\.com)/i.test(t)) return "Seuls les liens de newvalkyria.com sont permis.";
  return null;
}
