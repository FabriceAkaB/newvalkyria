import Link from "next/link";

import { BonusPaidButton, BonusPlanEditor, BonusTiersForm } from "@/components/admin-coach-bonus";
import { BonusBar, tierMoney } from "@/components/coach-bonus-section";
import { requireAdmin } from "@/lib/admin-auth";
import { planApplies, planLines, planMaxCents } from "@/lib/coach-bonus-plan";
import { getBonusBoard, getBonusPlan } from "@/lib/coach-bonus-repo";
import { BONUS_RULES } from "@/lib/coach-bonus";
import { getPayBanks } from "@/lib/coach-pay-repo";
import { getCoaches } from "@/lib/coaches-repo";
import { getAllContracts } from "@/lib/employee-contracts";

export const metadata = { title: "Argent des employés — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const money = (c: number | null) => (c === null ? "—" : `${(c / 100).toLocaleString("fr-CA", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })} $`);
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const num: React.CSSProperties = { textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Tout l'argent de chaque employé au même endroit (JP, 20 déc. 2026 : « qui a quoi et comment ») : taux, gagné, versé,
 *  prochaine paie, bonus de saison, contrat ; puis le barème du bonus et la grille « qui a aidé qui ». */
export default async function EmployeeMoneyPage() {
  await requireAdmin({ roles: ["admin"] });
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const [coaches, banks, board, contracts, plan] = await Promise.all([getCoaches(), getPayBanks(today), getBonusBoard(today), getAllContracts().catch(() => []), getBonusPlan()]);
  const bankOf = new Map(banks.map((b) => [b.coachId, b.bank]));
  const bonusOf = new Map((board?.coaches ?? []).map((c) => [c.coachId, c]));
  const people = coaches.filter((c) => bonusOf.has(c.id) || (bankOf.has(c.id) && !/démo|demo/i.test(`${c.first_name} ${c.last_name}`)));
  const rows = people.map((c) => ({
    c,
    bank: bankOf.get(c.id) ?? null,
    bonus: bonusOf.get(c.id) ?? null,
    contract: contracts.find((k) => k.status !== "cancelled" && plain(k.employee_name).includes(plain(c.first_name)) && plain(k.employee_name).includes(plain(c.last_name).split(/[\s-]/)[0])) ?? null
  }));
  const total = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0);
  const payDate = banks[0]?.bank.current.payDate ?? null;
  const tiers = board?.settings.tiers ?? [];
  const missing = tiers.filter((t) => t.cents === null);
  const girls = new Map<string, { name: string; by: Map<string, number>; total: number }>();
  for (const b of board?.coaches ?? []) {
    for (const g of b.girls) {
      const row = girls.get(g.id) ?? { name: g.name, by: new Map<string, number>(), total: 0 };
      row.by.set(b.coachId, g.count);
      row.total += g.count;
      girls.set(g.id, row);
    }
  }
  const grid = [...girls.entries()].sort((a, b) => b[1].total - a[1].total || a[1].name.localeCompare(b[1].name, "fr"));

  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <header>
          <p className="mda-eyebrow">Paie, bonus et contrats au même endroit</p>
          <h1 className="mda-h1">Argent des employés</h1>
          <p className="mda-lead">
            {payDate ? `Paie du ${day(payDate)} : ${money(total((r) => r.bank?.current.totalCents ?? 0))} pour toute l'équipe. ` : ""}
            Gagné et pas encore versé : {money(total((r) => r.bank?.owed.cents ?? 0))}.
          </p>
        </header>

        <div className="admin-table-wrap" style={{ marginTop: 16 }}>
          <table className="admin-table">
            <thead>
              <tr>
                <th>Employé</th>
                <th style={num}>Taux</th>
                <th style={num}>Gagné à ce jour</th>
                <th style={num}>Déjà versé</th>
                <th style={num}>Prochaine paie</th>
                <th style={num}>À venir</th>
                <th style={num}>Bonus de saison</th>
                <th>Contrat</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ c, bank, bonus, contract }) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/admin/entraineurs/${c.id}`} style={{ color: "var(--adm-text)", fontWeight: 600 }}>
                      {c.first_name} {c.last_name}
                    </Link>
                    <span className="mda-muted" style={{ display: "block", fontSize: "0.78rem" }}>{c.role}</span>
                  </td>
                  <td style={num}>{money(c.default_hourly_rate_cents)} / h</td>
                  <td style={num}>{bank ? money(bank.accumulated.cents) : "—"}</td>
                  <td style={num}>{bank ? money(bank.paid.cents) : "—"}</td>
                  <td style={{ ...num, fontWeight: 600 }}>{bank ? money(bank.current.totalCents) : "—"}</td>
                  <td style={num}>{bank ? money(bank.upcoming.cents) : "—"}</td>
                  <td style={num}>
                    {bonus ? (
                      <>
                        {bonus.paid ? `${money(bonus.paid.cents)} versé` : bonus.progress.reached ? tierMoney(bonus.progress.reached) : "0 $"}
                        <span className="mda-muted" style={{ display: "block", fontSize: "0.78rem" }}>{bonus.count} fois aidé</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{contract ? <Link href="/admin/contrats">{contract.status === "signed" ? "Signé" : "À signer"}</Link> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mda-muted" style={{ marginTop: 8, fontSize: "0.8rem" }}>
          Le détail de chaque séance est dans <Link href="/admin/entraineurs/paie">Paie</Link>. Le bonus est aussi dans le <Link href="/admin/revenus/responsable">Responsable financier</Link>.
        </p>

        {plan && board ? (
          <section id="plan" style={{ marginTop: 32, scrollMarginTop: 80 }}>
            <h2 className="mda-h">Bonus des coachs, {plan.season}</h2>
            <p className="mda-muted" style={{ marginTop: 4 }}>
              {plan.approvedAt ? `Approuvé le ${day(plan.approvedAt)} : chaque coach le voit sous « Ma paie ».` : "Proposition : aucun coach ne la voit tant que tu ne l'approuves pas."}
            </p>
            <div className="admin-table-wrap" style={{ marginTop: 12 }}>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{planApplies(plan, board.seasonLabel) ? "Qui a quoi" : "Qui aurait quoi, au rythme de cette saison"}</th>
                    <th style={num}>Total</th>
                    <th style={num}>Fois aidé</th>
                    <th style={num}>Palier</th>
                    <th style={num}>Autres gains</th>
                  </tr>
                </thead>
                <tbody>
                  {planLines(plan, board.coaches, !planApplies(plan, board.seasonLabel)).map((l) => (
                    <tr key={l.coachId}>
                      <td>
                        <strong>{l.name}</strong>
                        <span className="mda-muted" style={{ display: "block", fontSize: "0.78rem" }}>{l.next ? `encore ${l.toNext} fois pour ${money(l.next.cents)}` : "plus haut palier"}</span>
                      </td>
                      <td style={{ ...num, fontWeight: 600 }}>{money(l.totalCents)}</td>
                      <td style={num}>{l.helps}</td>
                      <td style={num}>{l.tier ? `${l.tier.helps} fois : ${money(l.tier.cents)}` : "aucun"}</td>
                      <td style={num}>{l.extras.length ? money(l.extrasCents) : "à gagner"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mda-muted" style={{ marginTop: 8 }}>
              Au maximum, si les {board.coaches.length} coachs gagnent absolument tout : {money(planMaxCents(plan, board.coaches.length))} en argent, plus les formations.
            </p>
            <BonusPlanEditor key={JSON.stringify(plan)} plan={plan} coaches={board.coaches.map((c) => ({ id: c.coachId, name: c.name }))} noting={planApplies(plan, board.seasonLabel)} />
          </section>
        ) : null}

        {board ? (
          <section id="bonus" style={{ marginTop: 32, scrollMarginTop: 80 }}>
            <h2 className="mda-h">Bonus de saison : aider les filles</h2>
            <p className="mda-muted" style={{ marginTop: 4 }}>
              {board.seasonLabel}, compté du {day(board.from)} au {day(board.endsOn)}, à verser avec la paie du {day(board.payDate)}.
            </p>
            {missing.length ? (
              <p style={{ color: "var(--adm-warn)", margin: "8px 0 0" }}>
                {missing.length === 1 ? "Un palier n'a" : `${missing.length} paliers n'ont`} pas encore de montant. Les coachs voient « montant à venir » tant que ce n&apos;est pas fixé.
              </p>
            ) : null}

            <div className="mda-cols-2" style={{ marginTop: 12 }}>
              <div className="mda-card">
                <h3 style={{ margin: "0 0 10px", fontSize: "0.95rem" }}>Le barème</h3>
                <BonusTiersForm tiers={tiers} />
              </div>
              <div className="mda-card">
                <h3 style={{ margin: "0 0 10px", fontSize: "0.95rem" }}>Ce que ça coûte</h3>
                <dl style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "8px 16px", margin: 0 }}>
                  <dt>Déjà gagné aujourd&apos;hui</dt>
                  <dd style={{ ...num, margin: 0, fontWeight: 600 }}>{money(board.cost.earned)}</dd>
                  <dt>À la fin de la saison, au rythme actuel</dt>
                  <dd style={{ ...num, margin: 0, fontWeight: 600 }}>{money(board.cost.projected)}</dd>
                  <dt>Maximum possible (tous au plus haut palier)</dt>
                  <dd style={{ ...num, margin: 0, fontWeight: 600 }}>{money(board.cost.max)}</dd>
                </dl>
                <h3 style={{ margin: "16px 0 6px", fontSize: "0.95rem" }}>La règle, la même pour tous</h3>
                <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4, fontSize: "0.85rem", color: "var(--adm-text-2)" }}>
                  {BONUS_RULES.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", marginTop: 16 }}>
              {board.coaches.map((b) => (
                <div key={b.coachId} className="mda-card" style={{ margin: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
                    <strong>{b.name}</strong>
                    <span style={{ fontVariantNumeric: "tabular-nums" }}>
                      <strong style={{ fontSize: "1.4rem" }}>{b.count}</strong> fois
                    </span>
                  </div>
                  <p className="mda-muted" style={{ margin: "2px 0 10px", fontSize: "0.8rem" }}>
                    {b.girls.length} fille{b.girls.length > 1 ? "s" : ""} en {b.practices} pratique{b.practices > 1 ? "s" : ""}
                    {b.projected !== null ? ` · environ ${b.projected} fois à la fin, au rythme actuel` : ""}
                  </p>
                  <BonusBar count={b.count} tiers={tiers} />
                  {b.paid || (today > board.endsOn && b.progress.cents) ? (
                    <div style={{ marginTop: 10 }}>
                      <BonusPaidButton seasonId={board.seasonId} coachId={b.coachId} name={b.name} cents={b.paid?.cents ?? b.progress.cents ?? 0} paid={Boolean(b.paid)} />
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            <h3 className="mda-h" style={{ marginTop: 28 }}>Qui a aidé qui</h3>
            <p className="mda-muted" style={{ marginTop: 4 }}>Chaque case : combien de fois la fille a nommé ce coach sur la borne. {grid.length} filles.</p>
            {grid.length ? (
              <div className="admin-table-wrap" style={{ marginTop: 8, maxHeight: 560, overflow: "auto" }}>
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Joueuse</th>
                      {board.coaches.map((b) => (
                        <th key={b.coachId} style={num}>{b.name}</th>
                      ))}
                      <th style={num}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grid.map(([id, g]) => (
                      <tr key={id}>
                        <td>{g.name}</td>
                        {board.coaches.map((b) => (
                          <td key={b.coachId} style={{ ...num, color: g.by.get(b.coachId) ? "var(--adm-text)" : "var(--adm-text-3)" }}>{g.by.get(b.coachId) ?? "·"}</td>
                        ))}
                        <td style={{ ...num, fontWeight: 600 }}>{g.total}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr style={{ fontWeight: 700 }}>
                      <td>Total</td>
                      {board.coaches.map((b) => (
                        <td key={b.coachId} style={num}>{b.count}</td>
                      ))}
                      <td style={num}>{board.coaches.reduce((s, b) => s + b.count, 0)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}
