"use client";

import { ChevronDown, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Pill } from "@/components/mandalart/ui";
import { CATEGORY_LABEL, type Category } from "@/lib/inbox-agent";
import { isReserved, SOURCE_LABEL, type JpDecision } from "@/lib/jp-decisions";

type Form = Pick<JpDecision, "situation" | "decision" | "why" | "reply" | "category"> & { id: string | null };
const EMPTY: Form = { id: null, situation: "", decision: "", why: "", reply: "", category: "autre" };
const day = (iso: string) => new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Toronto" });

function Editor({ start, onClose }: { start: Form; onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const call = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin/courriels", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(json?.error ?? "Pas de réseau : réessaie.");
    onClose();
    router.refresh();
  };
  const field = (key: "situation" | "decision" | "why" | "reply", label: string, rows: number, hint?: string) => (
    <label style={{ display: "grid", gap: 4 }}>
      <span className="mda-label" style={{ textTransform: "none" }}>{label}</span>
      <textarea className="admin-input" rows={rows} value={f[key]} placeholder={hint} onChange={(e) => setF({ ...f, [key]: e.target.value })} style={{ fontFamily: "inherit", lineHeight: 1.5 }} />
    </label>
  );
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {field("situation", "La situation", 3, "Ex. Une famille s'inscrit quelques heures après la fin du rabais.")}
      {field("decision", "Ce que je décide", 2)}
      {field("why", "Pourquoi", 2, "Annie s'en sert pour les cas un peu différents.")}
      {field("reply", "Ma façon de le dire", 5)}
      <label style={{ display: "grid", gap: 4, maxWidth: 260 }}>
        <span className="mda-label" style={{ textTransform: "none" }}>Sujet</span>
        <select className="admin-input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as Category })}>
          {Object.entries(CATEGORY_LABEL).map(([k, l]) => (
            <option key={k} value={k}>{l}</option>
          ))}
        </select>
      </label>
      {error ? <p role="alert" style={{ margin: 0, fontSize: "0.88rem", color: "var(--adm-bad)" }}>{error}</p> : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button type="button" className="admin-btn-primary" disabled={busy || !f.situation.trim() || !f.decision.trim()} onClick={() => call({ action: "decision-save", decisionId: f.id, situation: f.situation, decision: f.decision, why: f.why, reply: f.reply, category: f.category })}>
          {busy ? "…" : "Enregistrer"}
        </button>
        <button type="button" className="admin-btn-ghost" onClick={onClose}>Annuler</button>
        {f.id ? (
          <button type="button" className="admin-btn-ghost" disabled={busy} style={{ marginLeft: "auto", color: "var(--adm-bad)" }} onClick={() => (window.confirm("Oublier cette décision ? Annie ne s'en servira plus.") ? call({ action: "decision-delete", decisionId: f.id }) : undefined)}>
            Oublier
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Card({ d }: { d: JpDecision }) {
  const [edit, setEdit] = useState(false);
  return (
    <details className="mda-card" style={{ padding: 0 }}>
      <summary style={{ listStyle: "none", cursor: "pointer", padding: "14px 16px", display: "flex", gap: 12, justifyContent: "space-between", alignItems: "flex-start" }}>
        <span style={{ minWidth: 0, display: "grid", gap: 3 }}>
          <strong style={{ fontWeight: 600, color: "var(--adm-text)" }}>{d.decision}</strong>
          <span style={{ fontSize: "0.88rem", color: "var(--adm-text-2)", lineHeight: 1.45 }}>{d.situation}</span>
        </span>
        <span style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
          {!d.why ? <Pill tone="warn">Pourquoi ?</Pill> : null}
          <ChevronDown size={16} aria-hidden style={{ color: "var(--adm-text-3)" }} />
        </span>
      </summary>
      <div style={{ padding: "0 16px 16px", display: "grid", gap: 10 }}>
        {edit ? (
          <Editor start={{ id: d.id, situation: d.situation, decision: d.decision, why: d.why, reply: d.reply, category: d.category }} onClose={() => setEdit(false)} />
        ) : (
          <>
            {d.why ? <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--adm-text-2)" }}><b style={{ color: "var(--adm-text)" }}>Pourquoi : </b>{d.why}</p> : null}
            {d.reply ? <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: "0.9rem", lineHeight: 1.5, color: "var(--adm-text)", border: "1px solid var(--adm-border)", borderRadius: 8, padding: "10px 12px" }}>{d.reply}</p> : null}
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: "0.8rem", color: "var(--adm-text-3)" }}>{SOURCE_LABEL[d.source]} · {day(d.at)}</span>
              <button type="button" className="admin-btn-ghost" onClick={() => setEdit(true)}>{d.why ? "Corriger" : "Dire pourquoi"}</button>
            </div>
          </>
        )}
      </div>
    </details>
  );
}

/** Mes décisions : ce qu'Annie peut faire seule d'après JP, et ce qu'elle prépare pour son oui. */
export function JpDecisions({ list }: { list: JpDecision[] }) {
  const [adding, setAdding] = useState(false);
  const group = (title: string, hint: string, rows: JpDecision[]) =>
    rows.length ? (
      <section style={{ display: "grid", gap: 10, gridTemplateColumns: "minmax(0, 1fr)" }}>
        <div>
          <h2 className="mda-h2">{title} <span style={{ color: "var(--adm-text-3)", fontWeight: 400 }}>({rows.length})</span></h2>
          <p className="mda-muted" style={{ margin: 0 }}>{hint}</p>
        </div>
        {rows.map((d) => <Card key={d.id} d={d} />)}
      </section>
    ) : null;
  return (
    <>
      <header>
        <p className="mda-eyebrow">Annie</p>
        <h1 className="mda-h1">Mes décisions</h1>
        <p className="mda-lead">Chaque fois que tu règles une situation, elle est retenue ici, sans aucun nom. Au prochain cas semblable, Annie répond comme toi.</p>
      </header>
      {adding ? (
        <div className="mda-card"><Editor start={EMPTY} onClose={() => setAdding(false)} /></div>
      ) : (
        <button type="button" className="admin-btn-primary" onClick={() => setAdding(true)} style={{ justifySelf: "start", display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Plus size={16} aria-hidden /> Ajouter une décision
        </button>
      )}
      {group("Annie peut régler seule", "Elle suit ta manière quand la réponse est vérifiée.", list.filter((d) => !isReserved(d)))}
      {group("Annie prépare, tu dis oui", "Argent, annulation, confidentiel, sécurité : la réponse est écrite comme la tienne, rien ne part sans toi.", list.filter(isReserved))}
      {!list.length ? <p className="mda-muted">Aucune décision retenue pour l&apos;instant.</p> : null}
    </>
  );
}
