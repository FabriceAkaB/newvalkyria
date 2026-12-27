"use client";

import { Minus, Plus } from "lucide-react";

import { dollars } from "@/lib/launch-calculator";
import { timeLabel } from "@/lib/launch-schedule";
import { DAYS, type SeasonRef } from "@/lib/player-clubs";
import type { PlayTotals } from "@/lib/prelim-play";
import { eveningKey, maxFor, type PlaceSetting, type SlabView } from "@/lib/prelim-schedule";

const s = (n: number) => (n > 1 ? "s" : "");
const gap = (n: number, text: (n: number) => string = String) => (n ? `${n > 0 ? "+" : "−"}${text(Math.abs(n))}` : "pareil");

/** Jouer avec les places : le maximum de chaque soir, une plage libérée, et ce que ça change (JP, 26 déc. 2026). */
export function PrelimPlay({ views, places, seasonKind = "ete", before, after, forgotten, dirty, busy, note, onMax, onStart, onFree, onReset, onKeep }: {
  views: SlabView[]; places: Record<string, PlaceSetting>; seasonKind?: SeasonRef["kind"]; before: PlayTotals; after: PlayTotals; forgotten: number; dirty: boolean; busy: boolean; note: string;
  onMax: (key: string, max: number) => void; onStart: (key: string, start: string) => void; onFree: (id: string) => void; onReset: () => void; onKeep: () => void;
}) {
  const nights = [...new Set(views.map((v) => eveningKey(v.slab)))].map((key) => views.filter((v) => eveningKey(v.slab) === key));
  const rows: [string, string, string, string][] = [
    ["Places offertes", String(before.seats), String(after.seats), gap(after.seats - before.seats)],
    ["Filles attendues", String(before.girls), String(after.girls), gap(after.girls - before.girls)],
    ["À ramener (Potentiel)", String(before.potential), String(after.potential), gap(after.potential - before.potential)],
    ["Places pour de nouvelles familles", String(before.open), String(after.open), gap(after.open - before.open)],
    ["Plages", String(before.slabs), String(after.slabs), gap(after.slabs - before.slabs)],
    ["Terrain par semaine", `${before.hours.toLocaleString("fr-CA", { maximumFractionDigits: 1 })} h`, `${after.hours.toLocaleString("fr-CA", { maximumFractionDigits: 1 })} h`, gap(after.hours - before.hours, (n) => `${n.toLocaleString("fr-CA", { maximumFractionDigits: 1 })} h`)],
    ["Filles en conflit", String(before.conflicts), String(after.conflicts), gap(after.conflicts - before.conflicts)],
    ["Conflits possibles", String(before.maybe), String(after.maybe), gap(after.maybe - before.maybe)]
  ];
  const [m, n] = [before.money, after.money];
  if (m && n) {
    const line = (label: string, a: number, b: number) => rows.push([label, dollars(a), dollars(b), gap(b - a, dollars)]);
    line("Ventes si tout est plein", m.fullCents, n.fullCents);
    line("Ventes avec les filles placées", m.nowCents, n.nowCents);
    line("Terrains et coachs", m.costCents, n.costCents);
    line("Reste si tout est plein", m.fullCents - m.costCents, n.fullCents - n.costCents);
  }
  return (
    <section className="mda-card ps-noprint ps-play" id="jouer">
      <h2 className="mda-h2">Jouer avec les places</h2>
      <p className="ps-soft">Change l&apos;heure de départ ou le maximum d&apos;un soir : les blocs qui suivent se décalent. Libère une plage : ses filles vont dans une autre du même lieu. Rien n&apos;est gardé avant que tu le dises.</p>
      <div className="ps-nights">
        {nights.map((l) => {
          const key = eveningKey(l[0].slab);
          const max = maxFor(l[0].slab, places, seasonKind);
          const first = l.map((v) => v.slab.start).sort()[0];
          return (
            <div key={key}>
              <div className="ps-night">
                <strong>{DAYS[l[0].slab.day]}, {l[0].slab.place}</strong>
                <span className="ps-step" role="group" aria-label={`Maximum par plage, ${DAYS[l[0].slab.day]} ${l[0].slab.place}`}>
                  <button type="button" aria-label="Une place de moins" disabled={max <= 1} onClick={() => onMax(key, max - 1)}><Minus size={16} aria-hidden /></button>
                  <b aria-live="polite">{max}</b>
                  <button type="button" aria-label="Une place de plus" disabled={max >= 60} onClick={() => onMax(key, max + 1)}><Plus size={16} aria-hidden /></button>
                  <small>par plage</small>
                </span>
              </div>
              <label className="ps-start">Le premier bloc commence à
                <input type="time" step={300} className="admin-input" value={first} onChange={(e) => e.target.value && onStart(key, e.target.value)} />
              </label>
              {l.map((v) => (
                <div key={v.slab.id} className="ps-room">
                  <span><b>{timeLabel(v.slab.start)} à {timeLabel(v.slab.end)}</b> {v.slab.label}{v.slab.also?.length ? ` + ${v.slab.also.length} groupe${s(v.slab.also.length)}` : ""}
                    <small style={v.count > max ? { color: "var(--adm-bad)" } : undefined}>{v.count} fille{s(v.count)}, {v.count > max ? `${v.count - max} de trop` : `${max - v.count} place${s(max - v.count)} libre${s(max - v.count)}`}{v.potential.length ? `, ${v.potential.length} à ramener` : ""}</small>
                  </span>
                  <button type="button" className="admin-btn-ghost" aria-label={`Libérer la plage de ${timeLabel(v.slab.start)}, ${DAYS[v.slab.day]} ${v.slab.place}`} onClick={() => onFree(v.slab.id)}>Libérer</button>
                </div>
              ))}
            </div>
          );
        })}
      </div>
      {note ? <p role="status" aria-live="polite">{note}</p> : null}
      {forgotten ? <p style={{ color: "var(--adm-bad)" }}>{forgotten} fille{s(forgotten)} sans plage.</p> : null}
      <div style={{ overflowX: "auto" }}>
        <table className="ps-table ps-diff">
          <thead><tr><th>Ce que ça change</th><th>Avant</th><th>Maintenant</th><th>Écart</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r[0]}><td>{r[0]}</td><td>{r[1]}</td><td><b>{r[2]}</b></td><td>{r[3]}</td></tr>)}</tbody>
        </table>
      </div>
      {after.programs.length ? (
        <ul className="ps-progs">
          {after.programs.map((p) => {
            const old = before.programs.find((x) => x.id === p.id)?.seats ?? 0;
            return <li key={p.id}><strong>{p.name}</strong> : {p.girls} attendue{s(p.girls)} et {p.potential} à ramener, sur {p.seats} places{old !== p.seats ? ` (avant, ${old})` : ""}. Reste {p.open} place{s(p.open)} pour de nouvelles familles. {p.seats === p.sheet ? "Pareil dans sa fiche." : `Sa fiche en vend ${p.sheet}.`}</li>;
          })}
        </ul>
      ) : null}
      {n ? <p className="ps-soft">Prix, séances, terrain et coachs viennent de tes fiches. La trousse, la pub, les taxes et les charges ne sont pas enlevées.{n.unpriced ? ` ${n.unpriced} plage${s(n.unpriced)} sans programme ou sans prix : pas comptée${s(n.unpriced)}.` : ""}</p> : null}
      <div className="ps-row">
        <button type="button" className="admin-btn-primary" disabled={busy || !dirty} onClick={onKeep}>Garder ces changements</button>
        <button type="button" className="admin-btn-ghost" disabled={busy || !dirty} onClick={onReset}>Tout remettre comme avant</button>
      </div>
    </section>
  );
}
