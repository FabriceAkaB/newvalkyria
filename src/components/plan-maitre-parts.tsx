"use client";

import { AlertTriangle, ChevronRight, Info } from "lucide-react";
import { Fragment, type ReactNode } from "react";

import { fmtCAD } from "@/lib/plan-maitre-ete-2027";

/** Petites pièces du Plan maître, partagées avec la paie et l'hypothèque. */

export function Tabs<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="pm-card pm-tabs" role="group" aria-label={label}>
      <span className="pm-tabs-label">{label}</span>
      <div>{options.map((o) => <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}</div>
    </div>
  );
}
export function Switch({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return <label className="pm-card pm-switch"><input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} /><i aria-hidden /><span>{children}</span></label>;
}
export function Kpi({ value, label, sub, tone, href }: { value: string; label: string; sub: string; tone?: "good" | "warn" | "bad"; href: string }) {
  return <a className="pm-kpi" href={href}><strong>{value}</strong><span>{label}</span><small data-tone={tone}>{sub}</small></a>;
}
export function Note({ title, tone, children }: { title: string; tone?: "warn"; children: ReactNode }) {
  const Icon = tone ? AlertTriangle : Info;
  return <div className="pm-note" data-tone={tone}><Icon size={18} aria-hidden /><div><strong>{title}</strong><p>{children}</p></div></div>;
}
export function Bars({ rows, show = fmtCAD }: { show?: (n: number) => string; rows: { id: string; label: string; value: number; meta: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <div className="pm-card pm-bars">
      {rows.map((r) => (
        <div key={r.id}>
          <span>{r.label}</span>
          <span className="pm-track" aria-hidden><i data-bad={r.value < 0 || undefined} style={{ width: `${(Math.abs(r.value) / max) * 100}%` }} /></span>
          <span className="pm-bar-num"><b>{show(r.value)}</b><small>{r.meta}</small></span>
        </div>
      ))}
    </div>
  );
}
/** Un chiffre s'ouvre toujours sur ses lignes : le bouton est dans la première case, le détail juste dessous. */
export function OpenRow({ id, open, onToggle, name, sub, cells, span, children }: { id: string; open: boolean; onToggle: (id: string) => void; name: string; sub?: string; cells: ReactNode; span: number; children: ReactNode }) {
  return (
    <Fragment>
      <tr>
        <th scope="row"><button type="button" className="pm-open" aria-expanded={open} aria-controls={`pm-${id}`} onClick={() => onToggle(id)}><ChevronRight size={16} aria-hidden /><span>{name}{sub ? <small>{sub}</small> : null}</span></button></th>
        {cells}
      </tr>
      {open ? <tr className="pm-detail" id={`pm-${id}`}><td colSpan={span}>{children}</td></tr> : null}
    </Fragment>
  );
}
export function Lines({ lines, total }: { lines: { label: string; how?: string; amount: number | null }[]; total?: { label: string; amount: number } }) {
  if (!lines.length) return <p className="pm-soft">Rien à montrer ici.</p>;
  return (
    <dl className="pm-lines">
      {lines.map((l, i) => <div key={`${l.label}-${i}`}><dt>{l.label}{l.how ? <small>{l.how}</small> : null}</dt><dd>{l.amount === null ? "à remplir" : fmtCAD(l.amount)}</dd></div>)}
      {total ? <div className="pm-lines-total"><dt>{total.label}</dt><dd>{fmtCAD(total.amount)}</dd></div> : null}
    </dl>
  );
}
