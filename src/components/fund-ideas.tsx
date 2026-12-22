"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { IDEA_STATUSES, ideaPotential, raisedTotal, sortIdeas, type FundIdea, type IdeaStatus } from "@/lib/fundraising";
import { dollars } from "@/lib/launch-calculator";

const show = (n: number | null, scale = 1) => (n === null ? "" : String(n / scale).replace(".", ","));
const read = (s: string, scale = 1) => {
  const t = s.replace(/[\s $]/g, "").replace(",", ".");
  const n = Number(t);
  return t && Number.isFinite(n) && n >= 0 ? Math.round(n * scale) : null;
};

function Idea({ idea, isNew, onDone }: { idea: FundIdea; isNew?: boolean; onDone?: () => void }) {
  const router = useRouter();
  const [x, setX] = useState(idea);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = isNew || JSON.stringify(x) !== JSON.stringify(idea);
  const p = ideaPotential(x);
  const up = (y: Partial<FundIdea>) => (setX({ ...x, ...y }), setMsg(null));
  const save = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/suivis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "idea", idea: x }) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Pas enregistré : réessaie dans un moment.");
      onDone?.();
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="mda-card" open={isNew || undefined}>
      <summary>
        <span>
          <strong>{x.title || "Nouvelle idée"}</strong>
          <small>{[IDEA_STATUSES.find((s) => s.key === x.status)?.label, x.project, x.by ? `idée de ${x.by}` : ""].filter(Boolean).join(" · ")}</small>
        </span>
        <span style={{ textAlign: "right" }}>
          <b>{p ? dollars(p.cents) : "à chiffrer"}</b>
          {p?.atMost ? <small>au maximum</small> : null}
        </span>
      </summary>
      {!isNew && x.detail ? <p style={{ margin: 0, whiteSpace: "pre-line" }}>{x.detail}</p> : null}
      {x.before ? <p className="fi-before"><strong>À régler avant :</strong> {x.before}</p> : null}
      <div className="fi-grid">
        <label><span>Idée</span><input className="admin-input" maxLength={120} value={x.title} onChange={(e) => up({ title: e.target.value })} /></label>
        <label><span>Pour quel projet</span><input className="admin-input" maxLength={80} value={x.project} onChange={(e) => up({ project: e.target.value })} /></label>
        <label><span>État</span>
          <select className="admin-input" value={x.status} onChange={(e) => up({ status: e.target.value as IdeaStatus })}>
            {IDEA_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        <label><span>Ramassé par fille ($)</span><input className="admin-input" inputMode="decimal" defaultValue={show(x.perGirlCents, 100)} onChange={(e) => up({ perGirlCents: read(e.target.value, 100) })} /></label>
        <label><span>Nombre de filles</span><input className="admin-input" inputMode="numeric" defaultValue={show(x.girls)} onChange={(e) => up({ girls: read(e.target.value) })} /></label>
        <label><span>Ce que ça coûte ($)</span><input className="admin-input" inputMode="decimal" placeholder="à trouver" defaultValue={show(x.costCents, 100)} onChange={(e) => up({ costCents: read(e.target.value, 100) })} /></label>
        <label><span>Vraiment ramassé ($)</span><input className="admin-input" inputMode="decimal" defaultValue={x.raisedCents ? show(x.raisedCents, 100) : ""} onChange={(e) => up({ raisedCents: read(e.target.value, 100) ?? 0 })} /></label>
      </div>
      <label className="fi-wide"><span>Comment ça marche</span><textarea className="admin-input" rows={3} maxLength={800} value={x.detail} onChange={(e) => up({ detail: e.target.value })} /></label>
      <div className="fi-act">
        <button type="button" className="admin-btn-primary" disabled={busy || !dirty || !x.title.trim()} onClick={save}>Enregistrer</button>
        {msg ? <span role="alert" style={{ color: "var(--adm-bad)" }}>{msg}</span> : null}
      </div>
    </details>
  );
}

export function FundIdeas({ ideas }: { ideas: FundIdea[] }) {
  const [blank, setBlank] = useState<FundIdea | null>(null);
  const raised = raisedTotal(ideas);
  return (
    <div className="fi">
      <style>{CSS}</style>
      <header>
        <div>
          <h1 className="mda-h1">Possibilités de financement</h1>
          <p className="mda-muted" style={{ margin: 0 }}>{raised ? `${dollars(raised)} ramassés jusqu'ici.` : "Rien de ramassé pour l'instant."}</p>
        </div>
        <button type="button" className="admin-btn-primary" onClick={() => setBlank({ id: crypto.randomUUID(), title: "", detail: "", project: "Voyage en France 2028", by: "", perGirlCents: null, girls: null, costCents: null, before: "", status: "idee", raisedCents: 0 })}>
          <Plus size={16} aria-hidden /> Ajouter une idée
        </button>
      </header>
      {blank ? <Idea key={blank.id} idea={blank} isNew onDone={() => setBlank(null)} /> : null}
      {sortIdeas(ideas).map((x) => <Idea key={`${x.id}-${JSON.stringify(x)}`} idea={x} />)}
    </div>
  );
}

const CSS = `
.admin-shell .fi { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); font-variant-numeric: tabular-nums; }
.admin-shell .fi header { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center; }
.admin-shell .fi details { margin: 0; }
.admin-shell .fi details[open] { display: grid; gap: 14px; }
.admin-shell .fi summary { display: flex; justify-content: space-between; align-items: center; gap: 16px; min-height: 48px; cursor: pointer; }
.admin-shell .fi summary b { white-space: nowrap; }
.admin-shell .fi details > *:not(summary) { margin-top: 12px !important; }
.admin-shell .fi small { display: block; color: var(--adm-text-3); font-size: 0.82rem; font-weight: 400; }
.admin-shell .fi-before { padding: 12px 14px; border-radius: 10px; background: var(--adm-surface-2); border: 1px solid var(--adm-line); }
.admin-shell .fi-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr)); }
.admin-shell .fi label { display: grid; gap: 4px; font-size: 0.85rem; }
.admin-shell .fi input, .admin-shell .fi select, .admin-shell .fi textarea { width: 100%; min-height: 44px; font-size: 1rem; }
.admin-shell .fi button { min-height: 44px; display: inline-flex; align-items: center; gap: 6px; }
.admin-shell .fi-act { display: flex; gap: 12px; align-items: center; }
`;
