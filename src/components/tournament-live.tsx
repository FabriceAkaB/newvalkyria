"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { PublicMatch, PublicSide, PublicView } from "@/lib/hosted-tournament";
import { clubInitials, crestColors } from "@/lib/match-results-core";

import "./tournament-live.css";

/** Le tournoi en direct : les parents suivent leur équipe, les tables entrent les scores. Relu toutes les 20 secondes. */

const day = (iso: string) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");
const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k) ?? "";
    } catch {
      return "";
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      // stockage refusé
    }
  }
};
type Draft = { a: number; b: number; pa: number | null; pb: number | null; done: boolean };

/** Le blason du club ; ses initiales tant qu'on ne l'a pas ; rien pour une place pas encore connue. */
function Crest({ s, size = 34 }: { s: PublicSide; size?: number }) {
  if (!s.known) return <i className="tl-crest" data-empty aria-hidden style={{ width: size, height: size }}>?</i>;
  // eslint-disable-next-line @next/next/no-img-element
  if (s.ours || s.logo) return <i className="tl-crest" aria-hidden style={{ width: size, height: size }}><img src={s.ours ? "/logo.png" : s.logo!} data-ours={s.ours || undefined} alt="" loading="lazy" /></i>;
  // « ESM 2016 » : les initiales du club, sans l'année.
  const club = s.name.replace(/\b(19|20)\d{2}\b/g, "").trim() || s.name;
  const c = crestColors(club);
  return <i className="tl-crest" aria-hidden style={{ width: size, height: size, background: c.bg, color: c.fg, fontSize: size * 0.36 }}>{clubInitials(club)}</i>;
}
const Named = ({ s }: { s: PublicSide }) => <span className="tl-named"><Crest s={s} /><span>{s.name}</span></span>;

function Result({ m }: { m: PublicMatch }) {
  const s = m.score;
  const w = s?.done ? (s.a !== s.b ? s.a > s.b : s.pa !== null && s.pb !== null ? s.pa > s.pb : null) : null;
  const pens = (p: number | null | undefined) => (p === null || p === undefined ? "" : ` (${p})`);
  return (
    <>
      <div className="tl-row" data-known={m.a.known} data-lost={w === false}><Named s={m.a} /><b>{s ? `${s.a}${pens(s.pa)}` : ""}</b></div>
      <div className="tl-row" data-known={m.b.known} data-lost={w === true}><Named s={m.b} /><b>{s ? `${s.b}${pens(s.pb)}` : ""}</b></div>
    </>
  );
}
function Step({ label, side, value, onChange }: { label: string; side: PublicSide; value: number; onChange: (n: number) => void }) {
  return (
    <div className="tl-row">
      <Named s={side} />
      <div className="tl-step">
        <button type="button" aria-label={`Un de moins pour ${label}`} onClick={() => onChange(Math.max(0, value - 1))}>−</button>
        <output aria-live="polite">{value}</output>
        <button type="button" aria-label={`Un de plus pour ${label}`} onClick={() => onChange(Math.min(99, value + 1))}>+</button>
      </div>
    </div>
  );
}
function ScoreForm({ m, onSend, onClose }: { m: PublicMatch; onSend: (d: Draft) => Promise<string | null>; onClose: () => void }) {
  const [d, setD] = useState<Draft>({ a: m.score?.a ?? 0, b: m.score?.b ?? 0, pa: m.score?.pa ?? null, pb: m.score?.pb ?? null, done: true });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const tie = m.phase !== "poule" && d.a === d.b;
  const go = async (done: boolean) => {
    setBusy(true);
    const e = await onSend({ ...d, pa: tie ? (d.pa ?? 0) : null, pb: tie ? (d.pb ?? 0) : null, done });
    setBusy(false);
    if (e) setErr(e);
    else onClose();
  };
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <Step side={m.a} label={m.a.name} value={d.a} onChange={(a) => setD({ ...d, a })} />
      <Step side={m.b} label={m.b.name} value={d.b} onChange={(b) => setD({ ...d, b })} />
      {tie ? (
        <>
          <p className="tl-soft">Égalité : tirs au but</p>
          <Step side={m.a} label={m.a.name} value={d.pa ?? 0} onChange={(pa) => setD({ ...d, pa })} />
          <Step side={m.b} label={m.b.name} value={d.pb ?? 0} onChange={(pb) => setD({ ...d, pb })} />
        </>
      ) : null}
      {err ? <p role="alert" className="tl-err">{err}</p> : null}
      <div className="tl-pick">
        <button type="button" className="tl-btn" disabled={busy} onClick={() => go(true)}>Match fini</button>
        <button type="button" className="tl-btn" data-ghost disabled={busy} onClick={() => go(false)}>Score en cours</button>
        <button type="button" className="tl-btn" data-ghost disabled={busy} onClick={onClose}>Fermer</button>
      </div>
    </div>
  );
}

