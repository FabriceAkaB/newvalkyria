"use client";

import { Check, Minus, Pencil, Plus, Timer } from "lucide-react";
import { useState } from "react";

import { GymBody } from "@/components/gym-body";
import type { Clock } from "@/components/gym-timer";
import { advise, emptyEx, emptySet, exerciseOf, historyOf, lastWasLight, restOn, LOAD_LABEL, marksOf, MUSCLE_LABEL, setsOn, stalled, topLoad, type DayLog, type ExLog, type Item, type SetLog } from "@/lib/gym";

export const nb = (n: number) => n.toLocaleString("fr-CA", { maximumFractionDigits: 1 });
export const shortDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "short", timeZone: "UTC" });
export const goalOf = (it: Item) => `${it.min === it.max ? it.min : `${it.min} à ${it.max}`}${it.unit === "sec" ? " s" : it.unit === "cote" ? " par côté" : ""}`;
export const imageOf = (id: string) => `/api/gym/image/${id}`;

/** Un nombre qu'on change au pouce ou au clavier. */
function Stepper({ label, value, step, unit, onChange }: { label: string; value: number | null; step: number; unit: string; onChange: (v: number | null) => void }) {
  const [text, setText] = useState<string | null>(null);
  const move = (d: number) => onChange(Math.max(0, Math.round(((value ?? 0) + d) * 10) / 10));
  return (
    <div className="gy-step" role="group" aria-label={label}>
      <button type="button" aria-label={`${label} : moins`} onClick={() => move(-step)}><Minus size={18} aria-hidden /></button>
      <label>
        <input inputMode="decimal" aria-label={label} placeholder="—" value={text ?? (value === null ? "" : String(value).replace(".", ","))} onFocus={(e) => e.target.select()}
          onChange={(e) => { const t = e.target.value; setText(t); const n = Number(t.replace(",", ".")); if (!t.trim()) onChange(null); else if (Number.isFinite(n) && n >= 0) onChange(n); }} onBlur={() => setText(null)} />
        <small>{unit}</small>
      </label>
      <button type="button" aria-label={`${label} : plus`} onClick={() => move(step)}><Plus size={18} aria-hidden /></button>
    </div>
  );
}

