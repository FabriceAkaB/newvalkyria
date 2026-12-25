"use client";

import { useState } from "react";

import { Amount, day, MonthSelect, monthName } from "@/components/pay-ui";
import { dollars } from "@/lib/launch-calculator";
import { addMonths } from "@/lib/launch-cash";
import { monthsOf, type Hypothesis, type SalaryBlock, type SalaryPlan, type SalarySeason, type SeasonNumbers } from "@/lib/salary-18";
import { programsOf, rateOf, type SalaryInput } from "@/lib/salary-season";

/** D'où vient l'argent qui paie JP : chaque saison, ses coûts, ses dates, et le mode hypothèse. */

const SOURCE: Record<SalarySeason["source"], (s: SalarySeason) => string> = {
  lancement: () => "Chiffres de ton lancement",
  estimation: (s) => `Estimation : comme ${s.from}`,
  ecrit: () => "Chiffres écrits par toi",
  vide: () => "Pas encore chiffrée",
  cours: () => "L'argent déjà en banque, une fois les factures payées"
};

const PCTS = [50, 60, 70, 80, 90, 100];
/** « Et si mes programmes étaient remplis à 70 % ? » : tous d'un coup, puis un par un, simulations comprises. */
export function HypothesisCard({ input, h, real, now, onChange }: { input: SalaryInput; h: Hypothesis; real: number; now: number; onChange: (p: Partial<Hypothesis>) => void }) {
  const packs = input.packs.map((p) => ({ season: p.season, list: programsOf(p) })).filter((p) => p.list.length);
  const diff = now - real;
  return (
    <section className="mda-card sb-hypo">
      <h2>Et si tous tes programmes étaient remplis à…</h2>
      <div className="sb-mode" role="group" aria-label="Remplissage de tous les programmes">
        {PCTS.map((x) => (
          <button key={x} type="button" aria-pressed={Math.round(h.fill * 100) === x} onClick={() => onChange({ fill: x / 100 })}>
            {x} %
          </button>
        ))}
      </div>
      <p>
        {diff === 0 ? "Ça donne le même salaire que ton lancement." : <>Ça te paie <b>{dollars(Math.abs(diff))}</b> de {diff > 0 ? "plus" : "moins"} que ton lancement ({dollars(real)} de salaire).</>} Ton lancement ne bouge pas.
      </p>
      {packs.map((p) => (
        <details key={p.season}>
          <summary>Régler chaque programme ({p.season})</summary>
          <ul className="sb-lines">
            {p.list.map((x) => {
              const rate = Math.round(rateOf(h, x) * 100);
              return (
                <li key={x.id}>
                  <span>
                    {x.name}
                    <small>
                      {rate ? `${Math.floor((x.capacity * rate) / 100 + 1e-9)} sur ${x.capacity} places` : "Pas compté"}
                      {x.counted ? "" : ", simulation"}
                    </small>
                  </span>
                  <select className="admin-input" aria-label={`Remplissage de ${x.name}`} value={x.id in h.programs ? String(rate) : "tous"} onChange={(e) => {
                    const programs = { ...h.programs };
                    if (e.target.value === "tous") delete programs[x.id];
                    else programs[x.id] = Number(e.target.value) / 100;
                    onChange({ programs });
                  }}>
                    <option value="tous">{x.counted ? `Comme les autres (${Math.round(h.fill * 100)} %)` : "Pas compté"}</option>
                    {x.counted ? <option value="0">Pas compté</option> : null}
                    {PCTS.map((n) => (
                      <option key={n} value={n}>
                        {n} %
                      </option>
                    ))}
                  </select>
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </section>
  );
}

/** Les dates d'une saison : ventes et pratiques vivent dans son lancement, le premier mois payé dans le plan de salaire. */
export function Dates({ b, min, last, plan, onPlan, onSave }: { b: SalaryBlock; min: string; last: boolean; plan: SalaryPlan; onPlan: (p: Partial<SalaryPlan>) => void; onSave: (d: { opensOn: string; startsOn: string; endsOn: string }) => Promise<string | null> }) {
  const s = b.season;
  const [d, setD] = useState({ opensOn: s.opensOn, startsOn: s.startsOn, endsOn: s.endsOn });
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = d.opensOn !== s.opensOn || d.startsOn !== s.startsOn || d.endsOn !== s.endsOn;
  const field = (label: string, k: keyof typeof d) => (
    <label className="sb-field">
      <span>{label}</span>
      <input className="admin-input" type="date" value={d[k]} onChange={(e) => (setNote(null), setD((x) => ({ ...x, [k]: e.target.value })))} />
    </label>
  );
  return (
    <details>
      <summary>Changer les dates</summary>
      <div className="sb-nums">
        <MonthSelect label="Elle te paie à partir de" value={b.window.from} months={[...new Set([...monthsOf(min, addMonths(min, 14)), b.window.from])].sort()} onChange={(m) => onPlan({ payFrom: { ...plan.payFrom, [s.label]: m } })} />
        {last ? <MonthSelect label="Jusqu'à" value={b.window.to} months={monthsOf(b.window.from, addMonths(b.window.from, 11))} onChange={(payTo) => onPlan({ payTo })} /> : null}
        {field("Ouverture des ventes", "opensOn")}
        {field("Première pratique", "startsOn")}
        {field("Dernière pratique", "endsOn")}
      </div>
      <div className="sb-quick">
        <button type="button" className="admin-btn-primary" disabled={!changed || busy || !d.opensOn || !d.startsOn || !d.endsOn} onClick={async () => {
          setBusy(true);
          setNote((await onSave(d)) ?? "Dates enregistrées dans ton lancement.");
          setBusy(false);
        }}>
          Enregistrer les dates
        </button>
        {plan.payFrom[s.label] || (last && plan.payTo) ? (
          <button type="button" className="admin-btn-ghost" onClick={() => {
            const payFrom = { ...plan.payFrom };
            delete payFrom[s.label];
            onPlan({ payFrom, ...(last ? { payTo: null } : {}) });
          }}>
            Revenir à la règle des 3 mois
          </button>
        ) : null}
      </div>
      {note ? <p className="sb-note" role="status">{note}</p> : null}
    </details>
  );
}

export function Season({ b, dates, onNumbers }: { b: SalaryBlock; dates: React.ReactNode; onNumbers: (n: SeasonNumbers | null) => void }) {
  const s = b.season;
  const n: SeasonNumbers = { inCents: s.inCents, fieldCents: s.fieldCents, coachCents: s.coachCents, otherCents: s.otherCents };
  const now = s.source === "cours";
  const lines: [string, number][] = now ? [["En banque, factures payées", b.carryCents]] : [
    ["Rapporte", s.inCents],
    ["Terrains", -s.fieldCents],
    ["Coachs", -s.coachCents],
    ["Autres coûts", -s.otherCents],
    ...(b.debtCents ? [["Factures de la saison d'avant", -b.debtCents] as [string, number]] : []),
    ...(Math.abs(b.carryCents) >= 10_000 ? [[b.carryCents > 0 ? "Reste d'avant" : "À garder ou à combler d'avant", b.carryCents] as [string, number]] : [])
  ];
  const free = b.availableCents + b.carryCents;
  return (
    <details className="mda-card sb-season">
      <summary>
        <div>
          <h2>{s.label}</h2>
          <small>{SOURCE[s.source](s)}</small>
        </div>
        <p>
          <b>{dollars(b.payCents)}</b>
          <small>
            de salaire brut, de {monthName(b.window.from, false)} à {monthName(b.window.to)}
          </small>
        </p>
      </summary>
      <div className="sb-two">
        <div>
          <ul className="sb-lines">
            {lines.map(([label, cents]) => (
              <li key={label}>
                <span>{label}</span>
                <b>{dollars(cents)}</b>
              </li>
            ))}
            <li data-total>
              <span>Disponible pour toi</span>
              <b data-bad={free < 0 || undefined}>{dollars(free)}</b>
            </li>
            {b.loadCents ? (
              <li>
                <span>Dont charges de l&apos;employeur sur ton salaire</span>
                <b>{dollars(b.loadCents)}</b>
              </li>
            ) : null}
          </ul>
          {now ? null : <p className="sb-note">
            Ventes dès le {day(s.opensOn)}. Pratiques du {day(s.startsOn)} au {day(s.endsOn)}.
          </p>}
          {dates}
          {s.source === "lancement" || now ? null : (
            <details>
              <summary>Changer ces chiffres</summary>
              <div className="sb-nums">
                <Amount label="Rapporte" value={n.inCents} onChange={(c) => onNumbers({ ...n, inCents: c ?? 0 })} />
                <Amount label="Terrains" value={n.fieldCents} onChange={(c) => onNumbers({ ...n, fieldCents: c ?? 0 })} />
                <Amount label="Coachs" value={n.coachCents} onChange={(c) => onNumbers({ ...n, coachCents: c ?? 0 })} />
                <Amount label="Autres coûts" value={n.otherCents} onChange={(c) => onNumbers({ ...n, otherCents: c ?? 0 })} />
              </div>
              {s.source === "ecrit" ? (
                <button type="button" className="admin-btn-ghost" onClick={() => onNumbers(null)}>
                  Revenir à l&apos;estimation
                </button>
              ) : null}
              <p className="sb-note">
                Dès que tu lances des programmes pour {s.label} dans le <a href={`/admin/lancement/simulation?saison=${encodeURIComponent(s.label)}`}>simulateur</a>, leurs vrais chiffres prennent la place.
              </p>
            </details>
          )}
        </div>
        <div>
          <table>
            <thead>
              <tr>
                <th scope="col">Mois</th>
                <th scope="col">Je veux (brut)</th>
                <th scope="col">Possible</th>
                <th scope="col">En banque</th>
              </tr>
            </thead>
            <tbody>
              {b.months.map((m) => (
                <tr key={m.month}>
                  <th scope="row">
                    {monthName(m.month)}
                    {m.selling ? <small>ventes {m.selling}</small> : null}
                  </th>
                  <td>{m.askedCents === null ? "auto" : dollars(m.askedCents)}</td>
                  <td>
                    <b>{dollars(m.payCents)}</b>
                    {m.missingCents ? <small data-bad>manque {dollars(m.missingCents)}</small> : null}
                  </td>
                  <td data-bad={m.bankCents < 0 || undefined}>{dollars(m.bankCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  );
}
