"use client";

import { Check, Clock, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useState } from "react";

import {
  AXIS_HELP,
  AXIS_LABEL,
  CHOICE_LABEL,
  COST_KIND_LABEL,
  COST_LABEL,
  PARENT_IRRITANTS,
  WHEN_LABEL,
  bangForBuck,
  commitments,
  costOf,
  isGrandSlam,
  solutionsOf,
  stats,
  type Choice,
  type Cost,
  type CostInfo,
  type CostKind,
  type IrritantState,
  type Solution,
  type SolutionAxis,
  type When
} from "@/lib/parent-irritants";

const CHOICE_STYLE: Record<Choice, { bg: string; fg: string; icon: typeof Check }> = {
  oui: { bg: "var(--adm-good-soft)", fg: "var(--adm-good)", icon: Check },
  "plus-tard": { bg: "var(--adm-warn-soft)", fg: "var(--adm-warn)", icon: Clock },
  non: { bg: "var(--adm-surface-3)", fg: "var(--adm-text-2)", icon: X }
};

async function post(body: Record<string, unknown>): Promise<IrritantState> {
  const res = await fetch("/api/admin/voix-parents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "Erreur");
  return j.state as IrritantState;
}

/** Problèmes des parents : chaque problème, ses solutions par axe, et le choix de JP pour chacune. */
export function ParentIrritants({ initial }: { initial: IrritantState }) {
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"fiche" | "rapport">("fiche");
  const s = stats(state);
  const commit = commitments(state);
  const retained = commit.flatMap((c) => c.items.map((i) => i.solution));
  const heavy = retained.filter((x) => costOf(x)?.cost === "eleve" && costOf(x)?.kind === "recurrent").length;
  const slams = retained.filter(isGrandSlam).length;

  const run = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    setError(null);
    try {
      setState(await post(body));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <section className="mda-card" style={{ display: "grid", gap: 16 }}>
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "baseline" }}>
          <div>
            <p style={{ margin: 0, fontSize: "2.25rem", fontWeight: 600, color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{s.oui}</p>
            <p className="mda-muted" style={{ margin: 0 }}>solution{s.oui > 1 ? "s" : ""} qu&apos;on s&apos;engage à faire</p>
          </div>
          <p className="mda-muted" style={{ margin: 0 }}>
            {s.plusTard} plus tard · {s.non} non · <strong style={{ color: "var(--adm-text)" }}>{s.open} à décider</strong> sur {s.total}
          </p>
        </div>
        {s.oui ? (
          <div style={{ display: "grid", gap: 12 }}>
            {commit
              .filter((c) => c.items.length)
              .map((c) => (
                <div key={c.when}>
                  <p style={{ margin: "0 0 6px", fontWeight: 600, fontSize: "0.875rem", color: "var(--adm-text)" }}>{WHEN_LABEL[c.when]} ({c.items.length})</p>
                  <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4, fontSize: "0.875rem", color: "var(--adm-text-2)", lineHeight: 1.5 }}>
                    {c.items.map(({ irritant, solution }) => (
                      <li key={solution.id}>
                        {solution.text} <span style={{ color: "var(--adm-text-3)" }}>({irritant.title.toLowerCase()})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--adm-text-2)" }}>
              Dans ce que vous avez retenu : <strong style={{ color: "var(--adm-text)" }}>{slams}</strong> à grand impact et petit coût
              {heavy ? (
                <>
                  , et <strong style={{ color: "var(--adm-bad)" }}>{heavy}</strong> à coût élevé à payer chaque saison (à chiffrer dans la fiche du projet)
                </>
              ) : null}
              .
            </p>
            <p className="mda-muted" style={{ margin: 0, fontSize: "0.8125rem" }}>Chaque solution retenue devient une tâche dans Mes tâches, due avant l&apos;ouverture des inscriptions de sa saison.</p>
          </div>
        ) : (
          <p className="mda-muted" style={{ margin: 0 }}>Rien de retenu pour l&apos;instant. Pour chaque idée plus bas, choisissez « On le fait », « Plus tard » ou « Non ».</p>
        )}
      </section>

      {error ? (
        <p role="alert" style={{ margin: "12px 0 0", color: "var(--adm-bad)" }}>
          {error}
        </p>
      ) : null}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 24 }}>
        <span className="mda-muted" style={{ fontSize: "0.8125rem" }}>Ordre des idées :</span>
        {(
          [
            ["fiche", "Comme dans la fiche"],
            ["rapport", "Grand impact, petit coût d'abord"]
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={sortBy === k}
            onClick={() => setSortBy(k)}
            className={sortBy === k ? "admin-btn-primary" : "admin-btn-ghost"}
            style={{ minHeight: 36 }}
          >
            {label}
          </button>
        ))}
        <span className="mda-muted" style={{ fontSize: "0.8125rem" }}>
          Payé une fois puis réutilisé à l&apos;infini (une vidéo, une routine, une page) vaut souvent mieux qu&apos;un coût à chaque séance.
        </span>
      </div>

      <div style={{ display: "grid", gap: 16, marginTop: 16 }}>
        {PARENT_IRRITANTS.map((irritant, n) => {
          const base = solutionsOf(irritant, state);
          const list = sortBy === "rapport" ? [...base].sort((a, b) => bangForBuck(b) - bangForBuck(a)) : base;
          const decided = list.filter((x) => state.picks[x.id]).length;
          return (
            <section key={irritant.id} id={irritant.id} className="mda-card" style={{ display: "grid", gap: 12 }}>
              <header style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
                <h2 className="mda-h" style={{ margin: 0 }}>
                  {n + 1}. {irritant.title}
                </h2>
                <span className="mda-muted" style={{ fontSize: "0.8125rem", fontVariantNumeric: "tabular-nums" }}>
                  {irritant.parents} parent{irritant.parents > 1 ? "s" : ""} · {decided} sur {list.length} décidé{decided > 1 ? "s" : ""}
                </span>
              </header>
              {irritant.words.length ? (
                <p style={{ margin: 0, fontStyle: "italic", color: "var(--adm-text-2)", fontSize: "0.875rem" }}>{irritant.words.map((w) => `« ${w} »`).join(" · ")}</p>
              ) : null}
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
                {list.map((sol) => (
                  <SolutionRow
                    key={sol.id}
                    sol={sol}
                    custom={sol.id.startsWith("perso-")}
                    pick={state.picks[sol.id]}
                    busy={busy === sol.id}
                    onPick={(choice, when) => run(sol.id, { action: "pick", id: sol.id, choice, when })}
                    onRemove={() => run(sol.id, { action: "remove", id: sol.id })}
                  />
                ))}
              </ul>
              <AddIdea busy={busy === `add-${irritant.id}`} onAdd={(axis, text, cost) => run(`add-${irritant.id}`, { action: "add", irritantId: irritant.id, axis, text, cost })} />
            </section>
          );
        })}
      </div>
    </>
  );
}

function SolutionRow({
  sol,
  custom,
  pick,
  busy,
  onPick,
  onRemove
}: {
  sol: Solution;
  custom: boolean;
  pick?: { choice: Choice; when?: When; by: string };
  busy: boolean;
  onPick: (choice: Choice | null, when?: When) => void;
  onRemove: () => void;
}) {
  const tone = pick ? CHOICE_STYLE[pick.choice] : null;
  return (
    <li
      style={{
        display: "grid",
        gap: 8,
        padding: "12px 14px",
        borderRadius: 10,
        background: tone ? tone.bg : "var(--adm-surface-2)",
        opacity: busy ? 0.6 : 1
      }}
    >
      <div>
        <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--adm-text-3)" }} title={AXIS_HELP[sol.axis]}>
          {AXIS_LABEL[sol.axis]}
          {custom ? " · votre idée" : ""}
          {sol.already ? ` · ${sol.already}` : ""}
        </p>
        <p style={{ margin: "2px 0 0", fontSize: "0.9375rem", color: "var(--adm-text)", lineHeight: 1.5 }}>{sol.text}</p>
        <CostLine sol={sol} />
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {(["oui", "plus-tard", "non"] as Choice[]).map((c) => {
          const on = pick?.choice === c;
          const Icon = CHOICE_STYLE[c].icon;
          return (
            <button
              key={c}
              type="button"
              disabled={busy}
              aria-pressed={on}
              onClick={() => onPick(on ? null : c, c === "oui" ? pick?.when ?? "ete-2027" : undefined)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                minHeight: 36,
                padding: "0 12px",
                borderRadius: 8,
                border: `1px solid ${on ? CHOICE_STYLE[c].fg : "var(--adm-border)"}`,
                background: on ? "var(--adm-surface)" : "transparent",
                color: on ? CHOICE_STYLE[c].fg : "var(--adm-text-2)",
                fontWeight: on ? 600 : 500,
                fontSize: "0.8125rem",
                cursor: "pointer"
              }}
            >
              <Icon size={14} aria-hidden />
              {CHOICE_LABEL[c]}
            </button>
          );
        })}
        {pick?.choice === "oui" ? (
          <select
            className="admin-input"
            aria-label="Pour quand"
            value={pick.when ?? "ete-2027"}
            disabled={busy}
            onChange={(e) => onPick("oui", e.target.value as When)}
            style={{ minHeight: 36, width: "auto" }}
          >
            {(Object.keys(WHEN_LABEL) as When[]).map((w) => (
              <option key={w} value={w}>
                {WHEN_LABEL[w]}
              </option>
            ))}
          </select>
        ) : null}
        {pick ? <span style={{ fontSize: "0.75rem", color: "var(--adm-text-3)" }}>par {pick.by}</span> : null}
        {custom ? (
          <button type="button" className="admin-btn-ghost" disabled={busy} onClick={onRemove} style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 4 }}>
            <Trash2 size={14} aria-hidden /> Retirer
          </button>
        ) : null}
      </div>
    </li>
  );
}

