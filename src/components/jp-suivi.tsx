"use client";

import "@/components/jp-suivi.css";

import { Check, Circle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { DelegateForm } from "@/components/delegate-form";
import { Bar } from "@/components/mandalart/ui";
import { safeFetch } from "@/lib/admin-post";
import { STATUSES } from "@/lib/field-contracts";
import { BLOCK_LABEL, BLOCKS, COACHING_CRITERIA, isReady, needsDecision, progressOf, SIDE_LABEL, totalOf, weekShort, type Block, type CoachingReview, type LaunchItem, type Offer, type PlanWeek, type SuiviTask } from "@/lib/jp-suivi";
import type { LaunchGreen, NumbersView, TodayView } from "@/lib/jp-suivi-repo";

export const frDay = (iso: string, long = false) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: long ? "long" : undefined, day: "numeric", month: "long", timeZone: "UTC" }).replace(/\b1 /, "1er ");
const clock = (hm: string) => `${Number(hm.slice(0, 2))} h${hm.slice(3) === "00" ? "" : ` ${hm.slice(3)}`}`;
const s = (n: number) => (n > 1 ? "s" : "");

/** Un envoi à la fois ; l'écran se relit après, et une erreur se dit toujours. */
function useSend() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refreshing, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const send = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    const res = await safeFetch("/api/admin/moi/suivi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, { timeoutMs: 60_000 });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(json?.error ?? "Pas enregistré. Réessaie.");
      return false;
    }
    start(() => router.refresh());
    return true;
  };
  return { send, busy: busy || refreshing, error };
}
const Problem = ({ error }: { error: string | null }) => (error ? <p role="alert" className="sv-note" data-tone="bad">{error}</p> : null);

// ───────────────────────── Aujourd'hui ─────────────────────────

function Challenge({ week, tasks }: { week: PlanWeek; tasks: SuiviTask[] }) {
  const p = progressOf(tasks.filter((t) => t.week === week.key));
  return (
    <section className="mda-card sv-card">
      <div className="sv-between">
        <h2>{weekShort(week.key)} · {week.name}</h2>
        <b className="mda-num">{p.pct} %</b>
      </div>
      <Bar value={p.pct / 100} />
      <p className="sv-muted">{p.total ? `${p.done} action${s(p.done)} faite${s(p.done)} sur ${p.total}. ` : ""}Gagné si : {week.win}</p>
    </section>
  );
}

function Priority({ t, rank, slot, readOnly, onDone }: { t: SuiviTask; rank: number; slot?: { start: string; end: string }; readOnly: boolean; onDone: (id: string, done: boolean) => void }) {
  const { send, busy, error } = useSend();
  const [giving, setGiving] = useState(false);
  const done = t.status === "fait";
  const stuck = needsDecision(t);
  const check = async () => {
    onDone(t.id, !done);
    if (!(await send({ action: "done", id: t.id, done: !done }))) onDone(t.id, done);
  };
  return (
    <li className="mda-card sv-prio" data-first={rank === 1 && !done ? "" : undefined} data-done={done ? "" : undefined}>
      <span className="sv-rank" aria-hidden>{done ? <Check size={18} /> : rank}</span>
      <div>
        <p className="sv-title">{t.title}</p>
        <p className="sv-muted">
          {BLOCK_LABEL[t.block]}{slot ? `, ${clock(slot.start)} à ${clock(slot.end)}` : ""} · {t.min} min{t.side === "both" ? "" : ` · ${SIDE_LABEL[t.side]}`}{t.fixed ? ` · Date fixe, ${frDay(t.due)}` : t.moved ? ` · Reportée ${t.moved} fois` : ""}
        </p>
      </div>
      {stuck && !done ? <p className="sv-note" style={{ gridColumn: "1 / -1" }}>Reportée {t.moved} fois. Fais-la en premier, confie-la ou coupe-la.</p> : null}
      {readOnly ? null : giving ? (
        <div style={{ gridColumn: "1 / -1" }}>
          <DelegateForm defaultTitle={t.title} defaultDue={t.due} onCancel={() => setGiving(false)} onDone={() => { setGiving(false); void send({ action: "cut", id: t.id }); }} />
        </div>
      ) : (
        <div className="sv-actions">
          <button type="button" className={done ? "admin-btn-ghost" : "admin-btn-primary"} disabled={busy} onClick={check}>{done ? "Remettre à faire" : "Fait"}</button>
          {done ? null : stuck ? (
            <>
              <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => send({ action: "first", id: t.id })}>En premier</button>
              <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => setGiving(true)}>Confier</button>
              <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => confirm("Couper cette tâche du suivi ?") && send({ action: "cut", id: t.id })}>Couper</button>
            </>
          ) : t.fixed ? null : <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => send({ action: "tomorrow", id: t.id })}>Demain</button>}
        </div>
      )}
      {error ? <div style={{ gridColumn: "1 / -1" }}><Problem error={error} /></div> : null}
    </li>
  );
}

