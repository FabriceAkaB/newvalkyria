import { AdminTopbar } from "@/components/admin-topbar";
import { requireAdmin } from "@/lib/admin-auth";
import { getVisitPage } from "@/lib/growth-repo";
import { clock, type VisitStats } from "@/lib/site-visits";

export const metadata = { title: "Visites du site — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "UTC" });
const small = { margin: 0, fontSize: "0.8125rem", color: "var(--adm-text-2)", lineHeight: 1.5 } as const;

/** Visites du site (JP, 24 déc. 2026) : combien de personnes, d'où elles viennent, combien de temps elles restent. */
export default async function VisitsPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const v = await getVisitPage();
  const top = Math.max(1, ...v.days.map((d) => d.visits));
  const col = (title: string, s: VisitStats) => (
    <div>
      <span style={{ display: "block", fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>{title}</span>
      <strong style={{ fontSize: "1.75rem", color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{s.visits}</strong>
      <span style={{ display: "block", ...small }}>{s.visits ? `${clock(s.avgSeconds)} en moyenne` : "Personne encore"}</span>
    </div>
  );
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
          <header>
            <h1 className="mda-h1" style={{ margin: 0 }}>{v.month.visits ? `${v.month.visits} visite${v.month.visits > 1 ? "s" : ""} en 28 jours` : "Le compteur vient de démarrer"}</h1>
            <p className="mda-lead" style={{ margin: "4px 0 0" }}>{v.since ? `Compté depuis le ${day(v.since)}. ` : ""}Seulement le temps où la page est vraiment à l&apos;écran. Toi, Christine et les robots n&apos;êtes pas comptés.</p>
          </header>
          <div className="mda-card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))", gap: 16 }}>
            {col("Aujourd'hui", v.today)}
            {col("7 derniers jours", v.week)}
            {col("28 derniers jours", v.month)}
            <div>
              <span style={{ display: "block", fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>Repartis tout de suite</span>
              <strong style={{ fontSize: "1.75rem", color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{v.month.quickPct === null ? "—" : `${v.month.quickPct} %`}</strong>
              <span style={{ display: "block", ...small }}>une page, moins de 10 secondes</span>
            </div>
          </div>
          <section className="mda-card" style={{ minWidth: 0 }}>
            <h2 className="mda-h2" style={{ margin: "0 0 12px" }}>Visites par jour</h2>
            <div role="img" aria-label={`Visites par jour, au plus ${top}`} style={{ display: "flex", alignItems: "end", gap: 3, height: 120 }}>
              {v.days.map((d) => <span key={d.day} title={`${day(d.day)} : ${d.visits}`} style={{ flex: 1, height: `${(d.visits / top) * 100}%`, minHeight: 2, borderRadius: "4px 4px 0 0", background: d.visits ? "var(--adm-accent)" : "var(--adm-surface-3)" }} />)}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", ...small, marginTop: 6 }}><span>{day(v.days[0].day)}</span><span>Aujourd&apos;hui</span></div>
          </section>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: 16, alignItems: "start" }}>
            <section className="mda-card" style={{ minWidth: 0 }}>
              <h2 className="mda-h2" style={{ margin: "0 0 8px" }}>D&apos;où elles viennent</h2>
              {v.month.sources.length ? <table className="mda-table"><thead><tr><th>Provenance</th><th className="r">Visites</th><th className="r">Temps moyen</th></tr></thead><tbody>{v.month.sources.map((s) => <tr key={s.id}><td style={{ fontWeight: 600 }}>{s.label}</td><td className="r">{s.visits}</td><td className="r">{clock(s.avgSeconds)}</td></tr>)}</tbody></table> : <p style={small}>Rien encore.</p>}
            </section>
            <section className="mda-card" style={{ minWidth: 0 }}>
              <h2 className="mda-h2" style={{ margin: "0 0 8px" }}>Les pages les plus lues</h2>
              {v.month.pages.length ? <table className="mda-table"><thead><tr><th>Page</th><th className="r">Vues</th><th className="r">Temps moyen</th></tr></thead><tbody>{v.month.pages.slice(0, 15).map((p) => <tr key={p.path}><td style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{p.path === "/" ? "Accueil" : p.path}</td><td className="r">{p.views}</td><td className="r">{clock(p.avgSeconds)}</td></tr>)}</tbody></table> : <p style={small}>Rien encore.</p>}
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
