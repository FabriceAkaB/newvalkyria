import { BonusPlanEditor } from "@/components/admin-coach-bonus";
import { planApplies, planLines, planMaxCents, type BonusPlan } from "@/lib/coach-bonus-plan";
import type { BonusBoard } from "@/lib/coach-bonus-repo";

/** Le plan de bonus des coachs, montré à deux endroits : Prochaine saison et Argent des employés (admin seulement). */

const money = (c: number | null) => (c === null ? "—" : `${(c / 100).toLocaleString("fr-CA", { maximumFractionDigits: 2 })} $`);
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const num: React.CSSProperties = { textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };

export function BonusPlanBody({ plan, board }: { plan: BonusPlan; board: BonusBoard }) {
  return (
    <>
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
    </>
  );
}