const hours = (min: number) => `${(min / 60).toLocaleString("fr-CA", { maximumFractionDigits: 1 })} h`;

export function TodayFocus({ v }: { v: TodayView }) {
  const { send, busy, error } = useSend();
  // La barre bouge au toucher, avant la réponse du site.
  const [local, setLocal] = useState<Record<string, boolean>>({});
  const live = (t: SuiviTask): SuiviTask => (local[t.id] === undefined ? t : { ...t, status: local[t.id] ? "fait" : "a_faire" });
  const list = [...v.pick.done, ...v.pick.todo].map(live);
  const left = list.filter((t) => t.status !== "fait").length;
  return (
    <>
      <header>
        <p className="mda-eyebrow">{frDay(v.today, true)}</p>
        <h1 className="mda-h1">{!v.started ? "Ton suivi est prêt" : left ? `${left} priorité${s(left)} aujourd'hui` : list.length ? "Ta journée est faite" : "Rien de prévu aujourd'hui"}</h1>
      </header>
      {!v.started ? (
        <section className="mda-card sv-card">
          <p>Le plan de janvier à avril est rangé. En démarrant, ses actions entrent dans ta liste de tâches, et chaque matin ce qui n&apos;est pas fait passe au lendemain. Rien n&apos;est envoyé à personne.</p>
          <button type="button" className="admin-btn-primary" style={{ minHeight: 48 }} disabled={busy} onClick={() => send({ action: "start" })}>{busy ? "Un instant…" : "Démarrer mon suivi"}</button>
          <Problem error={error} />
        </section>
      ) : null}
      {v.week ? <Challenge week={v.week} tasks={v.tasks.map(live)} /> : v.nextWeek ? (
        <section className="mda-card sv-card">
          <h2>{weekShort(v.nextWeek.key)} · {v.nextWeek.name}</h2>
          <p className="sv-muted">Commence le {frDay(v.nextWeek.start, true)}. Gagné si : {v.nextWeek.win}</p>
        </section>
      ) : <p className="sv-note">Pas de défi cette semaine. <Link href="/admin/moi/suivi/semaine">Choisir le défi</Link></p>}
      {v.collisions.map((c) => <p key={c.task} className="sv-note" data-tone="bad">« {c.task} » dépasse maintenant la date fixe du {frDay(c.on)} : {c.fixed}.</p>)}
      {v.gaps.map((g) => <p key={g.block} className="sv-note">{g.have ? `Il manque du temps « ${BLOCK_LABEL[g.block]} » dans les 7 prochains jours : ${hours(g.have)} à l'agenda, ${hours(g.need)} de prévu.` : `Aucun bloc « ${BLOCK_LABEL[g.block]} » à ton agenda dans les 7 prochains jours.`}</p>)}
      {v.numbersDue ? <p className="sv-note">Tes chiffres de la semaine ne sont pas notés. <Link href="/admin/moi/suivi/chiffres">Les noter, 1 minute</Link></p> : null}
      {list.length ? <ol className="sv-list">{list.map((t, i) => <Priority key={t.id} t={t} rank={i + 1} slot={v.slots[t.id]} readOnly={!v.started} onDone={(id, d) => setLocal((x) => ({ ...x, [id]: d }))} />)}</ol> : null}
      {v.pick.waiting ? <p className="sv-muted">{v.pick.waiting} autre{s(v.pick.waiting)} tâche{s(v.pick.waiting)} attend{v.pick.waiting > 1 ? "ent" : ""} son tour. Trois par jour, pas plus.</p> : null}
      {v.pick.next && !left ? <p className="sv-muted">Prochaine : {v.pick.next.title}, {frDay(v.pick.next.due, true)}.</p> : null}
      {v.source === "google" ? null : <p className="sv-muted">{v.source === "panne" ? "Google Agenda n'a pas répondu" : "Ton Google Agenda n'est pas branché"} : les heures viennent de ta semaine type. <Link href="/admin/moi/calendrier">{v.source === "panne" ? "Voir mon calendrier" : "Le brancher"}</Link></p>}
    </>
  );
}