export function TournamentLive({ initial, token, table }: { initial: PublicView; token: string; table: boolean }) {
  const [v, setV] = useState(initial);
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [queue, setQueue] = useState<Record<string, Draft>>({});
  const [refused, setRefused] = useState<string | null>(null);
  const qk = `nv_pointage_${token}`;

  const read = useCallback(async () => {
    const r = await fetch(`/api/tournoi/${token}${table ? "?table=1" : ""}`, { cache: "no-store", signal: AbortSignal.timeout(12_000) }).catch(() => null);
    if (r?.ok) setV(await r.json());
  }, [token, table]);
  const send = useCallback(
    async (matchId: string, score: Draft): Promise<{ ok: boolean; offline: boolean; error: string | null }> => {
      const r = await fetch(`/api/tournoi/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ matchId, score }), signal: AbortSignal.timeout(12_000) }).catch(() => null);
      if (!r || r.status >= 500) return { ok: false, offline: true, error: null };
      return r.ok ? { ok: true, offline: false, error: null } : { ok: false, offline: false, error: (await r.json().catch(() => null))?.error ?? "Refusé." };
    },
    [token]
  );
  useEffect(() => {
    const first = setTimeout(() => {
      setFilter(store.get(`nv_tournoi_${token}`));
      if (table) {
        try {
          setQueue(JSON.parse(store.get(qk) || "{}"));
        } catch {
          // rien à reprendre
        }
      }
    }, 0);
    const t = setInterval(() => document.visibilityState === "visible" && void read(), 20_000);
    return () => (clearTimeout(first), clearInterval(t));
  }, [read, token, table, qk]);
  // Les scores gardés sur l'appareil quand le réseau coupe repartent tout seuls, dans l'ordre.
  useEffect(() => {
    if (!Object.keys(queue).length) return;
    const t = setInterval(async () => {
      for (const [id, d] of Object.entries(queue)) {
        const r = await send(id, d);
        if (r.offline) return;
        if (r.error) setRefused(`Un score a été refusé : ${r.error}`);
        setQueue((q) => {
          const { [id]: gone, ...rest } = q;
          void gone;
          store.set(qk, JSON.stringify(rest));
          return rest;
        });
      }
      void read();
    }, 8_000);
    return () => clearInterval(t);
  }, [queue, send, read, qk]);

  const teams = useMemo(() => [...new Set(v.categories.flatMap((c) => c.pools.flatMap((p) => p.rows.map((r) => r.name))))].sort((a, b) => a.localeCompare(b, "fr")), [v]);
  const fields = [...new Set(v.matches.map((m) => m.field))];
  const list = v.matches.filter((m) => !filter || (filter.startsWith("cat:") ? m.category === filter.slice(4) : filter.startsWith("ter:") ? m.field === filter.slice(4) : m.a.name === filter || m.b.name === filter));
  const times = [...new Set(list.map((m) => m.time))];
  const waiting = Object.keys(queue).length;
  const cats = v.categories.filter((c) => !filter || filter.startsWith("ter:") || (filter.startsWith("cat:") ? c.name === filter.slice(4) : c.pools.some((p) => p.rows.some((r) => r.name === filter))));

  return (
    <div className="tl">
      <header>
        <h1>{v.name}</h1>
        <p className="tl-soft">{[day(v.date), v.place].filter(Boolean).join(" · ")}</p>
      </header>
      {waiting ? <p role="status" className="tl-note">Hors réseau : {waiting} score{waiting > 1 ? "s" : ""} gardé{waiting > 1 ? "s" : ""} sur cet appareil. {waiting > 1 ? "Ils partent" : "Il part"} tout seul{waiting > 1 ? "s" : ""}, laisse la page ouverte.</p> : null}
      {refused ? <p role="alert" className="tl-err">{refused}</p> : null}
      <div className="tl-pick">
        <select aria-label={table ? "Mon terrain" : "Mon équipe"} value={filter} onChange={(e) => (setFilter(e.target.value), store.set(`nv_tournoi_${token}`, e.target.value))}>
          <option value="">{table ? "Tous les terrains" : "Toutes les équipes"}</option>
          {table ? <optgroup label="Terrain">{fields.map((f) => <option key={f} value={`ter:${f}`}>{f}</option>)}</optgroup> : null}
          <optgroup label="Équipe">{teams.map((t) => <option key={t} value={t}>{t}</option>)}</optgroup>
          <optgroup label="Catégorie">{v.categories.map((c) => <option key={c.id} value={`cat:${c.name}`}>{c.name}</option>)}</optgroup>
        </select>
      </div>

      {cats.some((c) => c.podium[0]) ? cats.filter((c) => c.podium[0]).map((c) => (
        <section key={c.id} className="tl-card">
          <h2>{c.name} : le podium</h2>
          <ol className="tl-podium">{c.podium.map((n, i) => (n ? <li key={i}><span>{i ? `${i + 1}e` : "1re"}</span><Named s={n} /></li> : null))}</ol>
        </section>
      )) : null}

      <section style={{ display: "grid", gap: 12 }}>
        <h2>Les matchs</h2>
        {times.length ? times.map((t) => (
          <div key={t} className="tl-card">
            <p className="tl-time">{t}</p>
            {list.filter((m) => m.time === t).map((m) => (
              <div key={m.id} className="tl-match">
                <div className="tl-meta"><span>{m.field}</span><span>{m.category}</span>{m.phase !== "poule" ? <b>{m.label}</b> : null}{m.score && !m.score.done ? <span className="tl-live">En cours</span> : null}{queue[m.id] ? <span className="tl-live">En attente d&apos;envoi</span> : null}</div>
                {open === m.id ? (
                  <ScoreForm
                    m={m}
                    onClose={() => setOpen(null)}
                    onSend={async (d) => {
                      const r = await send(m.id, d);
                      if (r.error) return r.error;
                      if (r.offline) setQueue((q) => { const n = { ...q, [m.id]: d }; store.set(qk, JSON.stringify(n)); return n; });
                      setV((x) => ({ ...x, matches: x.matches.map((y) => (y.id === m.id ? { ...y, score: d } : y)) }));
                      if (r.ok) void read();
                      return null;
                    }}
                  />
                ) : (
                  <>
                    <Result m={m} />
                    {table && m.a.known && m.b.known ? <button type="button" className="tl-btn" data-ghost={m.score?.done ? true : undefined} style={{ justifySelf: "start" }} onClick={() => setOpen(m.id)}>{m.score?.done ? "Corriger" : "Entrer le score"}</button> : null}
                  </>
                )}
              </div>
            ))}
          </div>
        )) : <p className="tl-soft">{v.matches.length ? "Aucun match pour ce choix." : "L'horaire arrive bientôt."}</p>}
      </section>

      {cats.map((c) => c.pools.map((p) => (
        <section key={`${c.id}${p.id}`} className="tl-card">
          <h2>{c.name}{c.pools.length > 1 ? `, poule ${p.id}` : ""}</h2>
          <div className="tl-scroll">
            <table>
              <thead><tr><th scope="col"></th><th scope="col">Équipe</th><th scope="col">J</th><th scope="col">G</th><th scope="col">N</th><th scope="col">P</th><th scope="col">Diff.</th><th scope="col">Pts</th></tr></thead>
              <tbody>{p.rows.map((r, i) => <tr key={r.teamId}><td>{i + 1}</td><td><Named s={r} /></td><td>{r.played}</td><td>{r.won}</td><td>{r.drawn}</td><td>{r.lost}</td><td>{r.gf - r.ga > 0 ? "+" : ""}{r.gf - r.ga}</td><td><b>{r.points}</b></td></tr>)}</tbody>
            </table>
          </div>
        </section>
      )))}
      {cats.length ? <p className="tl-soft"><small>J : joués, G : gagnés, N : nuls, P : perdus. Gagner donne 3 points, un nul 1. À égalité : le match entre les deux équipes, puis la différence de buts.</small></p> : null}
      {v.rules ? <section className="tl-card"><h2>Les règles</h2><p style={{ whiteSpace: "pre-line", marginTop: 8 }}>{v.rules}</p></section> : null}
    </div>
  );
}
