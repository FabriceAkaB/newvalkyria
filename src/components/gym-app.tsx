"use client";

import "@/components/gym.css";

import { CalendarDays, Check, ChevronDown, Dumbbell, LineChart, Pause, Play, Target, User } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { GymBody } from "@/components/gym-body";
import { ExerciseSheet, goalOf, imageOf, nb, shortDay } from "@/components/gym-exercise";
import { GymScene, type Scene } from "@/components/gym-scenes";
import { GymTimer, wakeSound, type Clock } from "@/components/gym-timer";
import { GymGoal, GymMove, GymPhoto, GymProofs, GymReview } from "@/components/gym-visuals";
import { closeDevice, torontoDay, useGym, type SaveState } from "@/components/use-gym";
import { addDays, DAY_ZERO, EASY_UNTIL, END, emptyEx, emptySet, exerciseOf, EXERCISES, historyOf, LOAD_LABEL, marksOf, minutesFor, missedThisWeek, mondayOf, newDay, nextPlanned, restOn, PHASES, phaseOf, plannedOn, progressOf, setsOn, skippedLast, toCsv, topLoad, totalPlanned, volumeOf, weekday, weekOf, weekWorkouts, WORKOUTS, type DayLog, type Felt, type WarmId, type ExerciseId, type ExLog, type GymSettings, type Muscle, type WorkoutId } from "@/lib/gym";

/** La gym de JP (JP, 26 déc. 2026) : la fiche du jour d'abord, faite pour une main au gym. Visible par lui seulement. */

const longDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const LETTER = ["L", "M", "M", "J", "V", "S", "D"];
const STATE: Record<SaveState, string> = { garde: "Tout est enregistré", envoi: "Enregistrement…", "hors-reseau": "Pas de réseau : gardé sur ton téléphone, ça partira tout seul", code: "Retape ton code pour envoyer. Tout est gardé ici.", refuse: "Une donnée n'a pas passé. Elle reste gardée ici." };
type Tab = "seance" | "objectif" | "programme" | "progres" | "corps";
const TABS: { key: Tab; label: string; icon: typeof User }[] = [{ key: "seance", label: "Séance", icon: Dumbbell }, { key: "objectif", label: "Objectif", icon: Target }, { key: "programme", label: "Programme", icon: CalendarDays }, { key: "progres", label: "Progrès", icon: LineChart }, { key: "corps", label: "Moi", icon: User }];

/** Muscles travaillés d'après les séries vraiment cochées : le plus travaillé brille au complet. */
function heatOf(days: DayLog[]): Partial<Record<Muscle, number>> {
  const n: Partial<Record<Muscle, number>> = {};
  for (const d of days)
    for (const id of Object.keys(d.ex) as ExerciseId[]) {
      const sets = d.ex[id]!.sets.filter((s) => s.done).length;
      for (const m of exerciseOf(id).main) n[m] = (n[m] ?? 0) + sets;
      for (const m of exerciseOf(id).help) n[m] = (n[m] ?? 0) + sets / 3;
    }
  const max = Math.max(1, ...Object.values(n));
  return Object.fromEntries(Object.entries(n).filter(([, v]) => v > 0).map(([m, v]) => [m, v / max]));
}
const doneSets = (d: DayLog) => (Object.keys(d.ex) as ExerciseId[]).flatMap((id) => d.ex[id]!.sets.filter((s) => s.done).map((s) => ({ id, s })));

