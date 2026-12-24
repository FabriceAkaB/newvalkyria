"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";

import { postJson } from "@/lib/admin-post";
import { metricOf, METRICS, VERDICT, type Judged } from "@/lib/growth";
import { clock } from "@/lib/site-visits";

/** Décisions et résultats : noter ce qu'on essaie, puis voir si ça a donné. */

const small = { margin: 0, fontSize: "0.8125rem", color: "var(--adm-text-2)", lineHeight: 1.5 } as const;
const field = { display: "grid", gap: 4, fontSize: "0.8125rem", color: "var(--adm-text-2)", minWidth: 0 } as const;
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-CA", { day: "numeric", month: "long" });
const val = (n: number | null, metric: string | null) => (n === null ? "—" : metricOf(metric)?.unit === "s" ? clock(Math.round(n)) : n.toLocaleString("fr-CA"));

export function DecisionForm({ today }: { today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!open) return <button type="button" className="admin-btn-primary" style={{ justifySelf: "start", display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => setOpen(true)}><Plus size={16} aria-hidden /> Noter une décision</button>;
  return (
    <form
      className="mda-card"
      style={{ display: "grid", gap: 12 }}
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setBusy(true);
        setMsg(null);
        try {
          await postJson("/api/admin/decisions", { action: "add", title: f.get("title"), why: f.get("why"), metric: f.get("metric") || null, days: Number(f.get("days")), madeOn: f.get("madeOn") }, { tries: 1 });
          setOpen(false);
          router.refresh();
        } catch (x) {
          setMsg(x instanceof Error ? x.message : "Erreur");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label style={field}>Ce qu&apos;on décide<input className="admin-input" name="title" required maxLength={200} placeholder="Ex. Deux vidéos par jour au lieu d'une" /></label>
      <label style={field}>Pourquoi (facultatif)<input className="admin-input" name="why" maxLength={500} /></label>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: 12 }}>
        <label style={field}>Quel chiffre ça doit faire monter<select className="admin-input" name="metric" defaultValue="essais">{METRICS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}<option value="">Aucun, je juge moi-même</option></select></label>
        <label style={field}>On juge après<select className="admin-input" name="days" defaultValue="14"><option value="7">7 jours</option><option value="14">14 jours</option><option value="28">28 jours</option><option value="60">60 jours</option></select></label>
        <label style={field}>Décidé le<input className="admin-input" type="date" name="madeOn" required max={today} defaultValue={today} /></label>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button className="admin-btn-primary" disabled={busy}>{busy ? "Un instant…" : "Noter"}</button>
        <button type="button" className="admin-btn-ghost" onClick={() => setOpen(false)}>Annuler</button>
        {msg ? <span role="alert" style={{ color: "var(--adm-bad)", fontSize: "0.875rem" }}>{msg}</span> : null}
      </div>
    </form>
  );
}

export function DecisionCard({ d }: { d: Judged }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const v = VERDICT[d.verdict];
  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    setMsg(null);
    try {
      await postJson("/api/admin/decisions", body, { tries: 1 });
      router.refresh();
    } catch (x) {
      setMsg(x instanceof Error ? x.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };
  return (
    <li style={{ display: "grid", gap: 8, padding: "16px 0", borderTop: "1px solid var(--adm-line)", minWidth: 0 }}>
      <div style={{ display: "flex", gap: 12, justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap" }}>
        <strong style={{ color: "var(--adm-text)", minWidth: 0, overflowWrap: "anywhere" }}>{d.title}</strong>
        <span className="mda-pill" data-tone={v.tone}>{v.label}{d.final ? " (décidé)" : ""}</span>
      </div>
      <p style={small}>{day(d.madeOn)}, par {d.by}.{d.why ? ` ${d.why}` : ""}</p>
      {d.metric ? (
        <p style={{ margin: 0, color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>
          {metricOf(d.metric)?.label} : {val(d.before, d.metric)} avant, <b>{val(d.after, d.metric)} {d.verdict === "trop-tot" ? "jusqu'ici" : "après"}</b>
          {d.changePct !== null && d.verdict !== "trop-tot" ? <span style={{ color: "var(--adm-text-2)" }}> ({d.changePct > 0 ? "+" : ""}{d.changePct} %)</span> : null}
        </p>
      ) : null}
      {d.verdict === "trop-tot" ? <p style={small}>Verdict le {day(d.judgeOn)}.</p> : null}
      {d.verdict === "pas-assez" ? <p style={small}>Trop peu de monde pour conclure. Décide toi-même, ou laisse plus de temps.</p> : null}
      {d.mixedWith.length ? <p style={{ ...small, color: "var(--adm-warn)" }}>En même temps que : {d.mixedWith.join(", ")}. On ne sait pas laquelle a compté.</p> : null}
      {d.finalNote ? <p style={small}>« {d.finalNote} »</p> : null}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {d.final ? (
          <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => act({ action: "close", id: d.id, final: null })}>Rouvrir</button>
        ) : (
          <>
            <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => act({ action: "close", id: d.id, final: "garder" })}>On garde</button>
            <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => act({ action: "close", id: d.id, final: "couper" })}>On coupe</button>
          </>
        )}
        <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => window.confirm("Effacer cette décision ?") && act({ action: "remove", id: d.id })}>Effacer</button>
      </div>
      {msg ? <p role="alert" style={{ ...small, color: "var(--adm-bad)" }}>{msg}</p> : null}
    </li>
  );
}