// ───────────────────────── Semaine et mois ─────────────────────────

const TaskLines = ({ tasks }: { tasks: { title: string; due: string; status?: string; fixed?: boolean }[] }) => (
  <ul className="sv-list" style={{ gap: 8 }}>
    {tasks.map((t) => (
      <li key={t.title + t.due} className="sv-row" style={{ flexWrap: "nowrap", alignItems: "flex-start", opacity: t.status === "abandonne" ? 0.5 : 1 }}>
        {t.status === "fait" ? <Check size={18} color="var(--adm-good)" style={{ flexShrink: 0, marginTop: 2 }} aria-label="Fait" /> : <Circle size={18} color="var(--adm-text-3)" style={{ flexShrink: 0, marginTop: 2 }} aria-label="À faire" />}
        <span>{t.title} <span className="sv-muted">· {frDay(t.due)}{t.fixed ? ", date fixe" : ""}{t.status === "abandonne" ? ", coupée ou confiée" : ""}</span></span>
      </li>
    ))}
  </ul>
);
const linesOf = (w: PlanWeek, tasks: SuiviTask[]) => {
  const mine = tasks.filter((t) => t.week === w.key);
  return mine.length ? mine : w.tasks;
};

function WeekForm({ weekKey }: { weekKey: string }) {
  const { send, busy, error } = useSend();
  const [name, setName] = useState("");
  const [win, setWin] = useState("");
  const [actions, setActions] = useState<Partial<Record<Block, string>>>({});
  return (
    <form className="mda-card sv-card" onSubmit={(e) => { e.preventDefault(); void send({ action: "week", key: weekKey, name, win, actions: BLOCKS.map((block) => ({ block, title: actions[block] ?? "" })) }); }}>
      <h2>Choisir le défi de la semaine ({weekShort(weekKey)})</h2>
      <label className="sv-field">Nom du défi<input className="admin-input" value={name} maxLength={80} required onChange={(e) => setName(e.target.value)} /></label>
      <label className="sv-field">C&apos;est gagné si<input className="admin-input" value={win} maxLength={300} required onChange={(e) => setWin(e.target.value)} /></label>
      {BLOCKS.filter((b) => b !== "terrain").map((b) => <label key={b} className="sv-field">Une action « {BLOCK_LABEL[b]} »<input className="admin-input" value={actions[b] ?? ""} maxLength={300} onChange={(e) => setActions((a) => ({ ...a, [b]: e.target.value }))} /></label>)}
      <button className="admin-btn-primary" style={{ minHeight: 48 }} disabled={busy}>Lancer le défi</button>
      <Problem error={error} />
    </form>
  );
}