export function GymApp({ days: server, settings: serverSettings, offline }: { days: DayLog[]; settings: GymSettings; offline: boolean }) {
  const { days, settings, state, save, saveSettings } = useGym(server, serverSettings);
  const [tab, setTab] = useState<Tab>("seance");
  const [today, setToday] = useState(torontoDay);
  const [picked, setPicked] = useState<string | null>(null);
  const [choice, setChoice] = useState<{ day: string; workout: WorkoutId } | null>(null);
  const [clock, setClock] = useState<Clock | null>(null);
  const effort = useRef<{ ex: ExerciseId; set: number } | null>(null);
  const [ready, setReady] = useState(false);

  // La page reste ouverte d'un jour à l'autre sur le téléphone.
  useEffect(() => {
    const t = setInterval(() => setToday(torontoDay()), 30_000);
    return () => clearInterval(t);
  }, []);
  // Tout ce qu'il faut sans réseau est gardé dès la première ouverture.
  useEffect(() => {
    if (!offline || process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const said = (e: MessageEvent) => e.data?.type === "pret" && setReady(true);
    navigator.serviceWorker.addEventListener("message", said);
    navigator.serviceWorker.register("/gym/sw.js", { scope: "/gym/" }).then(async (reg) => {
      const worker = reg.active ?? (await new Promise<ServiceWorker>((ok) => {
        const w = reg.installing ?? reg.waiting!;
        w.addEventListener("statechange", () => w.state === "activated" && ok(w));
      }));
      const loaded = performance.getEntriesByType("resource").map((r) => r.name);
      worker.postMessage({ type: "garder", urls: ["/gym/seance", ...loaded, imageOf("objectif-grand"), ...Object.keys(EXERCISES).flatMap((k) => [imageOf(k), imageOf(`${k}-1`), imageOf(`${k}-2`)]), imageOf("avant-apres")] });
    }).catch(() => null);
    return () => navigator.serviceWorker.removeEventListener("message", said);
  }, [offline]);

  const day = picked ?? today;
  const saved = days.find((d) => d.day === day) ?? null;
  const planned = plannedOn(day, settings.perWeek, days);
  const workout = saved?.workout ?? (choice?.day === day ? choice.workout : planned);
  const log = saved ?? (workout ? newDay(day, workout) : null);
  const started = Boolean(log?.startedAt && !log.finishedAt);

  // L'écran reste allumé pendant la séance.
  useEffect(() => {
    if (!started) return;
    let lock: { release: () => Promise<void> } | null = null;
    let off = false;
    const ask = () => (navigator as any).wakeLock?.request("screen").then((l: any) => (off ? l.release() : (lock = l))).catch(() => null);
    const seen = () => document.visibilityState === "visible" && ask();
    ask();
    document.addEventListener("visibilitychange", seen);
    return () => {
      off = true;
      document.removeEventListener("visibilitychange", seen);
      void lock?.release().catch(() => null);
    };
  }, [started]);

  const keep = (d: DayLog) => save({ ...d, startedAt: d.startedAt ?? new Date().toISOString() });
  const change = (id: ExerciseId, e: ExLog, rest: boolean) => {
    if (!log) return;
    keep({ ...log, ex: { ...log.ex, [id]: e } });
    if (rest) startRest(id);
  };
  const startRest = (id: ExerciseId) => {
    wakeSound();
    const it = WORKOUTS[log!.workout].items.find((x) => x.ex === id)!;
    effort.current = null;
    setClock({ id: `${id}-${Date.now()}`, kind: "repos", label: "Repos", startedAt: Date.now(), seconds: restOn(it, log!.day), ex: id });
  };
  const startEffort = (id: ExerciseId, set: number) => {
    wakeSound();
    const it = WORKOUTS[log!.workout].items.find((x) => x.ex === id)!;
    effort.current = { ex: id, set };
    setClock({ id: `${id}-${Date.now()}`, kind: "effort", label: exerciseOf(id).name, startedAt: Date.now(), seconds: it.max, ex: id });
  };
  const stopClock = (elapsed: number) => {
    const e = effort.current;
    effort.current = null;
    setClock(null);
    if (!e || !log) return;
    const it = WORKOUTS[log.workout].items.find((x) => x.ex === e.ex);
    if (!it) return;
    const old = log.ex[e.ex] ?? emptyEx(setsOn(it, log.day));
    const sets = [...old.sets, ...Array.from({ length: Math.max(0, e.set + 1 - old.sets.length) }, emptySet)];
    change(e.ex, { ...old, sets: sets.map((s, n) => (n === e.set ? { ...s, reps: Math.round(elapsed), done: true } : s)) }, true);
  };
  const openDay = (d: string) => {
    setPicked(d === today ? null : d);
    setTab("seance");
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="gy">
      <p className="gy-save" data-state={state} role="status">{STATE[state]}{state === "garde" && ready ? ", prêt sans réseau" : ""}{state === "code" ? <> <a href="/admin">Ouvrir</a></> : null}</p>
      <main>
        {tab === "seance" ? (
          <Session key={day} day={day} today={today} log={log} days={days} settings={settings} clock={clock} onBack={() => openDay(today)}
            onPick={(w) => { if (saved && !doneSets(saved).length) save({ ...newDay(day, w), warm: saved.warm }); else setChoice({ day, workout: w }); }} onSave={keep} onChange={change} onRest={startRest} onEffort={startEffort} onClock={(c) => { wakeSound(); effort.current = null; setClock(c); }} onDone={() => { effort.current = null; setClock(null); }} />
        ) : tab === "objectif" ? (
          <>
            <GymGoal today={today} days={days} settings={settings} />
            <GymReview today={today} settings={settings} onSave={saveSettings} />
            <GymProofs day={today} days={days} settings={settings} onSave={saveSettings} />
          </>
        ) : tab === "programme" ? (
          <Program today={today} days={days} settings={settings} onOpen={openDay} />
        ) : tab === "progres" ? (
          <Progress today={today} days={days} settings={settings} onOpen={openDay} />
        ) : (
          <Me today={today} days={days} settings={settings} onSave={saveSettings} offline={offline} />
        )}
      </main>
      {clock ? <GymTimer key={clock.id} clock={clock} onChange={setClock} onStop={stopClock} /> : null}
      <nav className="gy-tabs" aria-label="Ma gym">
        {TABS.map(({ key, label, icon: Icon }) => <button key={key} type="button" aria-current={tab === key ? "page" : undefined} onClick={() => { setTab(key); if (key === "seance") setPicked(null); window.scrollTo({ top: 0 }); }}><Icon size={22} aria-hidden />{label}</button>)}
      </nav>
    </div>
  );
}

const WARM: { id: WarmId; label: string; seconds: number; scene: Scene }[] = [{ id: "marche", label: "Marche ou vélo", seconds: 300, scene: "marche" }, { id: "mobilite", label: "Mobilité", seconds: 180, scene: "mobilite" }];
/** L'échauffement se coche comme un exercice (JP, 26 déc. 2026), pendant la séance ou après. */
function WarmUp({ log, onSave, onClock }: { log: DayLog; onSave: (d: DayLog) => void; onClock?: (c: Clock) => void }) {
  const flip = (id: WarmId) => onSave({ ...log, warm: log.warm.includes(id) ? log.warm.filter((x) => x !== id) : [...log.warm, id] });
  return (
    <section className="gy-warm" aria-label="Échauffement">
      <div><strong>Échauffement{log.warm.length === WARM.length ? ", fait" : ", 8 minutes"}</strong>{onClock ? <p>Puis une série très légère avant les premiers exercices.</p> : null}</div>
      <div className="gy-warms">
        {WARM.map((x) => {
          const on = log.warm.includes(x.id);
          return (
            <div key={x.id}>
              {onClock ? <button type="button" onClick={() => onClock({ id: `${x.label}-${Date.now()}`, kind: "repos", label: x.label, startedAt: Date.now(), seconds: x.seconds })}><GymScene scene={x.scene} /><span><Play size={16} aria-hidden /> {x.label}, {x.seconds / 60} min</span></button> : null}
              <button type="button" className="gy-tick" aria-pressed={on} onClick={() => flip(x.id)}><Check size={20} aria-hidden /> {onClock ? (on ? "Fait" : "Marquer fait") : x.label}</button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
const FELT: { id: Felt; label: string }[] = [{ id: "leger", label: "Trop légers" }, { id: "bon", label: "Bons" }, { id: "lourd", label: "Trop lourds" }];
function FeltPick({ log, onSave }: { log: DayLog; onSave: (d: DayLog) => void }) {
  return <fieldset className="gy-check"><legend>Les poids aujourd&apos;hui</legend>{FELT.map((f) => <button key={f.id} type="button" aria-pressed={log.felt === f.id} onClick={() => onSave({ ...log, felt: log.felt === f.id ? null : f.id })}>{f.label}</button>)}</fieldset>;
}

function Session({ day, today, log, days, settings, clock, onBack, onPick, onSave, onChange, onRest, onEffort, onClock, onDone }: { day: string; today: string; log: DayLog | null; days: DayLog[]; settings: GymSettings; clock: Clock | null; onBack: () => void; onPick: (w: WorkoutId) => void; onSave: (d: DayLog) => void; onChange: (id: ExerciseId, e: ExLog, rest: boolean) => void; onRest: (id: ExerciseId) => void; onEffort: (id: ExerciseId, set: number) => void; onClock: (c: Clock) => void; onDone: () => void }) {
  const p = log ? progressOf(log) : null;
  const [open, setOpen] = useState<ExerciseId | null>(p?.next ?? null);
  const [closing, setClosing] = useState(false);
  const show = (id: ExerciseId | null) => {
    setOpen(id);
    if (id) requestAnimationFrame(() => document.getElementById(`ex-${id}`)?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  };
  const back = day !== today ? <button type="button" className="gy-ghost" onClick={onBack}>Retour à aujourd&apos;hui</button> : null;
  if (!log || !p) {
    const next = nextPlanned(day, settings.perWeek, days);
    const missed = missedThisWeek(day, settings.perWeek, days);
    return (
      <>
        <header className="gy-head"><small>{longDay(day)}</small><h1>Repos</h1><p>Tes muscles se construisent aujourd&apos;hui. Mange bien et vise 7 à 9 heures de sommeil.</p></header>
        {back}
        {next ? <div className="gy-tip"><strong>Prochaine séance</strong><p>{WORKOUTS[next.workout].name}, {longDay(next.day)}</p><div className="gy-strip">{WORKOUTS[next.workout].items.slice(0, 4).map((it) => <GymMove key={it.ex} id={it.ex} size={68} />)}</div></div> : null}
        {missed.length ? <div className="gy-warm"><div><strong>À reprendre cette semaine</strong><p>Une seule aujourd&apos;hui, jamais deux.</p></div><button type="button" className="gy-main" onClick={() => onPick(missed[0])}>{WORKOUTS[missed[0]].name}</button></div> : null}
        <Chooser title="M’entraîner quand même" perWeek={settings.perWeek} onPick={onPick} />
      </>
    );
  }
  const w = WORKOUTS[log.workout];
  const any = doneSets(log).length > 0;
  if (log.finishedAt && !closing) return <><Summary log={log} onSave={onSave} onEdit={() => setClosing(true)} />{back}</>;
  return (
    <>
      <header className="gy-head">
        <small>{longDay(day)}</small>
        <h1>{w.name}</h1>
        <p>{w.focus}. {w.items.length} exercices, environ {minutesFor(log.workout, day)} minutes.</p>
        <div className="gy-bar" role="progressbar" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.done} aria-label="Exercices faits"><i style={{ width: `${(p.done / p.total) * 100}%` }} /></div>
        <p className="gy-soft">{p.done} sur {p.total} exercices faits</p>
      </header>
      {back}
      {!any && skippedLast(day, settings.perWeek, days) ? <p className="gy-alert">La dernière séance a sauté. Ta règle : jamais deux de suite.</p> : null}
      {day > DAY_ZERO ? <p className="gy-soft">Journée trop pleine ? Fais les 3 premiers exercices : environ 25 minutes, et ta séance compte.</p> : null}
      <WarmUp log={log} onSave={onSave} onClock={onClock} />
      <ol className="gy-list">
        {w.items.map((it, n) => {
          const x = exerciseOf(it.ex);
          const e = log.ex[it.ex];
          const count = Math.max(setsOn(it, day), e?.sets.length ?? 0);
          const on = open === it.ex;
          const made = e?.sets.filter((s) => s.done).length ?? 0;
          const full = made >= setsOn(it, day) || e?.pain;
          return (
            <li key={it.ex} id={`ex-${it.ex}`} data-open={on ? "" : undefined} data-full={full ? "" : undefined}>
              <button type="button" className="gy-item" aria-expanded={on} onClick={() => show(on ? null : it.ex)}>
                <GymMove id={it.ex} />
                <span><strong>{n + 1}. {x.name}</strong><small>{setsOn(it, day)} séries de {goalOf(it)}</small>
                  <span className="gy-dots" aria-label={`${made} séries faites sur ${count}`}>{Array.from({ length: count }, (_, k) => <i key={k} data-on={e?.sets[k]?.done ? "" : undefined} />)}</span>
                </span>
                {full ? <Check size={24} aria-label="Fait" className="gy-ok" /> : <ChevronDown size={22} aria-hidden />}
              </button>
              {on ? (
                <>
                  <ExerciseSheet item={it} day={log} days={days} bodyLb={settings.weights.at(-1)?.lb ?? null} clock={clock} onChange={(v, rest) => onChange(it.ex, v, rest)} onRest={() => onRest(it.ex)} onEffort={(k) => onEffort(it.ex, k)} />
                  {n + 1 < w.items.length ? <button type="button" className={full ? "gy-main gy-wide" : "gy-ghost gy-wide"} onClick={() => show(w.items[n + 1].ex)}><GymMove id={w.items[n + 1].ex} size={40} /> Suivant : {exerciseOf(w.items[n + 1].ex).name}</button> : null}
                </>
              ) : null}
            </li>
          );
        })}
      </ol>
      {any ? (
        <section className="gy-end">
          <h2>Terminer la séance</h2>
          {p.done < p.total ? <p className="gy-soft">Il reste {p.total - p.done} exercice{p.total - p.done > 1 ? "s" : ""}. Tu peux finir quand même : ce qui n&apos;est pas coché reste vide.</p> : null}
          <fieldset className="gy-check"><legend>Ton énergie</legend>{["Vidé", "Bas", "Correct", "Bien", "En feu"].map((t, k) => <button key={t} type="button" aria-pressed={log.energy === k + 1} onClick={() => onSave({ ...log, energy: k + 1 })}>{t}</button>)}</fieldset>
          <FeltPick log={log} onSave={onSave} />
          <button type="button" className="gy-main gy-wide" onClick={() => { setClosing(false); onDone(); onSave({ ...log, finishedAt: log.finishedAt ?? new Date().toISOString() }); window.scrollTo({ top: 0 }); }}>J&apos;ai fini</button>
        </section>
      ) : <Chooser title="Changer de séance" perWeek={settings.perWeek} current={log.workout} onPick={onPick} />}
    </>
  );
}

function Chooser({ title, perWeek, current, onPick }: { title: string; perWeek: GymSettings["perWeek"]; current?: WorkoutId; onPick: (w: WorkoutId) => void }) {
  return (
    <details className="gy-choose">
      <summary>{title}</summary>
      <div>{[...weekWorkouts(perWeek), "jour0" as WorkoutId].filter((k) => k !== current).map((k) => <button key={k} type="button" className="gy-ghost" onClick={() => onPick(k)}>{WORKOUTS[k].name}<small>{WORKOUTS[k].focus}</small></button>)}</div>
    </details>
  );
}

function Summary({ log, onSave, onEdit }: { log: DayLog; onSave: (d: DayLog) => void; onEdit: () => void }) {
  const sets = doneSets(log);
  const minutes = log.startedAt && log.finishedAt ? Math.round((Date.parse(log.finishedAt) - Date.parse(log.startedAt)) / 60_000) : null;
  const volume = (Object.keys(log.ex) as ExerciseId[]).reduce((n, id) => n + volumeOf(log.ex[id]!.sets.filter((s) => s.done), exerciseOf(id).load), 0);
  return (
    <>
      <header className="gy-head"><small>{longDay(log.day)}</small><h1>Séance faite</h1><p>{WORKOUTS[log.workout].name}</p></header>
      <GymBody heat={heatOf([log])} label="Les muscles travaillés pendant cette séance" />
      <dl className="gy-stats">
        <div><dd>{minutes !== null && minutes > 0 && minutes < 240 ? minutes : "—"}</dd><dt>minutes</dt></div>
        <div><dd>{sets.length}</dd><dt>séries</dt></div>
        <div><dd>{volume ? nb(Math.round(volume)) : "—"}</dd><dt>lb soulevées</dt></div>
      </dl>
      <WarmUp log={log} onSave={onSave} />
      <FeltPick log={log} onSave={onSave} />
      <p className="gy-soft">{log.felt === "leger" ? "Noté : la prochaine fois, un cran de plus partout où ton geste était propre et sans douleur." : log.felt === "lourd" ? "Noté : on ne monte rien la prochaine fois." : "Ta réponse décide des poids de la prochaine fois."}</p>
      <ul className="gy-recap">
        {WORKOUTS[log.workout].items.map((it) => {
          const e = log.ex[it.ex];
          const list = e?.sets.filter((s) => s.done) ?? [];
          const x = exerciseOf(it.ex);
          return (
            <li key={it.ex}>
              <GymMove id={it.ex} />
              <div>
                <strong>{x.name}</strong>
                {list.length ? <p className="gy-balls">{list.map((s, k) => <span key={k} data-short={(s.reps ?? 0) < it.min ? "" : undefined}><b>{x.load === "corps" ? s.reps : nb(s.lb ?? 0)}</b><small>{x.load === "corps" ? (it.unit === "sec" ? "sec" : "reps") : `× ${s.reps}`}</small></span>)}</p> : <small>Pas fait</small>}
                {e?.pain ? <small className="gy-bad">Douleur notée</small> : null}
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" className="gy-ghost gy-wide" onClick={onEdit}>Corriger cette séance</button>
    </>
  );
}

function Program({ today, days, settings, onOpen }: { today: string; days: DayLog[]; settings: GymSettings; onOpen: (d: string) => void }) {
  const week = weekOf(today, settings.perWeek, days);
  return (
    <>
      <header className="gy-head"><small>{phaseOf(today).name}</small><h1>Ta semaine</h1><p>{week.done} séance{week.done > 1 ? "s" : ""} faite{week.done > 1 ? "s" : ""} cette semaine. Une séance manquée ne se double pas : fais-la à ton prochain jour libre.</p></header>
      {[week, ...(weekday(today) >= 4 ? [weekOf(addDays(mondayOf(today), 7), settings.perWeek, days)] : [])].map((w, k) => (
      <section key={k} aria-label={k ? "Semaine prochaine" : "Cette semaine"}>{k ? <h2 style={{ marginBottom: 10 }}>La semaine prochaine</h2> : null}
      <ol className="gy-week">
        {w.list.map((d, n) => (
          <li key={d.day} data-today={d.day === today ? "" : undefined} data-done={d.done ? "" : undefined}>
            <button type="button" onClick={() => onOpen(d.day)}><b>{LETTER[n]}</b>{d.planned ? <GymMove id={WORKOUTS[d.planned].items[0].ex} size={48} /> : null}<span><strong>{d.planned ? WORKOUTS[d.planned].name : "Repos"}</strong><small>{shortDay(d.day)}{d.planned ? `, ${WORKOUTS[d.planned].focus.toLowerCase()}` : ""}</small></span>{d.done ? <Check size={22} aria-label="Faite" /> : null}</button>
          </li>
        ))}
      </ol>
      </section>
      ))}
      {weekWorkouts(settings.perWeek).map((k) => (
        <details key={k} className="gy-choose">
          <summary>{WORKOUTS[k].name}<small>{WORKOUTS[k].focus}</small></summary>
          <ul className="gy-grid">
            {WORKOUTS[k].items.map((it) => (
              <li key={it.ex}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageOf(it.ex)} alt="" width={300} height={300} loading="lazy" />
                <strong>{exerciseOf(it.ex).name}</strong><small>{it.sets} × {goalOf(it)}</small>
              </li>
            ))}
          </ul>
        </details>
      ))}
      <p className="gy-soft">Jusqu&apos;au {shortDay(EASY_UNTIL)} : deux séries par exercice, en gardant 3 répétitions en réserve.</p>
      <section className="gy-phases"><h2>Tes 18 mois</h2><ol>{PHASES.map((x) => <li key={x.name} data-on={phaseOf(today) === x ? "" : undefined}><strong>{x.name}</strong><small>{shortDay(x.from)} {x.from.slice(0, 4)} au {shortDay(x.to)} {x.to.slice(0, 4)}</small><p>{x.text}</p></li>)}</ol></section>
    </>
  );
}

function Line({ points, unit }: { points: { on: string; v: number }[]; unit: string }) {
  if (points.length < 2) return <p className="gy-soft">{points.length ? `Départ : ${nb(points[0].v)} ${unit}, le ${shortDay(points[0].on)} La courbe commence à la deuxième fois.` : "Rien de noté encore."}</p>;
  const [lo, hi] = [Math.min(...points.map((p) => p.v)), Math.max(...points.map((p) => p.v))];
  const [t0, t1] = [Date.parse(points[0].on), Date.parse(points.at(-1)!.on)];
  const at = (p: { on: string; v: number }) => [8 + ((Date.parse(p.on) - t0) / Math.max(1, t1 - t0)) * 304, 112 - ((p.v - lo) / Math.max(1, hi - lo)) * 92];
  const first = points[0];
  const last = points.at(-1)!;
  return (
    <figure className="gy-line">
      <svg viewBox="0 0 320 124" role="img" aria-label={`De ${nb(first.v)} à ${nb(last.v)} ${unit}`}><polyline points={points.map((p) => at(p).map((n) => n.toFixed(1)).join(",")).join(" ")} />{points.map((p) => { const [x, y] = at(p); return <circle key={p.on} cx={x} cy={y} r={p === last ? 5 : 2.5}><title>{`${shortDay(p.on)} : ${nb(p.v)} ${unit}`}</title></circle>; })}</svg>
      <figcaption><span>{shortDay(first.on)}<b>{nb(first.v)} {unit}</b></span><span>{shortDay(last.on)}<b>{nb(last.v)} {unit}</b></span></figcaption>
    </figure>
  );
}

function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([type === "text/csv" ? `\ufeff${text}` : text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function Progress({ today, days, settings, onOpen }: { today: string; days: DayLog[]; settings: GymSettings; onOpen: (d: string) => void }) {
  const finished = useMemo(() => days.filter((d) => d.finishedAt).sort((a, b) => b.day.localeCompare(a.day)), [days]);
  const known = (Object.keys(EXERCISES) as ExerciseId[]).filter((id) => historyOf(days, id).length);
  const [ex, setEx] = useState<ExerciseId | null>(null);
  const id = ex && known.includes(ex) ? ex : known[0] ?? null;
  const thisWeek = days.filter((d) => mondayOf(d.day) === mondayOf(today));
  const body = settings.weights.at(-1)?.lb ?? null;
  const month = finished.filter((d) => d.day.slice(0, 7) === today.slice(0, 7));
  const x = id ? exerciseOf(id) : null;
  const past = id ? historyOf(days, id) : [];
  const points = [...past].reverse().flatMap((p) => { const v = x!.load === "corps" ? Math.max(...p.sets.map((s) => s.reps!)) : topLoad(p.sets); return v === null ? [] : [{ on: p.day, v }]; });
  return (
    <>
      <header className="gy-head"><small>Depuis le {shortDay(DAY_ZERO)}</small><h1>{finished.length} séance{finished.length > 1 ? "s" : ""} sur {totalPlanned(settings.perWeek)}</h1><p>C&apos;est le nombre jusqu&apos;en juin 2028. Chaque séance faite rend le résultat plus difficile à manquer.</p><div className="gy-bar" aria-hidden><i style={{ width: `${Math.min(100, (finished.length / totalPlanned(settings.perWeek)) * 100)}%` }} /></div></header>
      <dl className="gy-stats"><div><dd>{weekOf(today, settings.perWeek, days).done}<i>/{settings.perWeek}</i></dd><dt>cette semaine</dt></div><div><dd>{month.length}</dd><dt>ce mois-ci</dt></div><div><dd>{finished.length}</dd><dt>en tout</dt></div></dl>
      <h2>Travaillé cette semaine</h2>
      <GymBody heat={heatOf(thisWeek)} label="Les muscles travaillés cette semaine" />
      <h2>Ta charge, exercice par exercice</h2>
      {id && x ? (
        <>
          <label className="gy-note">Exercice<select value={id} onChange={(e) => setEx(e.target.value as ExerciseId)}>{known.map((k) => <option key={k} value={k}>{exerciseOf(k).name}</option>)}</select></label>
          <Line points={points} unit={x.load === "corps" ? (id === "gainage" ? "s" : "reps") : LOAD_LABEL[x.load]} />
          <ul className="gy-hist">{past.slice(0, 8).map((p) => <li key={p.day}><span>{shortDay(p.day)}</span><b>{p.sets.map((s) => `${x.load === "corps" ? "" : `${nb(s.lb ?? 0)} × `}${s.reps}`).join(", ")}</b></li>)}</ul>
        </>
      ) : <p className="gy-soft">Ta première séance notée apparaîtra ici.</p>}
      {body ? (
        <details className="gy-choose">
          <summary>Où tu t&apos;en vas<small>Tes charges d&apos;ici juin 2028, estimées d&apos;après ton poids</small></summary>
          <table className="gy-marks"><thead><tr><th>Exercice</th><th>Départ</th><th>Juin 27</th><th>Juin 28</th></tr></thead>
            <tbody>{(Object.keys(EXERCISES) as ExerciseId[]).map((k) => { const m = marksOf(k, body); return m ? <tr key={k}><td>{exerciseOf(k).name}{exerciseOf(k).load === "haltere" ? <small>par haltère</small> : null}</td><td>{nb(m.start)}</td><td>{nb(m.mid)}</td><td>{nb(m.end)}</td></tr> : null; })}</tbody></table>
          <p className="gy-soft">En livres. Ce sont des repères, pas des obligations : chaque machine est différente, et ta vraie progression passe avant.</p>
        </details>
      ) : null}
      {finished.length ? <><h2>Tes séances</h2><ul className="gy-hist">{finished.slice(0, 30).map((d) => <li key={d.day}><button type="button" onClick={() => onOpen(d.day)}><span>{shortDay(d.day)}</span><b>{WORKOUTS[d.workout].name}</b></button></li>)}</ul>
        <div className="gy-row"><button type="button" className="gy-ghost" onClick={() => download("ma-gym.csv", "text/csv", toCsv(days))}>Tableau (CSV)</button><button type="button" className="gy-ghost" onClick={() => download("ma-gym.json", "application/json", JSON.stringify({ days, settings }, null, 2))}>Copie complète</button></div></> : null}
    </>
  );
}

function Me({ today, days, settings, onSave, offline }: { today: string; days: DayLog[]; settings: GymSettings; onSave: (s: GymSettings) => void; offline: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const left = Math.max(0, Math.round((Date.parse(END) - Date.parse(today)) / 86_400_000));
  return (
    <>
      <header className="gy-head"><small>{left} jours jusqu&apos;au bilan</small><h1>JP, 18 mois</h1></header>
      <figure className="gy-before">
        <GymPhoto className="gy-goal-photo" label="Voir la photo en plein écran">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageOf("avant-apres")} alt="À gauche, le départ en décembre 2026. À droite, une illustration de l'objectif pour juin 2028." width={1672} height={941} />
        </GymPhoto>
        <figcaption>À droite, c&apos;est une illustration pour t&apos;inspirer, pas une promesse.</figcaption>
      </figure>
      <h2>Ton poids</h2>
      <Line points={settings.weights.map((w) => ({ on: w.on, v: w.lb }))} unit="lb" />
      <p className="gy-soft">Pour te peser et lire ton bilan : onglet Objectif. Ta force et ta régularité comptent plus que ce chiffre.</p>
      <fieldset className="gy-check"><legend>Séances par semaine</legend>{([3, 4, 5] as const).map((n) => <button key={n} type="button" aria-pressed={settings.perWeek === n} onClick={() => onSave({ ...settings, perWeek: n })}>{n} fois</button>)}</fieldset>
      <p className="gy-soft">{settings.perWeek === 5 ? "Du lundi au vendredi, comme les blocs de gym de ton agenda. La fin de semaine, tu récupères ou tu reprends une séance manquée." : settings.perWeek === 3 ? "Lundi, jeudi et samedi. Les quatre séances se suivent d'une fois à l'autre." : "Lundi, mardi, jeudi et samedi. Si tu débutes ou si tu récupères mal, prends 3 fois."}</p>
      <h2>Pour grandir</h2>
      <div className="gy-warms"><GymScene scene="repas" /><GymScene scene="sommeil" /></div>
      <ul className="gy-tips"><li>Des repas réguliers, avec des protéines à chacun.</li><li>Des glucides autour de tes séances : ils te donnent l&apos;énergie.</li><li>7 à 9 heures de sommeil.</li><li>Ne cherche pas à rester très sec pendant que tu construis.</li></ul>
      {msg ? <p role="status" className="gy-soft">{msg}</p> : null}
      {offline ? <button type="button" className="gy-ghost gy-wide" onClick={async () => { if (!window.confirm("Fermer ta gym sur cet appareil ? Il faudra retaper ton code.")) return; const e = await closeDevice(); if (e) setMsg(e); else window.location.assign("/admin"); }}><Pause size={16} aria-hidden /> Fermer sur cet appareil</button> : null}
      <p className="gy-soft">{days.filter((d) => d.finishedAt).length} séances gardées. Programme de départ prudent : fais valider les gestes difficiles par un entraîneur sur place.</p>
    </>
  );
}
