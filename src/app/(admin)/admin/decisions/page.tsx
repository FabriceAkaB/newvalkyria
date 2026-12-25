import Link from "next/link";

import { AdminTopbar } from "@/components/admin-topbar";
import { DecisionCard, DecisionForm } from "@/components/growth-board";
import { getTrialRows } from "@/lib/acquisition-goals-repo";
import { requireAdmin } from "@/lib/admin-auth";
import { METRICS, type Judged } from "@/lib/growth";
import { getGrowth, getWeeklyIdeas } from "@/lib/growth-repo";
import { clock } from "@/lib/site-visits";
import { trialResults, type TrialResults } from "@/lib/trial-results";

export const metadata = { title: "Décisions et résultats — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const long = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const plus = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Les essais des filles, de la date prévue à l'inscription : où on perd les familles. */
function Trials({ t }: { t: TrialResults }) {
  const known = t.came + t.missed;
  const steps: { label: string; n: number; sub?: string }[] = [
    { label: "Essais prévus, date passée", n: t.held },
    { label: "Venues", n: t.came, sub: known ? `${Math.round((t.came / known) * 100)} % de celles qu'on a notées` : undefined },
    { label: "Absentes", n: t.missed },
    { label: "Reportées", n: t.moved },
    { label: "Inscrites", n: t.signed },
    { label: "Pas inscrites", n: t.notSigned },
    { label: "Venues, en réflexion", n: t.thinking }
  ];
  return (
    <section id="essais" className="mda-card" style={{ minWidth: 0 }}>
      <h2 className="mda-h2" style={{ margin: 0 }}>Les essais des filles : où on perd les familles</h2>
      <p style={{ margin: "2px 0 14px", fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>Depuis le {long(t.from)}. La présence est lue à la borne, chez l&apos;éducatrice ou dans MonClubSportif.</p>
      <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "16px 20px" }}>
        {steps.map((s) => (
          <div key={s.label}>
            <dt style={{ fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>{s.label}</dt>
            <dd style={{ margin: 0, fontSize: "1.5rem", fontWeight: 700, color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{s.n}</dd>
            {s.sub ? <dd style={{ margin: 0, fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>{s.sub}</dd> : null}
          </div>
        ))}
      </dl>
      {t.unknown.length ? (
        <p style={{ margin: "14px 0 0", fontSize: "0.875rem", color: "var(--adm-text)" }}>
          À noter, est-elle venue ? {t.unknown.map((u, i) => <span key={u.id}>{i ? ", " : ""}<Link href={`/admin/relances/essais#essai-${u.id}`} style={{ color: "var(--adm-accent)" }}>{u.name} ({long(u.date)})</Link></span>)}
        </p>
      ) : null}
    </section>
  );
}

/** Décisions et résultats (JP, 24 déc. 2026) : ce qu'on essaie, ce que ça donne, ce qu'on garde. */
export default async function DecisionsPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const [g, ideas, trials] = await Promise.all([getGrowth(), getWeeklyIdeas(), getTrialRows().then((r) => trialResults(r, today)).catch(() => null)]);
  const groups: { title: string; list: Judged[] }[] = [
    { title: "On attend le verdict", list: g.judged.filter((j) => j.verdict === "trop-tot") },
    { title: "Ça marche : on garde et on en remet", list: g.judged.filter((j) => j.verdict === "garder") },
    { title: "Ça ne marche pas : on coupe", list: g.judged.filter((j) => j.verdict === "couper") },
    { title: "Rien de clair", list: g.judged.filter((j) => j.verdict === "neutre" || j.verdict === "pas-assez") }
  ].filter((x) => x.list.length);
  const from7 = plus(today, -7);
  const from14 = plus(today, -14);
  const rows = METRICS.map((m) => {
    const mine = g.readings.filter((r) => r.metric === m.id);
    const now = mine.filter((r) => r.day >= from7 && r.day < today);
    const before = mine.filter((r) => r.day >= from14 && r.day < from7);
    const of = (x: typeof mine) => (!x.length ? null : m.kind === "flux" ? x.reduce((s, r) => s + r.value, 0) : m.kind === "moyenne" ? Math.round(x.reduce((s, r) => s + r.value, 0) / x.length) : x.at(-1)!.value);
    const last = m.kind === "niveau" ? (mine.at(-1)?.value ?? null) : of(now);
    return { m, last, before: m.kind === "niveau" ? (mine.at(-2)?.value ?? null) : of(before) };
  });
  const show = (n: number | null, unit?: string) => (n === null ? "—" : unit === "s" ? clock(n) : n.toLocaleString("fr-CA"));
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
          <header>
            <h1 className="mda-h1" style={{ margin: 0 }}>Ce qu&apos;on essaie, et ce que ça donne</h1>
            <p className="mda-lead" style={{ margin: "4px 0 0" }}>Note chaque décision avec le chiffre qu&apos;elle doit améliorer. Chaque matin, le site compare avant et après, puis dit s&apos;il faut la garder ou la couper.</p>
          </header>
          <DecisionForm today={today} />
          {groups.length ? groups.map((x) => (
            <section key={x.title} className="mda-card" style={{ minWidth: 0 }}>
              <h2 className="mda-h2" style={{ margin: "0 0 8px" }}>{x.title}</h2>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{x.list.map((d) => <DecisionCard key={d.id} d={d} />)}</ul>
            </section>
          )) : <section className="mda-card"><p style={{ margin: 0, color: "var(--adm-text-2)" }}>Aucune décision notée. Commence par la dernière chose que tu as changée.</p></section>}

          {ideas ? (
            <section className="mda-card" style={{ display: "grid", gap: 8 }}>
              <h2 className="mda-h2" style={{ margin: 0 }}>Les pistes de la semaine</h2>
              <ol style={{ margin: 0, paddingLeft: 22, listStyle: "decimal", display: "grid", gap: 8, color: "var(--adm-text)" }}>{ideas.pistes.map((x) => <li key={x}>{x}</li>)}</ol>
              <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>Écrites le {long(ideas.on)}. Si tu en retiens une, note-la comme décision : on saura si elle a donné.</p>
            </section>
          ) : null}

          {trials ? <Trials t={trials} /> : null}

          <section id="chiffres" className="mda-card" style={{ minWidth: 0 }}>
            <h2 className="mda-h2" style={{ margin: "0 0 8px" }}>Les chiffres des 7 derniers jours</h2>
            <div className="mda-scroll">
              <table className="mda-table" style={{ minWidth: 480 }}>
                <thead><tr><th>Chiffre</th><th>Domaine</th><th className="r">Cette semaine</th><th className="r">Semaine d&apos;avant</th></tr></thead>
                <tbody>{rows.map((r) => <tr key={r.m.id}><td style={{ fontWeight: 600 }}>{r.m.label}</td><td>{r.m.area}</td><td className="r">{show(r.last, r.m.unit)}</td><td className="r">{show(r.before, r.m.unit)}</td></tr>)}</tbody>
              </table>
            </div>
          </section>

          <details className="mda-card">
            <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--adm-text)" }}>Tout ce qui a changé sur le site, 14 derniers jours</summary>
            <div style={{ display: "grid", gap: 14, marginTop: 12 }}>
              {g.changes.length ? g.changes.map((c) => (
                <div key={c.day}>
                  <strong style={{ color: "var(--adm-text)" }}>{long(c.day)}</strong>
                  <ul style={{ margin: "4px 0 0", paddingLeft: 20, listStyle: "disc", color: "var(--adm-text-2)", fontSize: "0.875rem", display: "grid", gap: 4 }}>{c.items.map((t) => <li key={t}>{t}</li>)}</ul>
                </div>
              )) : <p style={{ margin: 0, color: "var(--adm-text-2)" }}>Le journal se remplit demain matin.</p>}
            </div>
          </details>
        </div>
      </div>
    </>
  );
}
