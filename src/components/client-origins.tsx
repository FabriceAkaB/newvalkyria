"use client";

import { useMemo, useState } from "react";

import { originOf, STAGES, type ClientRow } from "@/lib/social-evolution";

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const money = (c: number) => (c / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
const PAGE = 25;

/** Qui est venu d'où : une ligne par famille, filtrée par provenance et par étape. */
export function ClientOrigins({ rows, showMoney }: { rows: ClientRow[]; showMoney: boolean }) {
  const [origin, setOrigin] = useState("");
  const [stage, setStage] = useState("");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const origins = useMemo(() => [...new Set(rows.map(originOf))].sort((a, b) => a.localeCompare(b, "fr")), [rows]);
  const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const list = rows.filter((r) => (!origin || originOf(r) === origin) && (!stage || r.stage === stage) && (!q.trim() || strip(`${r.name} ${r.children.join(" ")}`).includes(strip(q.trim()))));
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setShown(PAGE);
  };
  return (
    <section className="sb-card">
      <div className="sb-card-head"><h2>Qui est venu d&apos;où</h2><span className="sb-muted">{list.length} famille{list.length > 1 ? "s" : ""}</span></div>
      <div className="ev-filters">
        <label>Provenance<select className="sb-input" value={origin} onChange={(e) => reset(setOrigin)(e.target.value)}><option value="">Toutes</option>{origins.map((o) => <option key={o}>{o}</option>)}</select></label>
        <label>Étape<select className="sb-input" value={stage} onChange={(e) => reset(setStage)(e.target.value)}><option value="">Toutes</option>{STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        <label>Nom<input className="sb-input" type="search" value={q} onChange={(e) => reset(setQ)(e.target.value)} /></label>
      </div>
      {!list.length ? <p className="sb-empty">Aucune famille avec ces choix.</p> : null}
      <ul className="ev-clients">
        {list.slice(0, shown).map((r) => (
          <li key={r.family}>
            <div>
              <strong>{r.name}</strong>
              {r.children.length ? <span>{r.children.join(", ")}</span> : null}
            </div>
            <div>
              <b>{originOf(r)}</b>
              <span>{day(r.day)}{!r.network && r.detail && r.scope === "academie" ? ` · ${r.detail}` : ""}</span>
              {r.hint ? <span>Vidéo sortie juste avant : {r.hint.url ? <a href={r.hint.url} target="_blank" rel="noreferrer">{r.hint.title}</a> : r.hint.title}</span> : null}
            </div>
            <div>
              <span className="ev-stage" data-stage={r.stage}>{STAGES.find((s) => s.id === r.stage)!.label}</span>
              {showMoney && r.cents ? <span>{money(r.cents)} reçus</span> : null}
            </div>
          </li>
        ))}
      </ul>
      {list.length > shown ? <button type="button" className="sb-btn" onClick={() => setShown((n) => n + 50)}>Voir plus</button> : null}
    </section>
  );
}
