import { AdminTopbar } from "@/components/admin-topbar";
import { requireAdmin } from "@/lib/admin-auth";
import { getClientValue } from "@/lib/client-value-repo";

export const metadata = { title: "Valeur à vie — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const cash = (c: number | null) => (c === null ? "—" : (c / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }));
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const small = { margin: 0, fontSize: "0.8125rem", color: "var(--adm-text-2)", lineHeight: 1.5 } as const;

/** Valeur à vie (JP, 24 déc. 2026) : ce que chaque famille a payé depuis le début, et selon l'âge d'entrée. */
export default async function ValuePage() {
  await requireAdmin({ roles: ["admin"] });
  const v = await getClientValue();
  const top = Math.max(1, ...v.ages.map((a) => a.avgCents));
  const tiles: [string, string, string][] = [
    ["Une famille, en moyenne", cash(v.avgCents), `${v.families.length} familles`],
    ["La famille du milieu", cash(v.medianCents), "la moitié a payé plus, l'autre moins"],
    ["Un enfant, en moyenne", cash(v.avgChildCents), "programmes seulement"],
    ["Ont repris un 2e programme", v.againPct === null ? "—" : `${v.againPct} %`, "des enfants"]
  ];
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16 }}>
          <header>
            <h1 className="mda-h1" style={{ margin: 0 }}>Une famille nous a rapporté {cash(v.avgCents)} jusqu&apos;ici</h1>
            <p className="mda-lead" style={{ margin: "4px 0 0" }}>L&apos;argent vraiment reçu{v.since ? ` depuis le ${day(v.since)}` : ""} : programmes et boutique, sans les tournois. L&apos;école est jeune : ce chiffre va monter chaque saison où une fille reste.</p>
          </header>
          <div className="mda-card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))", gap: 16 }}>
            {tiles.map(([l, x, h]) => <div key={l}><span style={{ display: "block", ...small }}>{l}</span><strong style={{ fontSize: "1.75rem", color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{x}</strong><span style={{ display: "block", ...small }}>{h}</span></div>)}
          </div>
          <section className="mda-card" style={{ minWidth: 0 }}>
            <h2 className="mda-h2" style={{ margin: "0 0 4px" }}>Selon l&apos;âge où l&apos;enfant est entré</h2>
            <p style={{ ...small, marginBottom: 12 }}>Âge = année du premier paiement moins l&apos;année de naissance. Moins de 5 enfants : à prendre avec prudence.{v.unknownAge ? ` ${v.unknownAge} enfant${v.unknownAge > 1 ? "s" : ""} sans date de naissance n'y ${v.unknownAge > 1 ? "sont" : "est"} pas.` : ""}</p>
            <div className="mda-scroll">
              <table className="mda-table" style={{ minWidth: 520 }}>
                <thead><tr><th>Entrée à</th><th className="r">Enfants</th><th style={{ width: "40%" }}>Payé en moyenne</th><th className="r">Ont repris</th></tr></thead>
                <tbody>
                  {v.ages.map((a) => (
                    <tr key={a.age} style={{ color: a.girls < 5 ? "var(--adm-text-3)" : undefined }}>
                      <td style={{ fontWeight: 600 }}>{a.age} ans</td>
                      <td className="r">{a.girls}</td>
                      <td><span style={{ display: "grid", gridTemplateColumns: "76px minmax(0, 1fr)", gap: 10, alignItems: "center", fontVariantNumeric: "tabular-nums" }}>{cash(a.avgCents)}<span aria-hidden style={{ height: 8, borderRadius: 4, background: "var(--adm-surface-3)" }}><span style={{ display: "block", height: "100%", borderRadius: 4, width: `${(a.avgCents / top) * 100}%`, background: a.girls < 5 ? "var(--adm-text-3)" : "var(--adm-accent)" }} /></span></span></td>
                      <td className="r">{a.againPct} %</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="mda-card" style={{ minWidth: 0 }}>
            <h2 className="mda-h2" style={{ margin: "0 0 8px" }}>Toutes les familles</h2>
            <div className="mda-scroll">
              <table className="mda-table" style={{ minWidth: 640 }}>
                <thead><tr><th>Famille</th><th>Enfants</th><th>Depuis</th><th className="r">Achats</th><th className="r">Payé en tout</th></tr></thead>
                <tbody>{v.families.map((f) => <tr key={f.email}><td><strong>{f.parent || f.email}</strong><span style={{ display: "block", ...small }}>{f.email}</span></td><td>{f.children.join(", ") || "Boutique seulement"}</td><td>{day(f.since)}</td><td className="r">{f.buys}</td><td className="r" style={{ fontWeight: 600 }}>{cash(f.cents)}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
