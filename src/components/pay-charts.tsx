"use client";

import { useState } from "react";

import { cash } from "@/components/pay-ui";
import type { PayBar } from "@/lib/pay-plan";

/** Graphiques de Ma paie : un seul axe, des valeurs exactes au survol, au toucher et au clavier, et un tableau à côté. */

export interface PaySeries {
  key: "possible" | "reel" | "objectif" | "autre";
  label: string;
  /** null = rien à montrer à cet endroit. */
  values: (number | null)[];
}
const nice = (max: number) => {
  const base = 10 ** Math.floor(Math.log10(Math.max(1, max)));
  return [1, 2, 2.5, 5, 10].map((k) => k * base).find((x) => x >= max) ?? max;
};
const short = (c: number) => (c >= 100_000 ? `${Math.round(c / 100_000).toLocaleString("fr-CA")} k$` : cash(c));

export function PayLines({ labels, series, height = 250 }: { labels: string[]; series: PaySeries[]; height?: number }) {
  const [at, setAt] = useState<number | null>(null);
  const n = Math.max(1, labels.length - 1);
  const top = nice(Math.max(1, ...series.flatMap((s) => s.values.map((v) => v ?? 0))));
  const x = (i: number) => (labels.length === 1 ? 50 : (i / n) * 100);
  const y = (v: number) => 100 - (v / top) * 100;
  const path = (vs: (number | null)[]) => vs.reduce<string>((d, v, i) => (v === null ? d : `${d}${d && vs[i - 1] !== null && i ? "L" : "M"}${x(i).toFixed(2)},${y(v).toFixed(2)} `), "");
  const main = series[0];
  return (
    <figure className="pc">
      <ul className="pc-legend">
        {series.map((s) => (
          <li key={s.key} data-key={s.key}>
            {s.label}
          </li>
        ))}
      </ul>
      <div className="pc-frame">
        <div className="pc-axis" aria-hidden style={{ height }}>
          {[top, top / 2, 0].map((v) => (
            <span key={v}>{short(v)}</span>
          ))}
        </div>
        <div
          className="pc-plot"
          style={{ height }}
          role="img"
          tabIndex={0}
          aria-label={`${main.label}, cumul : ${labels.map((l, i) => `${l} ${cash(main.values[i] ?? 0)}`).join(", ")}`}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setAt(Math.max(0, Math.min(labels.length - 1, Math.round(((e.clientX - r.left) / r.width) * n))));
          }}
          onPointerLeave={() => setAt(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") setAt((v) => Math.min(labels.length - 1, (v ?? -1) + 1));
            if (e.key === "ArrowLeft") setAt((v) => Math.max(0, (v ?? labels.length) - 1));
          }}
          onBlur={() => setAt(null)}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {[0, 50, 100].map((v) => (
              <line key={v} x1="0" x2="100" y1={v} y2={v} className="pc-grid" />
            ))}
            <path d={`${path(main.values)}L${x(labels.length - 1)},100 L${x(0)},100 Z`} className="pc-area" />
            {[...series].reverse().map((s) => (
              <path key={s.key} d={path(s.values)} className="pc-line" data-key={s.key} />
            ))}
          </svg>
          {at !== null ? (
            <>
              <span className="pc-rule" style={{ left: `${x(at)}%` }} />
              {series.map((s) => (s.values[at] === null ? null : <span key={s.key} className="pc-dot" data-key={s.key} style={{ left: `${x(at)}%`, top: `${y(s.values[at]!)}%` }} />))}
              <div className="pc-tip" style={x(at) > 55 ? { right: `${100 - x(at)}%`, marginRight: 12 } : { left: `${x(at)}%`, marginLeft: 12 }}>
                <strong>{labels[at]}</strong>
                {series.map((s) => (s.values[at] === null ? null : (
                  <span key={s.key} data-key={s.key}>
                    {s.label} <b>{cash(s.values[at]!)}</b>
                  </span>
                )))}
              </div>
            </>
          ) : null}
        </div>
      </div>
      <figcaption>
        <span>{labels[0]}</span>
        {labels.length > 6 ? <span>{labels[Math.floor(labels.length / 2)]}</span> : null}
        {labels.length > 1 ? <span>{labels.at(-1)}</span> : null}
      </figcaption>
    </figure>
  );
}

/** Brut et net côte à côte ; toucher une barre ouvre le détail. */
export function PayBars({ bars, onOpen }: { bars: PayBar[]; onOpen: (b: PayBar) => void }) {
  const top = Math.max(1, ...bars.map((b) => b.grossCents + b.dividendCents));
  const [at, setAt] = useState<string | null>(null);
  const on = bars.find((b) => b.key === at) ?? null;
  return (
    <div className="pb">
      <ul className="pc-legend">
        <li data-key="brut">Brut</li>
        <li data-key="possible">Dans tes poches</li>
      </ul>
      <p className="pb-read" role="status">
        {on ? (
          <>
            {on.label} : <b>{cash(on.grossCents + on.dividendCents)}</b> brut, <b>{cash(on.netCents)}</b> net
          </>
        ) : (
          "Touche une barre pour voir le détail."
        )}
      </p>
      <div className="pb-bars" onPointerLeave={() => setAt(null)}>
        {bars.map((b) => (
          <button key={b.key} type="button" aria-label={`${b.label} : ${cash(b.grossCents + b.dividendCents)} brut, ${cash(b.netCents)} net. Ouvrir le détail.`} onPointerEnter={() => setAt(b.key)} onFocus={() => setAt(b.key)} onClick={() => onOpen(b)}>
            <span data-key="brut" style={{ height: `${((b.grossCents + b.dividendCents) / top) * 100}%` }} />
            <span data-key="possible" style={{ height: `${(b.netCents / top) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="pb-ends">
        <span>{bars[0]?.label}</span>
        {bars.length > 1 ? <span>{bars.at(-1)?.label}</span> : null}
      </div>
    </div>
  );
}

/** Où va chaque 100 $ : une barre par destination, de la plus grosse à la plus petite. */
export function Split({ parts, total }: { parts: { key: string; label: string; cents: number }[]; total: number }) {
  if (!total) return <p className="sb-note">Rien à répartir : aucune paie dans cette période.</p>;
  const top = Math.max(...parts.map((p) => p.cents));
  return (
    <ul className="ps">
      {[...parts].sort((a, b) => b.cents - a.cents).map((p) => (
        <li key={p.key}>
          <span>{p.label}</span>
          <b>{((p.cents / total) * 100).toLocaleString("fr-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $</b>
          <i aria-hidden data-main={p.key === "net" || undefined} style={{ width: `${Math.max(1, (p.cents / top) * 100)}%` }} />
        </li>
      ))}
    </ul>
  );
}