export function WeeklyChallenge({ v, weeks }: { v: TodayView; weeks: PlanWeek[] }) {
  const { send, busy, error } = useSend();
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(`${v.today}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));
  const others = weeks.filter((w) => w.key !== v.week?.key);
  return (
    <>
      {v.week ? (
        <>
          <Challenge week={v.week} tasks={v.tasks} />
          <section className="mda-card sv-card">
            <h2>Les actions</h2>
            <TaskLines tasks={linesOf(v.week, v.tasks)} />
            <div className="sv-chips" role="group" aria-label="Résultat de la semaine">
              <button type="button" disabled={busy} aria-pressed={v.week.result === "gagne"} onClick={() => send({ action: "result", key: v.week!.key, result: v.week!.result === "gagne" ? null : "gagne" })}>Défi gagné</button>
              <button type="button" disabled={busy} aria-pressed={v.week.result === "rate"} onClick={() => send({ action: "result", key: v.week!.key, result: v.week!.result === "rate" ? null : "rate" })}>Pas cette fois</button>
            </div>
            <Problem error={error} />
          </section>
        </>
      ) : v.nextWeek ? <p className="sv-muted">Le premier défi commence le {frDay(v.nextWeek.start, true)}.</p> : <WeekForm key={v.weekKey} weekKey={v.weekKey} />}
      <section className="mda-card sv-card">
        <h2>Tes blocs des 7 prochains jours</h2>
        <div className="sv-week">
          {days.map((d, i) => (
            <div key={d} className="sv-day" data-today={i === 0 ? "" : undefined}>
              <b>{new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "short", day: "numeric", timeZone: "UTC" })}</b>
              {v.blocks.filter((b) => b.date === d).map((b) => <span key={b.start + b.label} className="sv-block" data-b={b.block}>{clock(b.start)} {BLOCK_LABEL[b.block]}</span>)}
            </div>
          ))}
        </div>
        {v.source === "google" ? null : <p className="sv-muted">D&apos;après ta semaine type. <Link href="/admin/moi/calendrier">Branche ton Google Agenda</Link> pour voir tes vrais blocs et savoir quand il en manque un.</p>}
      </section>
      <section className="mda-card sv-card">
        <h2>Tous les défis</h2>
        {others.map((w) => {
          const p = progressOf(v.tasks.filter((t) => t.week === w.key));
          return (
            <details key={w.key}>
              <summary style={{ minHeight: 44, cursor: "pointer", alignContent: "center" }}><b>{weekShort(w.key)} · {w.name}</b> <span className="sv-muted">{frDay(w.start)}{w.start <= v.today && p.total ? ` · ${p.pct} %` : ""}{w.result === "gagne" ? " · gagné" : w.result === "rate" ? " · pas gagné" : ""}</span></summary>
              <p className="sv-muted" style={{ margin: "4px 0 8px" }}>Gagné si : {w.win}</p>
              <TaskLines tasks={linesOf(w, v.tasks)} />
            </details>
          );
        })}
      </section>
    </>
  );
}

// ───────────────────────── Feu vert ─────────────────────────

const SHORT = STATUSES.filter((x) => x.id !== "laisse");
function ItemLine({ i, contract }: { i: LaunchItem; contract?: boolean }) {
  const { send, busy, error } = useSend();
  const set = (status: string) => send(contract ? { action: "field", key: i.id, status } : { action: "item", id: i.id, status });
  return (
    <li className="sv-line">
      <div>
        <p className="sv-title">{isReady(i) ? <Check size={18} color="var(--adm-good)" style={{ verticalAlign: "-3px", marginRight: 6 }} aria-label="Prêt" /> : null}{i.title}</p>
        <p className="sv-muted">{SIDE_LABEL[i.side]} · avant le {frDay(i.by)}{i.backup ? ` · ${i.backup}` : ""}</p>
      </div>
      {i.gauge === "terrains" ? (
        <div className="sv-chips" role="group" aria-label={`Où on en est, ${i.title}`}>{SHORT.map((x) => <button key={x.id} type="button" disabled={busy} aria-pressed={i.status === x.id} onClick={() => set(x.id)}>{x.label}</button>)}</div>
      ) : i.on !== undefined ? (
        <label className="sv-field" style={{ maxWidth: 220 }}>Date choisie<input key={i.on ?? ""} className="admin-input" type="date" disabled={busy} defaultValue={i.on ?? ""} onBlur={(e) => (e.target.value || null) !== i.on && send({ action: "item", id: i.id, on: e.target.value || null })} /></label>
      ) : (
        <div className="sv-chips"><button type="button" disabled={busy} aria-pressed={i.status === "fait"} onClick={() => set(i.status === "fait" ? "a-faire" : "fait")}>{i.status === "fait" ? "Fait" : "Marquer fait"}</button></div>
      )}
      <Problem error={error} />
    </li>
  );
}

export function GreenLight({ v }: { v: LaunchGreen }) {
  return (
    <>
      <header>
        <p className="mda-eyebrow">{v.daysLeft > 0 ? `${v.daysLeft} jour${s(v.daysLeft)} avant l'ouverture des ventes` : v.daysLeft === 0 ? "Les ventes ouvrent aujourd'hui" : `Ventes ouvertes depuis le ${frDay(v.opensOn)}`}</p>
        <h1 className="mda-h1">{v.ready ? "Feu vert : tout est prêt" : "Pas encore le feu vert"}</h1>
      </header>
      <section className="mda-card sv-card">
        {v.gauges.map((g) => (
          <div key={g.id} className="sv-card" style={{ gap: 6 }}>
            <div className="sv-between"><a href={g.id === "terrains" ? "/admin/moi/lancement/terrains" : `#${g.id}`}>{g.label}</a><span className="mda-tnum">{g.unread ? "pas lu" : `${g.done} sur ${g.total}`}</span></div>
            <Bar value={g.total && !g.unread ? g.done / g.total : 0} color={g.total > 0 && g.done === g.total ? "var(--adm-good)" : undefined} />
          </div>
        ))}
        <p className="sv-muted">Les terrains comptés ici sont ceux du noyau : sans eux, les ventes n&apos;ouvrent pas.</p>
      </section>
      {v.gauges.filter((g) => g.id !== "terrains").map((g) => (
        <section key={g.id} id={g.id} className="mda-card">
          <h2 style={{ marginBottom: 12 }}>{g.label}</h2>
          <ul className="sv-list" style={{ gap: 0 }}>{v.others.filter((i) => i.gauge === g.id).map((i) => <ItemLine key={i.id} i={i} />)}</ul>
        </section>
      ))}
    </>
  );
}

