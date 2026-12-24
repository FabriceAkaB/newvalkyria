import { bothRules, type BonusPlan, type PlanLine } from "@/lib/coach-bonus-plan";
import { REPORT_CLOSED_DAYS, REPORT_DAYS } from "@/lib/evening-check";

/** Les règles du bonus en mots simples : les mêmes pour JP et pour le coach. */

const money = (c: number | null) => (c === null ? "montant à venir" : `${(c / 100).toLocaleString("fr-CA", { maximumFractionDigits: 2 })} $`);
const row: React.CSSProperties = { display: "flex", justifyContent: "space-between", gap: 16, padding: "10px 0", borderTop: "1px solid var(--adm-line)" };
const small: React.CSSProperties = { display: "block", color: "var(--adm-text-3)", fontSize: "0.82rem" };
const ul: React.CSSProperties = { listStyle: "none", margin: 0, padding: 0 };

export function BonusPlanRules({ plan }: { plan: BonusPlan }) {
  const both = bothRules(plan, REPORT_DAYS, REPORT_CLOSED_DAYS);
  return (
    <div style={{ display: "grid", gap: 18, gridTemplateColumns: "minmax(0, 1fr)" }}>
      {both.length ? (
        <div>
          <h3 style={{ margin: "0 0 6px", fontSize: "0.95rem" }}>Les deux conditions, obligatoires toutes les deux</h3>
          <ol style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
            {both.slice(0, 2).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ol>
          <small style={{ ...small, marginTop: 6 }}>{both[2]} Tes heures de terrain sont toujours payées.</small>
        </div>
      ) : null}
      <div>
        <h3 style={{ margin: "0 0 6px", fontSize: "0.95rem" }}>Aider les filles</h3>
        <ul style={ul}>
          {plan.tiers.map((t) => (
            <li key={t.helps} style={row}>
              <span>
                {t.helps.toLocaleString("fr-CA")} fois aidé
                {t.perk ? <small style={small}>et {t.perk}</small> : null}
              </span>
              <b style={{ whiteSpace: "nowrap" }}>{money(t.cents)}</b>
            </li>
          ))}
        </ul>
        <small style={small}>Une fille qui te nomme sur la borne à la fin d&apos;une pratique = 1 fois. On reçoit le plus haut palier atteint, pas la somme.</small>
      </div>
      <div>
        <h3 style={{ margin: "0 0 6px", fontSize: "0.95rem" }}>Les autres façons de gagner</h3>
        <ul style={ul}>
          {plan.extras.map((e) => (
            <li key={e.id} style={row}>
              <span>
                {e.label}
                <small style={small}>{e.how}{e.max > 1 ? ` Jusqu'à ${e.max} fois.` : ""}</small>
              </span>
              <b style={{ whiteSpace: "nowrap" }}>{money(e.cents)}</b>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 style={{ margin: "0 0 6px", fontSize: "0.95rem" }}>Pour y avoir droit</h3>
        <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
          {plan.conditions.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Dans « Ma paie » du coach : seulement après l'accord de JP. */
export function CoachPlanCard({ plan, me }: { plan: BonusPlan; me: PlanLine | null }) {
  return (
    <section aria-labelledby="bonus-plan" style={{ marginTop: 32 }}>
      <p className="coach-eyebrow">Bonus · {plan.season}</p>
      <h2 className="coach-title" id="bonus-plan">Ce que tu peux gagner</h2>
      {me?.lost ? (
        <p className="coach-sub" style={{ color: "var(--adm-warn)" }}>{me.late} rapports en retard cette saison, {plan.reports?.maxLate} permis : pas de bonus.</p>
      ) : me && plan.reports && me.late !== null ? (
        <p className="coach-sub">Rapports en retard cette saison : {me.late} sur {plan.reports.maxLate} permis.</p>
      ) : null}
      {me && !me.lost ? <p className="coach-sub">Jusqu&apos;ici : {money(me.totalCents)}{me.next ? `. Encore ${me.toNext} fois pour le palier de ${me.next.helps}` : ""}.</p> : null}
      <div className="coach-card" style={{ marginTop: 12 }}>
        <BonusPlanRules plan={plan} />
      </div>
    </section>
  );
}
