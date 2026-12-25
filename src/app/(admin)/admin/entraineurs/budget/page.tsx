import Link from "next/link";

import { AdminTopbar } from "@/components/admin-topbar";
import { PayBudgetForm } from "@/components/pay-budget-form";
import { requireAdmin } from "@/lib/admin-auth";
import { seasonNeeds } from "@/lib/pay-budget";
import { getNextSeasons, getPayBudget } from "@/lib/pay-budget-repo";

export const metadata = { title: "Budget paie — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const money = (c: number | null) => (c === null ? "—" : `${(c / 100).toLocaleString("fr-CA", { minimumFractionDigits: 0, maximumFractionDigits: 0 })} $`);
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "UTC" });
const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} et ${xs.at(-1)}` : (xs[0] ?? ""));

/** « Est-ce que je peux payer tout le monde jusqu'à la fin de la saison, moi compris ? » (JP, 24 déc. 2026). Admin seulement. */
export default async function PayBudgetPage() {
  await requireAdmin({ roles: ["admin"] });
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const [b, next] = await Promise.all([getPayBudget(today), getNextSeasons()]);
  const left = b.rows.at(-1)?.leftCents ?? null;
  const seasons = seasonNeeds(left, next.filter((n) => !n.empty));
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow">{b.seasonLabel} · jusqu&apos;au {day(b.endsOn)}</p>
            <h1 className="mda-h1">{b.potCents === null ? `Il faut ${money(b.totalCents)} pour les paies de la saison` : b.shortOn ? `Il manque ${money(b.shortCents)} pour finir la saison` : "Toutes les paies de la saison sont couvertes"}</h1>
            <p className="mda-lead">
              {b.shortOn ? `La paie du ${day(b.shortOn)} est la première qui n'est pas couverte. ` : ""}
              {b.missing.length ? `Pas encore compté : ${list(b.missing)}.` : ""}
            </p>
          </header>

          <section className="mda-cols-3">
            <div className="mda-card">
              <p className="mda-num">{money(b.totalCents)}</p>
              <p className="mda-label">À payer d&apos;ici la fin de la saison</p>
            </div>
            <div className="mda-card">
              <p className="mda-num">{money(b.potCents)}</p>
              <p className="mda-label">Mis de côté{b.potCents === null ? " : à noter plus bas" : ", après les paies marquées payées"}</p>
            </div>
            <div className="mda-card">
              <p className="mda-num" style={{ color: left === null ? undefined : left < 0 ? "var(--adm-bad)" : "var(--adm-good)" }}>{money(left)}</p>
              <p className="mda-label">{left !== null && left < 0 ? "Ce qui manque à la fin" : "Ce qui reste à la fin"}</p>
            </div>
          </section>

          <section className="mda-card">
            <h2 className="mda-h2" style={{ marginBottom: 12 }}>Tes montants</h2>
            <PayBudgetForm key={`${b.settings.potAt}|${b.potCents}`} settings={b.settings} potNowCents={b.potCents} />
          </section>

          {b.overdueCents ? (
            <p style={{ color: "var(--adm-warn)", margin: 0 }}>
              {money(b.overdueCents)} viennent de paies passées pas encore marquées payées. Si les virements sont faits, <Link href="/admin/entraineurs/paie#payer">marque-les payées</Link>.
            </p>
          ) : null}

          <section className="mda-card-flush">
            <div className="mda-card-head">
              <h2 className="mda-h2">Paie par paie</h2>
            </div>
            <div className="admin-table-wrap" style={{ margin: 0, border: 0, boxShadow: "none" }}>
              <table className="mda-table">
                <thead>
                  <tr>
                    <th>Paie</th>
                    <th className="r">Total</th>
                    {b.potCents !== null ? <th className="r">Reste après</th> : null}
                    <th className="r">Fait</th>
                    <th className="r">Assigné</th>
                    <th className="r">Estimé</th>
                    <th className="r">Ta paie</th>
                    <th className="r">Bonus</th>
                    <th className="r">Charges</th>
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r) => (
                    <tr key={r.payDate}>
                      <td>{day(r.payDate)}</td>
                      <td className="r"><strong>{money(r.totalCents)}</strong></td>
                      {b.potCents !== null ? <td className="r" style={{ color: r.leftCents !== null && r.leftCents < 0 ? "var(--adm-bad)" : undefined, fontWeight: 600 }}>{money(r.leftCents)}</td> : null}
                      <td className="r">{money(r.earnedCents)}</td>
                      <td className="r">{money(r.plannedCents)}</td>
                      <td className="r">{money(r.estimatedCents)}</td>
                      <td className="r">{b.settings.jpCents === null ? "—" : money(r.jpCents)}</td>
                      <td className="r">{r.bonusCents ? money(r.bonusCents) : "—"}</td>
                      <td className="r">{b.settings.employerPct === null ? "—" : money(r.chargesCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mda-sub" style={{ padding: "10px 20px 16px", margin: 0 }}>
              Fait : les pratiques passées, rapports en attente compris. Assigné : les coachs déjà à l&apos;horaire dans les 3 prochaines semaines. Estimé : les autres pratiques et matchs au calendrier ({b.practices.total - b.practices.staffed} sur {b.practices.total}){b.hourCents ? `, à ${money(b.hourCents)} l'heure pour toute l'équipe, comme les 8 dernières semaines` : ""}.
            </p>
          </section>

          {b.coaches.length ? (
            <section className="mda-card-flush">
              <div className="mda-card-head">
                <h2 className="mda-h2">Heures cédulées par coach</h2>
              </div>
              <div className="admin-table-wrap" style={{ margin: 0, border: 0, boxShadow: "none" }}>
                <table className="mda-table">
                  <thead><tr><th>Coach</th><th className="r">Taux</th><th className="r">Heures à payer</th><th className="r">Montant</th></tr></thead>
                  <tbody>
                    {b.coaches.map((c) => (
                      <tr key={c.coachId}><td>{c.name}</td><td className="r">{money(c.rateCents)} / h</td><td className="r">{c.hours.toLocaleString("fr-CA")} h</td><td className="r">{money(c.cents)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          <section className="mda-card">
            <h2 className="mda-h2">Prochaines saisons</h2>
            {seasons.length ? (
              <ul className="lt-pay" style={{ listStyle: "none", margin: "8px 0 0", padding: 0 }}>
                {seasons.map((n) => (
                  <li key={n.season} style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "10px 0", borderTop: "1px solid var(--adm-line)", flexWrap: "wrap" }}>
                    <span>
                      <strong>{n.season}</strong>
                      <span className="mda-muted" style={{ display: "block" }}>Équipe {money(n.coachCents)}, ta paie {n.jpCents ? money(n.jpCents) : "pas encore fixée"}</span>
                    </span>
                    <span style={{ textAlign: "right" }}>
                      <strong>{money(n.needCents)}</strong>
                      <span className="mda-muted" style={{ display: "block" }}>{n.toFindCents === null ? "Note l'argent mis de côté pour comparer" : n.toFindCents ? `${money(n.toFindCents)} à trouver avec les inscriptions` : "Déjà couvert"}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mda-muted" style={{ marginTop: 6 }}>Aucune saison suivante n&apos;est encore chiffrée.</p>
            )}
            <p className="mda-sub" style={{ marginBottom: 0 }}>Ces montants viennent de <Link href="/admin/lancement/saison">Lancer un projet</Link>.</p>
          </section>
        </div>
      </div>
    </>
  );
}
