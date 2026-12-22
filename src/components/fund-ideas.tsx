"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { IDEA_STATUSES, ideaPotential, ideaRaised, sortIdeas, TOURNAMENTS_IDEA, TRIP_PROJECT, type FundIdea, type FundProject, type IdeaStatus } from "@/lib/fundraising";
import { dollars } from "@/lib/launch-calculator";

const show = (n: number | null, scale = 1) => (n === null ? "" : String(n / scale).replace(".", ","));
const read = (s: string, scale = 1) => {
  const t = s.replace(/[\s $]/g, "").replace(",", ".");
  const n = Number(t);
  return t && Number.isFinite(n) && n >= 0 ? Math.round(n * scale) : null;
};

const day = (iso: string) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
async function post(body: Record<string, unknown>) {
  const res = await fetch("/api/admin/suivis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Pas enregistré : réessaie dans un moment.");
}

/** L'argent reçu, montant par montant : on ajoute, on voit le total, on corrige. */
function Gifts({ idea }: { idea: FundIdea }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [on, setOn] = useState(today());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (body: Record<string, unknown>, after?: () => void) => {
    setBusy(true);
    setErr(null);
    try {
      await post(body);
      after?.();
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };
  const cents = read(amount, 100);
  return (
    <div>
      <h3>Ramassé : {dollars(ideaRaised(idea))}</h3>
      {idea.gifts.length ? (
        <ul className="fi-gifts">
          {idea.gifts.map((g) => (
            <li key={g.id}>
              <span>{g.note || "Montant reçu"}<small>{[day(g.on), g.by && `noté par ${g.by}`].filter(Boolean).join(" · ")}</small></span>
              <b>{dollars(g.cents)}</b>
              <button type="button" aria-label={`Effacer ${dollars(g.cents)}`} disabled={busy} onClick={() => confirm(`Effacer ce montant de ${dollars(g.cents)} ?`) && run({ action: "gift-remove", ideaId: idea.id, giftId: g.id })}>
                <Trash2 size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="fi-grid"
        onSubmit={(e) => {
          e.preventDefault();
          if (cents) void run({ action: "gift", ideaId: idea.id, cents, on, note }, () => (setAmount(""), setNote("")));
        }}
      >
        <label><span>Montant reçu ($)</span><input className="admin-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <label><span>Reçu le</span><input className="admin-input" type="date" required value={on} onChange={(e) => setOn(e.target.value)} /></label>
        <label><span>De qui ou de quoi</span><input className="admin-input" maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button type="submit" className="admin-btn-primary" disabled={busy || !cents}>Ajouter ce montant</button>
      </form>
      {err ? <p role="alert" style={{ margin: 0, color: "var(--adm-bad)" }}>{err}</p> : null}
    </div>
  );
}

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
      await post({ action: "idea", idea: x });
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
          <b>{dollars(ideaRaised(idea))}</b>
          <small>{p ? `sur ${dollars(p.cents)}${p.atMost ? " au maximum" : ""}` : "objectif à chiffrer"}</small>
        </span>
      </summary>
      {!isNew && x.detail ? <p style={{ margin: 0, whiteSpace: "pre-line" }}>{x.detail}</p> : null}
      {x.before ? <p className="fi-before"><strong>À régler avant :</strong> {x.before}</p> : null}
      {isNew ? null : <Gifts idea={idea} />}
      <details className="fi-edit" open={isNew || undefined}>
        <summary>Changer l&apos;idée</summary>
      <div className="fi-grid">
        <label><span>Idée</span><input className="admin-input" maxLength={120} value={x.title} onChange={(e) => up({ title: e.target.value })} /></label>
        <label><span>Pour quel projet</span><input className="admin-input" maxLength={80} value={x.project} onChange={(e) => up({ project: e.target.value })} /></label>
        <label><span>État</span>
          <select className="admin-input" value={x.status} onChange={(e) => up({ status: e.target.value as IdeaStatus })}>
            {IDEA_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        {x.id === TOURNAMENTS_IDEA ? null : <>
        <label><span>Ramassé par fille ($)</span><input className="admin-input" inputMode="decimal" defaultValue={show(x.perGirlCents, 100)} onChange={(e) => up({ perGirlCents: read(e.target.value, 100) })} /></label>
        <label><span>Nombre de filles</span><input className="admin-input" inputMode="numeric" defaultValue={show(x.girls)} onChange={(e) => up({ girls: read(e.target.value) })} /></label>
        <label><span>Ce que ça coûte ($)</span><input className="admin-input" inputMode="decimal" placeholder="à trouver" defaultValue={show(x.costCents, 100)} onChange={(e) => up({ costCents: read(e.target.value, 100) })} /></label>
        </>}
      </div>
      <label className="fi-wide"><span>Comment ça marche</span><textarea className="admin-input" rows={3} maxLength={800} value={x.detail} onChange={(e) => up({ detail: e.target.value })} /></label>
      <div className="fi-act">
        <button type="button" className="admin-btn-primary" disabled={busy || !dirty || !x.title.trim()} onClick={save}>Enregistrer</button>
        {msg ? <span role="alert" style={{ color: "var(--adm-bad)" }}>{msg}</span> : null}
      </div>
      </details>
    </details>
  );
}

export function FundIdeas({ ideas, trip }: { ideas: FundIdea[]; trip: FundProject }) {
  const [blank, setBlank] = useState<FundIdea | null>(null);
  return (
    <div className="fi">
      <style>{CSS}</style>
      <header>
        <div>
          <h1 className="mda-h1">Possibilités de financement</h1>
        </div>
        <button type="button" className="admin-btn-primary" onClick={() => setBlank({ id: crypto.randomUUID(), title: "", detail: "", project: TRIP_PROJECT, by: "", perGirlCents: null, girls: trip.girls || null, costCents: null, before: "", status: "idee", gifts: [] })}>
          <Plus size={16} aria-hidden /> Ajouter une idée
        </button>
      </header>
      <section className="mda-card">
        <h2 className="mda-h2">{trip.title}</h2>
        <p className="fi-big">{dollars(trip.raisedCents)} <small>ramassés sur {dollars(trip.goalCents)}</small></p>
        <div className="fi-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={trip.pct} aria-label="Argent ramassé pour le voyage"><span style={{ width: `${trip.pct}%` }} /></div>
        <p style={{ margin: 0 }}>{trip.offPerGirlCents ? `Chacune des ${trip.girls} familles paie déjà ${dollars(trip.offPerGirlCents)} de moins.` : `Chaque montant ramassé baisse le prix des ${trip.girls} familles.`}</p>
      </section>
      {blank ? <Idea key={blank.id} idea={blank} isNew onDone={() => setBlank(null)} /> : null}
      {sortIdeas(ideas).map((x) => <Idea key={`${x.id}-${JSON.stringify(x)}`} idea={x} />)}
    </div>
  );
}

const CSS = `
.admin-shell .fi { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); font-variant-numeric: tabular-nums; }
.admin-shell .fi header { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center; }
.admin-shell .fi .mda-card { margin: 0; }
.admin-shell .fi section { display: grid; gap: 12px; }
.admin-shell .fi h2, .admin-shell .fi h3 { margin: 0; }
.admin-shell .fi h3 { font-size: 1rem; font-weight: 600; margin-bottom: 8px; }
.admin-shell .fi-big { margin: 0; font-size: 2.2rem; line-height: 1.2; font-weight: 700; }
.admin-shell .fi-big small { display: inline; font-size: 1rem; }
.admin-shell .fi-bar { height: 12px; border-radius: 6px; background: var(--adm-surface-2); border: 1px solid var(--adm-line); overflow: hidden; }
.admin-shell .fi-bar span { display: block; height: 100%; background: var(--adm-good); }
.admin-shell .fi-gifts { list-style: none; margin: 0 0 12px; padding: 0; }
.admin-shell .fi-gifts li { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .fi-gifts li span { flex: 1; min-width: 0; }
.admin-shell .fi-gifts button { width: 44px; justify-content: center; border: 0; background: none; color: var(--adm-text-3); cursor: pointer; }
.admin-shell .fi form button { align-self: end; justify-content: center; }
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