function AddIdea({ busy, onAdd }: { busy: boolean; onAdd: (axis: SolutionAxis, text: string, cost: CostInfo) => void }) {
  const [open, setOpen] = useState(false);
  const [axis, setAxis] = useState<SolutionAxis>("chose");
  const [text, setText] = useState("");
  const [cost, setCost] = useState<Cost>("faible");
  const [kind, setKind] = useState<CostKind>("unique");
  const [value, setValue] = useState<1 | 2 | 3>(2);
  if (!open)
    return (
      <button type="button" className="admin-btn-ghost" onClick={() => setOpen(true)} style={{ justifySelf: "start", display: "inline-flex", alignItems: "center", gap: 6 }}>
        <Plus size={14} aria-hidden /> Ajouter une idée
      </button>
    );
  return (
    <form
      style={{ display: "grid", gap: 8 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onAdd(axis, text, { cost, kind, value });
        setText("");
        setOpen(false);
      }}
    >
      <select className="admin-input" value={axis} onChange={(e) => setAxis(e.target.value as SolutionAxis)} aria-label="Type de solution">
        {(Object.keys(AXIS_LABEL) as SolutionAxis[]).map((a) => (
          <option key={a} value={a}>
            {AXIS_LABEL[a]} : {AXIS_HELP[a]}
          </option>
        ))}
      </select>
      <textarea className="admin-input" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Votre idée en une phrase" />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <select className="admin-input" value={cost} onChange={(e) => setCost(e.target.value as Cost)} aria-label="Coût" style={{ width: "auto" }}>
          {(Object.keys(COST_LABEL) as Cost[]).map((c) => (
            <option key={c} value={c}>
              {COST_LABEL[c]}
            </option>
          ))}
        </select>
        <select className="admin-input" value={kind} onChange={(e) => setKind(e.target.value as CostKind)} aria-label="Payé comment" style={{ width: "auto" }}>
          <option value="unique">Payé une fois</option>
          <option value="recurrent">À chaque séance ou saison</option>
        </select>
        <select className="admin-input" value={value} onChange={(e) => setValue(Number(e.target.value) as 1 | 2 | 3)} aria-label="Valeur pour les parents" style={{ width: "auto" }}>
          <option value={3}>Valeur forte</option>
          <option value={2}>Valeur moyenne</option>
          <option value={1}>Un petit plus</option>
        </select>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" className="admin-btn-primary" disabled={busy || !text.trim()}>
          Ajouter
        </button>
        <button type="button" className="admin-btn-ghost" onClick={() => setOpen(false)}>
          Annuler
        </button>
      </div>
    </form>
  );
}

const COST_COLOR: Record<Cost, string> = { faible: "var(--adm-good)", moyen: "var(--adm-warn)", eleve: "var(--adm-bad)" };

function CostLine({ sol }: { sol: Solution }) {
  const c = costOf(sol);
  if (!c) return <p style={{ margin: "4px 0 0", fontSize: "0.75rem", color: "var(--adm-text-3)" }}>Coût pas encore estimé</p>;
  return (
    <p style={{ margin: "4px 0 0", fontSize: "0.75rem", color: "var(--adm-text-2)", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      {isGrandSlam(sol) ? (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 600, color: "var(--adm-accent)" }}>
          <Sparkles size={12} aria-hidden /> Grand impact, petit coût
        </span>
      ) : null}
      <span>
        <strong style={{ color: COST_COLOR[c.cost] }}>{COST_LABEL[c.cost]}</strong>, {COST_KIND_LABEL[c.kind]}
      </span>
      <span>· Valeur pour les parents : {"●".repeat(c.value)}{"○".repeat(3 - c.value)}</span>
      {c.note ? <span style={{ color: "var(--adm-text-3)" }}>· {c.note}</span> : null}
    </p>
  );
}