export function SummerFields({ v }: { v: LaunchGreen }) {
  const core = v.fields.filter((f) => f.core);
  const rest = v.fields.filter((f) => !f.core);
  const t = v.gauges.find((g) => g.id === "terrains")!;
  return (
    <>
      <header>
        <h1 className="mda-h1">{t.done} terrain{s(t.done)} sur {t.total} en main</h1>
        <p className="mda-lead">« Réservé » veut dire une confirmation écrite. Le contact, le prix et les notes des terrains de l&apos;académie sont dans <Link href="/admin/lancement/terrains">Contrats de terrain</Link>.</p>
      </header>
      {t.unread ? <p className="sv-note" data-tone="bad">Les contrats de terrain n&apos;ont pas pu être lus. Recharge la page.</p> : null}
      <section className="mda-card"><h2 style={{ marginBottom: 12 }}>Le noyau, à confirmer d&apos;abord</h2><ul className="sv-list" style={{ gap: 0 }}>{core.map((f) => <ItemLine key={f.id} i={f} contract={f.contract} />)}</ul></section>
      {rest.length ? <section className="mda-card"><h2 style={{ marginBottom: 4 }}>Le reste</h2><p className="sv-muted" style={{ marginBottom: 12 }}>Demande le prix et les dates. Ne signe rien avant d&apos;avoir assez de préventes.</p><ul className="sv-list" style={{ gap: 0 }}>{rest.map((f) => <ItemLine key={f.id} i={f} contract={f.contract} />)}</ul></section> : null}
    </>
  );
}

// ───────────────────────── Vendredi ─────────────────────────

export function FridayCoaching({ weekKey, reviews }: { weekKey: string; reviews: CoachingReview[] }) {
  const now = reviews.find((r) => r.week === weekKey);
  const { send, busy, error } = useSend();
  const [scores, setScores] = useState<(number | null)[]>(now?.scores ?? [null, null, null, null, null]);
  const [exercises, setExercises] = useState(now?.exercises ?? 0);
  const [text, setText] = useState(now?.simplification ?? "");
  const full = scores.every((x) => x !== null);
  const total = scores.reduce<number>((a, x) => a + (x ?? 0), 0);
  return (
    <>
      <section className="mda-card sv-card">
        <div className="sv-between"><h2>Ta semaine de coaching ({weekShort(weekKey)})</h2><b className="mda-num" style={{ whiteSpace: "nowrap" }}>{full ? `${total} / 10` : "— / 10"}</b></div>
        {COACHING_CRITERIA.map((c, i) => (
          <div key={c} className="sv-between" style={{ alignItems: "center", flexWrap: "wrap" }}>
            <span>{c}</span>
            <div className="sv-chips" role="group" aria-label={c}>{[0, 1, 2].map((n) => <button key={n} type="button" style={{ minWidth: 48 }} aria-pressed={scores[i] === n} onClick={() => setScores((x) => x.map((y, j) => (j === i ? n : y)))}>{n}</button>)}</div>
          </div>
        ))}
        <div className="sv-between" style={{ alignItems: "center" }}>
          <span>Exercices améliorés</span>
          <div className="sv-chips"><button type="button" aria-label="Un de moins" onClick={() => setExercises((n) => Math.max(0, n - 1))}>−</button><b className="mda-num" style={{ alignSelf: "center", minWidth: 32, textAlign: "center" }}>{exercises}</b><button type="button" aria-label="Un de plus" onClick={() => setExercises((n) => Math.min(50, n + 1))}>+</button></div>
        </div>
        <label className="sv-field">La seule simplification de la semaine prochaine<textarea className="admin-input" rows={2} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} placeholder="Moins de cônes, chronomètre déjà réglé…" /></label>
        <button type="button" className="admin-btn-primary" style={{ minHeight: 48 }} disabled={busy || !full || text.trim().length < 3} onClick={() => send({ action: "review", week: weekKey, scores, exercises, simplification: text })}>{now ? "Mettre à jour" : "Enregistrer"}</button>
        <Problem error={error} />
        <p className="sv-muted"><Link href="/admin/exercices">Ouvrir la banque d&apos;exercices</Link>. Rien n&apos;est envoyé aux coachs d&apos;ici.</p>
      </section>
      {reviews.length ? <section className="mda-card sv-card"><h2>Semaines passées</h2><ul className="sv-list">{reviews.map((r) => <li key={r.week}><b>{weekShort(r.week)} · {totalOf(r)} / 10</b> <span className="sv-muted">{r.exercises} exercice{s(r.exercises)}</span><br />{r.simplification}</li>)}</ul></section> : null}
    </>
  );
}

