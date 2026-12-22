"use client";

import { ChevronDown } from "lucide-react";

import { dollars } from "@/lib/launch-calculator";
import { bestMoves, type OverviewCategory } from "@/lib/launch-overview";
import type { SectionKey } from "@/lib/season-launch";

/** Ce qui entre et ce qui sort, par catégorie ; un clic ouvre le détail et les autres façons de faire. */

const effect = (c: number | null) => (c === null ? "" : `${c >= 0 ? "+" : "−"}${dollars(Math.abs(c))}`);

function Category({ c, share, go }: { c: OverviewCategory; share: number; go: (s: SectionKey) => void }) {
  const unknown = c.rows.filter((r) => r.cents === null).length;
  return (
    <details className="sl-prod lo-cat">
      <summary>
        <span style={{ minWidth: 0 }}>
          <strong>{c.label}</strong>
          <small>
            {c.cents > 0 && share >= 0.01 ? `${Math.round(share * 100)} % du total` : ""}
            {unknown ? `${c.cents > 0 && share >= 0.01 ? " · " : ""}${unknown} montant${unknown > 1 ? "s" : ""} à trouver` : ""}
          </small>
        </span>
        <span className="sl-amt">
          <b>{c.cents === 0 && unknown ? "—" : dollars(c.cents)}</b>
        </span>
        <ChevronDown size={16} aria-hidden />
      </summary>
      <div className="lo-in">
        {c.rows.length ? (
          <ul className="lo-rows">
            {c.rows.map((r, i) => (
              <li key={i}>
                <span>
                  {r.label}
                  {r.detail ? <small>{r.detail}</small> : null}
                </span>
                <b>{r.cents === null ? "à trouver" : dollars(r.cents)}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mda-muted" style={{ margin: 0 }}>Rien pour l&apos;instant.</p>
        )}
        {c.options.length ? (
          <>
            <h4>Autres façons de faire</h4>
            <ul className="lo-opts">
              {c.options.map((o) => (
                <li key={o.title}>
                  <span>
                    <strong>{o.title}</strong>
                    <small>{o.why}</small>
                    <small>Attention : {o.watch}</small>
                  </span>
                  <b data-neg={(o.effectCents ?? 0) < 0 || undefined}>{effect(o.effectCents)}</b>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <button type="button" className="admin-btn-ghost sl-add" onClick={() => go(c.section)}>
          Changer les montants
        </button>
      </div>
    </details>
  );
}

export function LaunchOverview({ list, leftCents, go }: { list: OverviewCategory[]; leftCents: number; go: (s: SectionKey) => void }) {
  const moves = bestMoves(list);
  return (
    <section className="mda-card lo">
      <style>{CSS}</style>
      {(["in", "out"] as const).map((side) => {
        const cats = list.filter((c) => c.side === side);
        const sum = cats.reduce((s, c) => s + c.cents, 0);
        return (
          <div key={side} className="lo-side">
            <h2 className="mda-h2">
              {side === "in" ? "Ce qui entre" : "Ce qui sort"} <span>{dollars(sum)}</span>
            </h2>
            {cats.map((c) => (
              <Category key={c.key} c={c} share={sum > 0 ? c.cents / sum : 0} go={go} />
            ))}
          </div>
        );
      })}
      <p className="lo-left">
        Reste dans la compagnie <strong style={{ color: leftCents >= 0 ? "var(--adm-good)" : "var(--adm-bad)" }}>{dollars(leftCents)}</strong>
      </p>
      {moves.length ? (
        <div>
          <h3 className="sl-h3">Les {moves.length} idées qui changent le plus le résultat</h3>
          <ul className="lo-opts">
            {moves.map((o) => (
              <li key={o.title}>
                <span>
                  <strong>{o.title}</strong>
                  <small>{o.category}. {o.why}</small>
                </span>
                <b>{effect(o.effectCents)}</b>
              </li>
            ))}
          </ul>
          <p className="sl-note">Chaque effet est calculé seul, sur tes chiffres du moment. Ils ne s&apos;additionnent pas tous.</p>
        </div>
      ) : null}
    </section>
  );
}

const CSS = `
.admin-shell .lo { display: grid; gap: 20px; }
.admin-shell .lo-side { display: grid; gap: 8px; }
.admin-shell .lo-side h2 { display: flex; justify-content: space-between; margin: 0; font-variant-numeric: tabular-nums; }
.admin-shell .lo-cat summary small { color: var(--adm-text-3); }
.admin-shell .lo-in { display: grid; gap: 12px; padding: 4px 12px 14px; }
.admin-shell .lo-in h4 { margin: 4px 0 0; font-size: 0.88rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .lo-in .sl-add { justify-self: start; }
.admin-shell .lo-rows, .admin-shell .lo-opts { list-style: none; margin: 0; padding: 0; }
.admin-shell .lo-rows li, .admin-shell .lo-opts li { display: flex; justify-content: space-between; gap: 16px; padding: 8px 0; border-top: 1px solid var(--adm-line); font-size: 0.88rem; }
.admin-shell .lo-rows span, .admin-shell .lo-opts span { display: grid; gap: 2px; min-width: 0; }
.admin-shell .lo small { color: var(--adm-text-3); }
.admin-shell .lo-rows b, .admin-shell .lo-opts b { white-space: nowrap; font-variant-numeric: tabular-nums; }
.admin-shell .lo-opts b { color: var(--adm-good); }
.admin-shell .lo-opts b[data-neg] { color: var(--adm-warn); }
.admin-shell .lo-left { display: flex; justify-content: space-between; margin: 0; padding-top: 14px; border-top: 1px solid var(--adm-line); font-weight: 600; font-variant-numeric: tabular-nums; }
`;
