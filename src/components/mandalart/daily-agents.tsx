import Link from "next/link";

import { Pill } from "@/components/mandalart/ui";
import { JP_PRIORITIES, PROPOSED_AGENTS } from "@/lib/agents-blueprint";
import { STATUS_LABEL, STATUS_TONE, type AgentDayStatus } from "@/lib/agents-daily";
import type { AgentBoardRow } from "@/lib/agents-daily-repo";
import { PLAN } from "@/lib/mandalart-plan";

const TZ = "America/Toronto";
const when = (iso: string) => new Date(iso).toLocaleString("fr-CA", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });
const shortDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "short", day: "numeric", timeZone: "UTC" });

const DOT: Record<AgentDayStatus, string> = {
  fait: "var(--adm-good)",
  secours: "var(--adm-warn)",
  commence: "var(--adm-bad)",
  erreur: "var(--adm-bad)",
  rate: "var(--adm-bad)",
  pause: "var(--adm-text-3)",
  "pas-encore": "var(--adm-border)"
};

const label = { margin: 0, fontWeight: 600, fontSize: "0.82rem", color: "var(--adm-text)" } as const;
const list = { margin: "4px 0 0", paddingLeft: 18, fontSize: "0.84rem", color: "var(--adm-text-2)", lineHeight: 1.55 } as const;

