"use client";

import "./plan-maitre-ete-2027.css";
import "./plan-maitre-annee.css";

import { useState } from "react";

import { Tabs } from "@/components/plan-maitre-parts";
import { pyramid, RECRUIT_MAX, RECRUIT_MIN, type AgeCounts } from "@/lib/age-pyramid";
import type { FillKey } from "@/lib/plan-maitre-ete-2027";

/** Effectifs attendus par cohorte et objectif 2018–2019. Seulement des totaux (Loi 25). */
export function AgePyramid({ now, fill, summary = false }: { now: AgeCounts | null; fill?: number; summary?: boolean }) {
  const [own, setOwn] = useState<FillKey>("85");
  const f = fill ?? Number(own) / 100;
  const p = pyramid(now, f);
  const top = Math.max(1, ...p.rows.map((r) => Math.max(r.now ?? 0, r.summer)));
  return (
    <div className="ap">
      <div className="pm-kpis">
        <div className="pm-kpi"><strong>{p.recruits ?? "—"}</strong><span>Filles 2018–2019 aujourd&apos;hui</span><small>{now ? `Inscriptions payées, ${now.season}` : "Inscriptions pas lues"}</small></div>
        <div className="pm-kpi"><strong>{RECRUIT_MIN}–{RECRUIT_MAX}</strong><span>Objectif de recrutement 2018–2019</span><small>20 à 25 par année</small></div>
        <div className="pm-kpi"><strong>{p.toFind === null ? "—" : `${p.toFind}–${p.toFindMax}`}</strong><span>À recruter</span><small data-tone={p.toFind ? "warn" : undefined}>Pour atteindre l&apos;objectif</small></div>
        <div className="pm-kpi"><strong>{Math.round(p.summer * f)} / {Math.round(p.winter * f)}</strong><span>Filles attendues Été / Hiver</span><small>Cœur de l&apos;académie à {Math.round(f * 100)} %</small></div>
      </div>
      {fill === undefined ? <Tabs label="Places remplies" value={own} onChange={setOwn} options={[{ value: "70", label: "70 %" }, { value: "85", label: "85 %" }, { value: "100", label: "100 %" }]} /> : null}
      <div className="pm-table"><table>
        <thead><tr><th scope="col">Année de naissance</th><th scope="col" className="num">Aujourd&apos;hui</th><th scope="col" className="num">Été 2027</th><th scope="col" className="num">Hiver 2027-2028</th><th scope="col">Cible</th>{summary ? null : <th scope="col">Rôle</th>}</tr></thead>
        <tbody>{p.rows.map((r) => (
          <tr key={r.label} data-me={r.year === 2018 || r.year === 2019 || undefined}>
            <th scope="row">{r.label}<span className="pm-track" aria-hidden><i style={{ width: `${((r.now ?? 0) / top) * 100}%` }} /></span></th>
            <td className="num">{r.now ?? "—"}</td>
            <td className="num">{r.summerAt} <small>/ {r.summer}</small></td>
            <td className="num">{r.winterAt} <small>/ {r.winter}</small></td>
            <td>{r.target}</td>
            {summary ? null : <td>{r.role}</td>}
          </tr>
        ))}</tbody>
      </table></div>
      <p className="pm-soft">Été : les {p.summer} places de Rosemère, Saint-Jérôme et l&apos;Élite. Hiver : les {p.winter} places de l&apos;Élite et de la Pré-académie. La répartition par année est une cible de planification.{now?.unknown ? ` ${now.unknown} inscription(s) sans date de naissance valide.` : ""} Seulement des totaux, aucun nom d&apos;enfant.</p>
    </div>
  );
}
