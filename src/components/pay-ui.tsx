"use client";

import { useState } from "react";

import { monthName, readCents, show } from "@/lib/pay-format";

export * from "@/lib/pay-format";

/** Petites pièces de Ma paie, partagées par ses écrans. */

/** Un montant en dollars ; vide = `null`. Se remet à jour quand la valeur change d'ailleurs (« Rien cette saison »). */
export function Amount({ label, value, placeholder, onChange, bare }: { label: string; value: number | null; placeholder?: string; onChange: (c: number | null) => void; bare?: boolean }) {
  const [text, setText] = useState(show(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (readCents(text) !== value) setText(show(value));
  }
  return (
    <label className="sb-field">
      {bare ? null : <span>{label}</span>}
      <span className="sb-input">
        <input className="admin-input" inputMode="decimal" aria-label={bare ? label : undefined} value={text} placeholder={placeholder} onChange={(e) => (setText(e.target.value), onChange(readCents(e.target.value)))} />
        <small>$</small>
      </span>
    </label>
  );
}

export function MonthSelect({ label, value, months, onChange }: { label: string; value: string; months: string[]; onChange: (m: string) => void }) {
  return (
    <label className="sb-field">
      <span>{label}</span>
      <select className="admin-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {months.map((m) => (
          <option key={m} value={m}>
            {monthName(m)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Un pourcentage écrit en chiffres ordinaires (« 4,5 ») ; vide = `null`. */
export function Percent({ label, value, onChange, max = 100, hint }: { label: string; value: number | null; onChange: (x: number | null) => void; max?: number; hint?: string }) {
  const text = (v: number | null) => (v === null ? "" : String(Math.round(v * 1e6) / 1e4).replace(".", ","));
  const [draft, setDraft] = useState(text(value));
  const [seen, setSeen] = useState(value);
  const parse = (s: string) => {
    const n = Number(s.replace(",", ".").replace(/[\s%]/g, ""));
    return s.trim() === "" || !Number.isFinite(n) || n < 0 || n > max ? null : Math.round(n * 1e4) / 1e6;
  };
  if (seen !== value) {
    setSeen(value);
    if (parse(draft) !== value) setDraft(text(value));
  }
  return (
    <label className="sb-field">
      <span>{label}</span>
      <span className="sb-input">
        <input className="admin-input" inputMode="decimal" value={draft} onChange={(e) => (setDraft(e.target.value), onChange(parse(e.target.value)))} />
        <small>%</small>
      </span>
      {hint ? <small>{hint}</small> : null}
    </label>
  );
}
