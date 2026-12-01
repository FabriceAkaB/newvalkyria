import Link from "next/link";

import { JournalView } from "@/components/consultant-journal";
import { ConsultantShell, frDay, frTime, todayMontreal } from "@/components/consultant-shell";
import { requireConsultant } from "@/lib/coach-auth";
import { listConsultantActivities } from "@/lib/consultant-repo";
import { listJournals } from "@/lib/practice-debriefs-repo";

export const metadata = { title: "Rapports des éducateurs — Espace consultant" };
export const dynamic = "force-dynamic";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const shift = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Ce que les éducateurs ont écrit après chaque pratique de l'Académie. */
export default async function ConsultantReports({ searchParams }: { searchParams: Promise<{ du?: string; au?: string; groupe?: string }> }) {
  const coachId = await requireConsultant();
  const sp = await searchParams;
  const today = todayMontreal();
  const to = sp.au && ISO.test(sp.au) ? sp.au : today;
  const from = sp.du && ISO.test(sp.du) ? sp.du : shift(to, -14);
  const [journals, acts] = await Promise.all([listJournals({ from, to }), listConsultantActivities(from, to)]);
  const academy = new Set(acts.map((a) => a.id));
  const all = journals.filter((r) => academy.has(r.activityId));
  const groups = [...new Set(all.map((r) => r.group))].sort();
  const rows = all.filter((r) => !sp.groupe || r.group === sp.groupe);
  return (
    <ConsultantShell coachId={coachId} eyebrow={`Du ${frDay(from)} au ${frDay(to)}`} title={`${rows.length} rapport${rows.length > 1 ? "s" : ""} d'éducateurs`}>
      <form className="mda-card" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
        <label style={{ display: "grid", gap: 4 }}>Du<input className="admin-input" type="date" name="du" defaultValue={from} /></label>
        <label style={{ display: "grid", gap: 4 }}>Au<input className="admin-input" type="date" name="au" defaultValue={to} /></label>
        <label style={{ display: "grid", gap: 4 }}>
          Groupe
          <select className="admin-input" name="groupe" defaultValue={sp.groupe ?? ""}>
            <option value="">Tous</option>
            {groups.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
        <button type="submit" className="admin-btn-primary">Afficher</button>
      </form>
      {rows.length ? rows.map((r) => (
        <section key={r.id} className="mda-card" style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div>
              <h2 className="mda-h2" style={{ margin: 0 }}>{r.group}</h2>
              <p className="mda-sub" style={{ margin: 0 }}>{frDay(r.date ?? from)}, {frTime(r.startTime)} · {r.coachName}</p>
            </div>
            <Link href={`/entraineur/consultant/activites/${r.activityId}`} className="admin-btn-ghost" style={{ textDecoration: "none", alignSelf: "start" }}>Voir la pratique</Link>
          </div>
          <JournalView r={r} />
        </section>
      )) : <div className="mda-card"><p style={{ margin: 0 }}>Aucun rapport pour cette période.</p></div>}
    </ConsultantShell>
  );
}