/** « Les agents de chaque jour » : dernier passage, production, tâche ratée, missions du jour et lien au Mandalart. */
export function DailyAgents({ rows, doneTasks }: { rows: AgentBoardRow[]; doneTasks: Set<string> }) {
  const broken = rows.filter((r) => ["rate", "commence", "erreur", "secours"].includes(r.state.status));
  const kpiName = (id: string) => PLAN.kpis.find((k) => k.id === id)?.label ?? id;
  const objName = (code: string) => PLAN.pillars.flatMap((p) => p.objectives).find((o) => o.code === code)?.name ?? code;
  return (
    <section id="chaque-jour" style={{ display: "grid", gap: 12 }}>
      <div>
        <h2 className="mda-h2">Les agents de chaque jour</h2>
        <p className="mda-sub">
          Les tâches programmées de l&apos;app Claude sur le Mac de JP. Chaque matin, chaque agent lit son brief du jour : la contrainte n°1, tes priorités, Mélanie (l&apos;avatar), le calendrier du contenu et ses tâches du Mandalart. Il produit, range dans l&apos;admin, puis note son passage. « Fait sans IA » veut dire que le secours du site a rangé une version de base : la tâche de l&apos;app, elle, n&apos;a pas tourné.
        </p>
      </div>

      {broken.length ? (
        <div className="mda-card" style={{ borderColor: "var(--adm-warn)" }}>
          <p style={{ ...label, fontSize: "0.9rem" }}>
            {broken.length} agent{broken.length > 1 ? "s n'ont" : " n'a"} pas fait {broken.length > 1 ? "leur" : "sa"} tâche du jour avec l&apos;IA
          </p>
          <p className="mda-label">
            Le plus souvent, la tâche attend ta permission. Dans l&apos;app Claude, ouvre <strong>Tâches programmées</strong>, choisis l&apos;agent, clique <strong>Exécuter maintenant</strong>, puis à chaque demande choisis <strong>Toujours autoriser</strong> (voir « À autoriser une fois » sous chaque agent). Le Mac doit être allumé et l&apos;app ouverte à l&apos;heure prévue.
          </p>
        </div>
      ) : null}

      {rows.map(({ agent, state, passes, week }) => {
        const last = passes[0] ?? null;
        return (
          <details key={agent.taskId} className="mda-card-flush" open={state.status !== "fait"}>
            <summary style={{ cursor: "pointer", padding: "14px 20px", display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap", listStyle: "none" }}>
              <span style={{ minWidth: 0 }}>
                <span className="mda-eyebrow">{agent.schedule} · case {agent.blueprint} du cahier · {agent.taskId}</span>
                <span className="mda-h2" style={{ display: "block" }}>{agent.name}</span>
                <span className="mda-label" style={{ display: "block" }}>{state.detail}</span>
              </span>
              <span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
                <span style={{ display: "inline-flex", gap: 4 }} aria-label="Les 7 derniers jours">
                  {week.map((w) => (
                    <span key={w.day} title={`${shortDay(w.day)} : ${STATUS_LABEL[w.status]}`} style={{ width: 10, height: 10, borderRadius: 99, background: DOT[w.status], display: "inline-block" }} />
                  ))}
                </span>
                <Pill tone={STATUS_TONE[state.status]}>{state.label}</Pill>
              </span>
            </summary>
            <div style={{ padding: "0 20px 18px", display: "grid", gap: 14 }}>
              <p className="mda-label">
                <strong style={{ color: "var(--adm-text)" }}>Dernier passage de l&apos;IA :</strong>{" "}
                {last ? `${when(last.at)} · ${last.step === "debut" ? "a lu son contexte" : last.ok ? "production rangée" : "erreur"} · ${last.summary}` : "aucun encore (la tâche de l'app n'a jamais rangé de production)."}
              </p>
              <div className="mda-cols-2">
                <div>
                  <p style={label}>Ses tâches chaque fois</p>
                  <ul style={list}>
                    {agent.missions.map((m) => (
                      <li key={m.title}>
                        <strong>{m.at}</strong> · {m.title}
                        {m.produces !== "—" ? <> → {m.produces}</> : null}
                        {m.where.startsWith("/admin") ? (
                          <>
                            {" "}
                            <Link href={m.where} style={{ color: "var(--adm-accent)" }}>voir</Link>
                          </>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p style={label}>Ce qu&apos;il sert dans le Mandalart</p>
                  <ul style={list}>
                    <li>Objectifs : {agent.mandalart.objectives.map((o) => `${o} ${objName(o)}`).join(" · ")}</li>
                    <li>
                      Tâches :{" "}
                      {agent.mandalart.tasks.map((c, i) => (
                        <span key={c}>
                          {i ? ", " : ""}
                          <Link href={`/admin/mandalart/piliers/${c.split(".")[0].toLowerCase()}#${c.split(".").slice(0, 2).join(".")}`} style={{ color: doneTasks.has(c) ? "var(--adm-good)" : "var(--adm-accent)" }}>{c}</Link>
                        </span>
                      ))}
                    </li>
                    <li>Indicateurs : {agent.mandalart.kpis.map(kpiName).join(" · ")}</li>
                  </ul>
                  <p style={{ ...label, marginTop: 10 }}>À autoriser une fois (« Toujours autoriser »)</p>
                  <ul style={list}>
                    {agent.permissions.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </details>
        );
      })}

      <details className="mda-card">
        <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "0.9rem" }}>Ce que chaque agent garde en tête ({JP_PRIORITIES.length} priorités de JP)</summary>
        <ol style={{ ...list, marginTop: 8 }}>
          {JP_PRIORITIES.map((p) => (
            <li key={p.title}>
              <strong style={{ color: "var(--adm-text)" }}>{p.title}</strong>
              {p.until ? ` (jusqu'au ${p.until})` : ""} : {p.detail}
            </li>
          ))}
        </ol>
        <p className="mda-label">À changer dans <code>JP_PRIORITIES</code> (src/lib/agents-blueprint.ts) quand tu changes de cap : chaque agent le lit le lendemain matin.</p>
      </details>

      <div className="mda-card">
        <h3 className="mda-h2" style={{ fontSize: "1rem" }}>Les agents qui manquent (proposés, pas encore créés)</h3>
        <p className="mda-sub">Des tâches que tu fais encore toi-même. Tous en mode assistant : l&apos;agent prépare, un humain clique. Aucun ne touche à l&apos;argent ni n&apos;envoie en masse. On les crée un à la fois, quand les 5 agents ci-dessus tournent seuls une semaine sans faute.</p>
        <ol style={list}>
          {PROPOSED_AGENTS.map((a) => (
            <li key={a.name} style={{ marginBottom: 8 }}>
              <strong style={{ color: "var(--adm-text)" }}>{a.name}</strong> ({a.blueprint}, {a.schedule.toLowerCase()}) : {a.does}
              <br />
              <span className="mda-muted">Qui valide : {a.validates} · Sert : {a.serves} · Existe déjà : {a.existing} · Manque : {a.needs}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