// ───────────────────────── Chiffres ─────────────────────────

export function NumbersForm({ offers, now, followers }: { offers: Offer[]; now: NumbersView["now"]; followers: NumbersView["followers"] }) {
  const { send, busy, error } = useSend();
  const [v, setV] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const num = (k: string) => (/^\d+$/.test((v[k] ?? "").replace(/\s/g, "")) ? Number(v[k].replace(/\s/g, "")) : null);
  const field = (k: string, label: string, old: number | null | undefined) => <label key={k}>{label}<input className="admin-input" inputMode="numeric" value={v[k] ?? ""} placeholder={old === null || old === undefined ? "pas noté" : String(old)} onChange={(e) => { setSaved(false); setV((x) => ({ ...x, [k]: e.target.value })); }} /></label>;
  const manual = followers.filter((f) => !f.auto);
  const bad = Object.values(v).some((x) => x.trim() && !/^[\d\s]+$/.test(x));
  const submit = async () => {
    const ad = num("ad");
    const ok = await send({ action: "numbers", sold: Object.fromEntries(offers.map((o) => [o.key, num(`o:${o.key}`)])), diagnostics: num("diag"), families: num("fam"), adCents: ad === null ? null : ad * 100, followers: Object.fromEntries(manual.map((f) => [`${f.scope}:${f.channel}`, num(`f:${f.scope}:${f.channel}`)])) });
    if (ok) { setV({}); setSaved(true); }
  };
  return (
    <form className="mda-card sv-card" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <h2>Noter mes chiffres du lundi</h2>
      <p className="sv-muted">Le total depuis le début, pas seulement la semaine. Une case vide garde le dernier chiffre. Jamais un nom d&apos;enfant ici.</p>
      <div className="sv-grid">{offers.map((o) => field(`o:${o.key}`, `${o.label} (${o.unit})`, now?.sold[o.key]))}</div>
      <div className="sv-grid">{field("diag", "Diagnostics reçus", now?.diagnostics)}{field("fam", "Familles JP Coach", now?.families)}{field("ad", "Publicité payée, en $", now?.adCents === null || now?.adCents === undefined ? null : Math.round(now.adCents / 100))}</div>
      {manual.length ? <><p className="sv-muted">Abonnés des comptes que le site ne lit pas tout seul :</p><div className="sv-grid">{manual.map((f) => field(`f:${f.scope}:${f.channel}`, `${f.scope === "perso" ? "JP Coach" : "New Valkyria"}, ${f.label}`, f.followers))}</div></> : null}
      {bad ? <p className="sv-note">Écris seulement des nombres entiers.</p> : null}
      <button className="admin-btn-primary" style={{ minHeight: 48 }} disabled={busy || bad || !Object.values(v).some((x) => x.trim())}>Enregistrer</button>
      {saved ? <p role="status" style={{ color: "var(--adm-good)" }}>Enregistré.</p> : null}
      <Problem error={error} />
    </form>
  );
}