export function ExerciseSheet({ item, day, days, bodyLb, onChange, onRest, onEffort, clock }: { item: Item; day: DayLog; days: DayLog[]; bodyLb: number | null; onChange: (e: ExLog, rest: boolean) => void; onRest: () => void; onEffort: (set: number) => void; clock: Clock | null }) {
  const x = exerciseOf(item.ex);
  const past = historyOf(days, item.ex, day.day);
  const last = past[0];
  const tip = advise(item, past, bodyLb, lastWasLight(days, day.day));
  const marks = marksOf(item.ex, bodyLb);
  const count = setsOn(item, day.day);
  const log = day.ex[item.ex] ?? emptyEx(count);
  const sets = [...log.sets, ...Array.from({ length: Math.max(0, count - log.sets.length) }, emptySet)];
  const [ask, setAsk] = useState<number | null>(null);
  const rest = restOn(item, day.day);
  const body = x.load === "corps";
  const heat = Object.fromEntries([...x.help.map((m) => [m, 0.25]), ...x.main.map((m) => [m, 1])]);

  const put = (n: number, s: Partial<SetLog>, rest = false) => onChange({ ...log, sets: sets.map((o, k) => (k === n ? { ...o, ...s } : o)) }, rest);
  /** Ce qui est proposé avant de cocher : la série d'avant, sinon le conseil. Rien ne compte tant que ce n'est pas coché. */
  const shownLb = (n: number) => sets[n].lb ?? [...sets.slice(0, n)].reverse().find((s) => s.lb !== null)?.lb ?? tip.lb;
  const shownReps = (n: number) => sets[n].reps ?? item.max;
  const done = (n: number) => {
    const lb = shownLb(n);
    if (!body && lb === null) return setAsk(n);
    setAsk(null);
    put(n, { lb: body ? null : lb, reps: shownReps(n), done: true }, true);
  };
  const unit = item.unit === "sec" ? "sec" : "reps";

  return (
    <div className="gy-sheet">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="gy-photo" src={imageOf(item.ex)} alt={`${x.name} : position de départ et position de fin`} width={900} height={900} />
      <div className="gy-info">
        <GymBody heat={heat} label={`Muscles : ${x.main.map((m) => MUSCLE_LABEL[m]).join(", ")}`} />
        <div>
          <p className="gy-tags">{x.main.map((m) => <b key={m}>{MUSCLE_LABEL[m]}</b>)}{x.help.map((m) => <span key={m}>{MUSCLE_LABEL[m]}</span>)}</p>
          <p>{x.cue}</p>
        </div>
      </div>

      <div className="gy-tip" data-kind={tip.kind}>
        <strong>{tip.lb !== null ? `${tip.kind === "monte" ? "Essaie" : tip.kind === "depart" ? "Commence vers" : "Prends"} ${nb(tip.lb)} ${LOAD_LABEL[x.load]}` : tip.kind === "arret" ? "On ne force pas" : "Aujourd'hui"}</strong>
        <p>{tip.text}</p>
        {last ? <p className="gy-soft">Le {shortDay(last.day)} : {last.sets.map((s) => `${body ? "" : `${s.lb === null ? "—" : nb(s.lb)} lb × `}${s.reps}${item.unit === "sec" ? " s" : ""}`).join(", ")}</p> : null}
        {marks ? <p className="gy-soft">Repères : {nb(marks.mid)} en juin 2027, {nb(marks.end)} en juin 2028</p> : null}
        {stalled(past) ? <p className="gy-soft">Trois fois sans avancer : regarde ton sommeil, ce que tu manges et ton geste. Une semaine plus légère peut aider.</p> : null}
      </div>

      <ol className="gy-sets">
        {sets.map((s, n) => (
          <li key={n} data-done={s.done ? "" : undefined}>
            <span className="gy-n">{n + 1}</span>
            {s.done ? (
              <div className="gy-result">
                <p><strong>{s.reps}</strong> {unit}{body ? null : <> <strong>{nb(s.lb ?? 0)}</strong> {LOAD_LABEL[x.load]}</>}</p>
                <small data-short={(s.reps ?? 0) < item.min ? "" : undefined}>{(s.reps ?? 0) < item.min ? `Pas toutes : il en manquait ${item.min - (s.reps ?? 0)}` : (s.reps ?? 0) >= item.max ? "Toutes faites" : "Dans l'objectif"}</small>
                <button type="button" className="gy-icon" aria-label={`Corriger la série ${n + 1}`} onClick={() => put(n, { done: false })}><Pencil size={18} aria-hidden /></button>
                {body ? null : (
                  <div className="gy-rir" role="group" aria-label="Combien de répétitions te restait-il ?">
                    <span>Il t&apos;en restait</span>
                    {[0, 1, 2, 3, 4].map((r) => <button key={r} type="button" aria-pressed={s.rir === r} onClick={() => put(n, { rir: s.rir === r ? null : r })}>{r === 4 ? "4+" : r}</button>)}
                  </div>
                )}
              </div>
            ) : (
              <div className="gy-entry">
                {body ? null : <Stepper label={`Poids, série ${n + 1}`} value={shownLb(n)} step={x.load === "haltere" ? 2.5 : 5} unit={LOAD_LABEL[x.load]} onChange={(lb) => put(n, { lb })} />}
                <Stepper label={`${item.unit === "sec" ? "Secondes" : "Répétitions"}, série ${n + 1}`} value={shownReps(n)} step={item.unit === "sec" ? 5 : 1} unit={unit} onChange={(reps) => put(n, { reps })} />
                {ask === n ? <p role="alert">Note ton poids d&apos;abord.</p> : null}
                <div className="gy-row">
                  {item.unit === "sec" ? <button type="button" className="gy-ghost" disabled={clock?.kind === "effort"} onClick={() => onEffort(n)}><Timer size={18} aria-hidden /> Chrono</button> : null}
                  <button type="button" className="gy-main" onClick={() => done(n)}><Check size={20} aria-hidden /> {shownReps(n)} {unit}, fait</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="gy-row">
        <button type="button" className="gy-ghost" onClick={onRest}><Timer size={18} aria-hidden /> Repos {Math.floor(rest / 60)}:{String(rest % 60).padStart(2, "0")}</button>
        {sets.length < 8 ? <button type="button" className="gy-ghost" onClick={() => onChange({ ...log, sets: [...sets, emptySet()] }, false)}><Plus size={18} aria-hidden /> Série</button> : null}
        {sets.length > count && !sets.at(-1)!.done ? <button type="button" className="gy-ghost" onClick={() => onChange({ ...log, sets: sets.slice(0, -1) }, false)}><Minus size={18} aria-hidden /> Série</button> : null}
      </div>

      <fieldset className="gy-check">
        <legend>Ton geste</legend>
        <button type="button" aria-pressed={log.tech === "bonne"} onClick={() => onChange({ ...log, sets, tech: log.tech === "bonne" ? null : "bonne" }, false)}>Propre partout</button>
        <button type="button" aria-pressed={log.tech === "revoir"} onClick={() => onChange({ ...log, sets, tech: log.tech === "revoir" ? null : "revoir" }, false)}>À revoir</button>
        <button type="button" data-bad="" aria-pressed={log.pain} onClick={() => onChange({ ...log, sets, pain: !log.pain }, false)}>Douleur inhabituelle</button>
      </fieldset>
      {log.pain ? <p className="gy-alert" role="alert">Arrête cet exercice et passe au suivant. Il ne te sera pas proposé plus lourd la prochaine fois. Si la douleur reste, vois un professionnel.</p> : null}
      <label className="gy-note">Note (machine, réglage du banc…)<input value={log.note} maxLength={300} onChange={(e) => onChange({ ...log, sets, note: e.target.value }, false)} placeholder={last?.log.note || "Ex. banc au cran 3"} /></label>
      {topLoad(sets.filter((s) => s.done)) !== null && last && topLoad(sets.filter((s) => s.done))! > (Math.max(...past.map((p) => topLoad(p.sets) ?? 0))) ? <p className="gy-record">Nouveau record : {nb(topLoad(sets.filter((s) => s.done))!)} {LOAD_LABEL[x.load]}</p> : null}
    </div>
  );
}
