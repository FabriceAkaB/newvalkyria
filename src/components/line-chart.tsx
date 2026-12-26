"use client";

import { useState } from "react";

/** Sans `format` : un nombre entier. Une page serveur ne peut pas passer de fonction à un composant client. */
const count = (n: number) => Math.round(n).toLocaleString("fr-CA");

/** Une courbe pleine, une courbe pointillée pour comparer, une ligne qui suit le doigt et ses chiffres. Un seul axe.
 *  `fit` : l'échelle suit la courbe au lieu de partir de zéro (16 000 abonnés + 30 resteraient une ligne plate) ; les
 *  deux bouts de l'échelle sont alors écrits. `marks` : un trait en bas les jours où il s'est passé quelque chose. */
export function LineChart({ labels, main, compare, format = count, height = 180, mainLabel, compareLabel, fit = false, marks, markLabel }: { labels: string[]; main: number[]; compare?: number[]; format?: (n: number) => string; height?: number; mainLabel: string; compareLabel?: string; fit?: boolean; marks?: number[]; markLabel?: string }) {
  const [at, setAt] = useState<number | null>(null);
  const n = Math.max(1, labels.length - 1);
  const all = [...main, ...(compare ?? []), ...(fit ? [] : [0])];
  const pad = fit ? Math.max(1, (Math.max(...all) - Math.min(...all)) * 0.12) : 0;
  const [lo, hi] = [Math.min(...all) - pad, Math.max(...all, ...(fit ? [] : [1])) + pad];
  const span = hi - lo || 1;
  const x = (i: number) => (i / n) * 100;
  const y = (v: number) => 100 - ((v - lo) / span) * 100;
  const path = (vs: number[]) => vs.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(" ");
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(labels.length - 1, Math.round(((e.clientX - r.left) / r.width) * n))));
  };
  return (
    <figure className="lch" style={{ margin: 0 }}>
      <style>{CSS}</style>
      <div
        className="lch-plot"
        style={{ height }}
        role="img"
        tabIndex={0}
        aria-label={`${mainLabel} : ${labels.map((l, i) => `${l} ${format(main[i])}`).join(", ")}`}
        onPointerMove={move}
        onPointerLeave={() => setAt(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setAt((v) => Math.min(labels.length - 1, (v ?? -1) + 1));
          if (e.key === "ArrowLeft") setAt((v) => Math.max(0, (v ?? labels.length) - 1));
        }}
        onBlur={() => setAt(null)}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <line x1="0" x2="100" y1={fit ? 100 : y(0)} y2={fit ? 100 : y(0)} className="lch-zero" />
          {compare ? <path d={path(compare)} className="lch-b" /> : null}
          <path d={path(main)} className="lch-a" />
        </svg>
        {marks?.map((m, i) => (m ? <span key={labels[i]} className="lch-mark" style={{ left: `${x(i)}%` }} /> : null))}
        {fit && Math.max(...all) > Math.min(...all) ? (
          <span className="lch-range" aria-hidden>
            <i>{format(Math.max(...all))}</i>
            <i>{format(Math.min(...all))}</i>
          </span>
        ) : null}
        {at !== null ? (
          <>
            <span className="lch-rule" style={{ left: `${x(at)}%` }} />
            <span className="lch-dot" style={{ left: `${x(at)}%`, top: `${y(main[at])}%` }} />
            <div className="lch-tip" style={x(at) > 60 ? { right: `${100 - x(at)}%`, marginRight: 10 } : { left: `${x(at)}%`, marginLeft: 10 }}>
              <strong>{labels[at]}</strong>
              <span>
                {mainLabel} : <b>{format(main[at])}</b>
              </span>
              {marks?.[at] ? (
                <span>
                  {markLabel} : <b>{marks[at]}</b>
                </span>
              ) : null}
              {compare ? (
                <span>
                  {compareLabel} : <b>{format(compare[at])}</b>
                </span>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
      <figcaption>
        <span>{labels[0]}</span>
        <span>{labels.at(-1)}</span>
      </figcaption>
    </figure>
  );
}

const CSS = `
.lch-plot { position: relative; outline-offset: 4px; touch-action: pan-y; }
.lch-plot svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.lch-plot path { fill: none; stroke-width: 2; vector-effect: non-scaling-stroke; stroke-linejoin: round; stroke-linecap: round; }
.lch-a { stroke: var(--adm-accent); }
.lch-b { stroke: var(--adm-text-3); stroke-dasharray: 4 4; }
.lch-zero { stroke: var(--adm-line); stroke-width: 1; vector-effect: non-scaling-stroke; }
.lch-rule { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--adm-border); }
.lch-dot { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 999px; background: var(--adm-accent); box-shadow: 0 0 0 2px var(--adm-surface); }
.lch-mark { position: absolute; bottom: 0; width: 2px; height: 10px; margin-left: -1px; border-radius: 2px; background: var(--adm-text-2); }
.lch-range { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: space-between; pointer-events: none; font-size: 0.75rem; color: var(--adm-text-3); }
.lch-range i { font-style: normal; font-variant-numeric: tabular-nums; }
.lch-tip { position: absolute; top: 0; z-index: 2; display: grid; gap: 2px; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--adm-line); background: var(--adm-surface); box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12); font-size: 0.8rem; white-space: nowrap; color: var(--adm-text-2); pointer-events: none; }
.lch-tip strong, .lch-tip b { color: var(--adm-text); font-weight: 600; }
.lch figcaption { display: flex; justify-content: space-between; margin-top: 8px; font-size: 0.78rem; color: var(--adm-text-3); }
`;
