"use client";

import { Check, CheckCheck, ChevronDown, Clock, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";

import {
  AXIS_HELP,
  AXIS_LABEL,
  CHOICE_LABEL,
  COST_KIND_LABEL,
  COST_LABEL,
  WHEN_LABEL,
  COST_BAND,
  SOLUTION_SORTS,
  sortSolutions,
  type SolutionSort,
  commitments,
  costOf,
  irritantsOf,
  isGrandSlam,
  isSettled,
  solutionsOf,
  stats,
  voiceProgress,
  type Choice,
  type Cost,
  type CostInfo,
  type CostKind,
  type Irritant,
  type IrritantState,
  type ParentComment,
  type Solution,
  type SolutionAxis,
  type When
} from "@/lib/parent-irritants";

const CHOICE_STYLE: Record<Choice, { bg: string; fg: string; icon: typeof Check }> = {
  oui: { bg: "var(--adm-good-soft)", fg: "var(--adm-good)", icon: Check },
  deja: { bg: "var(--adm-good-soft)", fg: "var(--adm-good)", icon: CheckCheck },
  "plus-tard": { bg: "var(--adm-warn-soft)", fg: "var(--adm-warn)", icon: Clock },
  non: { bg: "var(--adm-surface-3)", fg: "var(--adm-text-2)", icon: X }
};

async function post(body: Record<string, unknown>): Promise<IrritantState> {
  const res = await fetch("/api/admin/voix-parents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "Erreur");
  return j.state as IrritantState;
}

async function send(body: Record<string, unknown>): Promise<void> {
  const res = await fetch("/api/admin/voix-parents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Pas enregistré : réessaie dans un moment.");
}

const day = (iso: string) => new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Toronto" });
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? "s" : ""}`;

type View = "a-regler" | "regles" | "a-lire" | "tous";

/** Problèmes des parents : chaque problème, les mots exacts des familles, ses solutions par axe et le choix de JP.
 *  `comments` = tout ce que les parents ont écrit ; un commentaire pas encore lu attend dans « À lire ». */
export function ParentIrritants({ initial, comments = [], onChange }: { initial: IrritantState; comments?: ParentComment[]; onChange?: () => void }) {
  const [state, setState] = useState(initial);
  const [notes, setNotes] = useState(comments);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("a-regler");
  const [open, setOpen] = useState<string | null>(null);
  const [sort, setSort] = useState<SolutionSort>("meilleures");
  const [more, setMore] = useState(false);
  const [title, setTitle] = useState("");
  const s = stats(state);
  const retained = commitments(state);
  const progress = voiceProgress(state, notes);

  const byProblem = useMemo(() => {
    const m = new Map<string, ParentComment[]>();
    for (const c of notes) for (const id of c.links ?? []) m.set(id, [...(m.get(id) ?? []), c]);
    return m;
  }, [notes]);
  const all = irritantsOf(state);
  // Le nombre de commentaires reliés, ou celui de la fiche quand il est plus grand : le plus nommé en premier.
  const weight = (i: Irritant) => Math.max(new Set((byProblem.get(i.id) ?? []).map((c) => c.id.split(":")[0])).size, i.parents);
  const unread = notes.filter((c) => c.links === null);
  const list = [...all].sort((a, b) => weight(b) - weight(a)).filter((i) => (view === "tous" ? true : view === "regles" ? isSettled(i, state) : !isSettled(i, state) || i.id === open));

  const guard = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await work();
      onChange?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(null);
    }
  };
  const run = (key: string, body: Record<string, unknown>) => guard(key, async () => setState(await post(body)));
  const link = (c: ParentComment, to: string[]) =>
    guard(c.id, async () => {
      await send({ action: "link", id: c.id, to });
      setNotes((xs) => xs.map((x) => (x.id === c.id ? { ...x, links: to } : x)));
    });

  const tabs: [View, string, number][] = [
    ["a-regler", "À régler", progress.problems - progress.settled],
    ["regles", "Réglés", progress.settled],
    ["a-lire", "Commentaires à lire", progress.toRead],
    ["tous", "Tous", progress.problems]
  ];

  return (
    <div className="pi">
      <style>{CSS}</style>
      <div className="pi-top">
        <p className="pi-num">
          <strong>{progress.settled}</strong> sur {progress.problems} problèmes réglés
        </p>
        <div className="pi-meter" role="img" aria-label={`${progress.settled} problèmes réglés sur ${progress.problems}`}>
          <span style={{ width: `${(progress.settled / Math.max(1, progress.problems)) * 100}%` }} />
        </div>
        <small>
          {notes.length ? `${notes.length} réponses écrites de parents, ${progress.toRead ? `${progress.toRead} à lire` : "toutes lues"}. ` : ""}
          {plural(s.oui, "solution")} à faire, {s.deja} déjà en place.
        </small>
      </div>

      {s.oui ? (
        <details className="pi-keep">
          <summary>Ce qu&apos;on s&apos;engage à faire ({s.oui})</summary>
          {retained
            .filter((c) => c.items.length)
            .map((c) => (
              <div key={c.when}>
                <strong>{WHEN_LABEL[c.when]}</strong>
                <ul>
                  {c.items.map(({ irritant, solution }) => (
                    <li key={solution.id}>
                      {solution.text} <small>({irritant.title.toLowerCase()})</small>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          <small>Chacune est déjà dans tes tâches, avec sa date.</small>
        </details>
      ) : null}

      <div className="pi-tabs" role="group" aria-label="Quels problèmes montrer">
        {tabs.map(([k, label, n]) => (
          <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>
            {label} <b>{n}</b>
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" style={{ margin: 0, color: "var(--adm-bad)" }}>
          {error}
        </p>
      ) : null}

      {view === "a-lire" ? (
        unread.length ? (
          <ul className="pi-list">
            {unread.map((c) => (
              <CommentLine key={c.id} c={c} all={all} busy={busy === c.id} onLink={(to) => link(c, to)} />
            ))}
          </ul>
        ) : (
          <p className="mda-muted" style={{ margin: 0 }}>Tous les commentaires sont lus. Un nouveau sondage ajoutera les siens ici.</p>
        )
      ) : (
        <ul className="pi-list">
          {(more ? list : list.slice(0, 8)).map((irritant) => {
            const said = byProblem.get(irritant.id) ?? [];
            const isOpen = open === irritant.id;
            const solutions = sortSolutions(solutionsOf(irritant, state), sort);
            const kept = solutions.filter((x) => ["oui", "deja"].includes(state.picks[x.id]?.choice ?? ""));
            const done = isSettled(irritant, state);
            return (
              <li key={irritant.id} id={irritant.id} className="pi-item">
                <button type="button" className="pi-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : irritant.id)}>
                  <span className="pi-dot" data-ok={done || undefined}>{done ? <Check size={14} aria-hidden /> : null}</span>
                  <span className="pi-t">
                    <strong>{irritant.title}</strong>
                    <small>{done ? (kept.length ? `Réglé : ${plural(kept.length, "solution")}` : "Tu as dit non à tout") : `${plural(solutions.length, "solution")} à choisir`}</small>
                  </span>
                  <span className="pi-n">{weight(irritant) ? plural(weight(irritant), "parent") : ""}</span>
                  <ChevronDown size={18} aria-hidden style={{ transform: isOpen ? "rotate(180deg)" : undefined, flexShrink: 0 }} />
                </button>
                {isOpen ? (
                  <div className="pi-body">
                    {said.length ? (
                      <details className="pi-said" open={said.length <= 4}>
                        <summary>Leurs mots ({said.length})</summary>
                        <ul>
                          {said.map((c) => (
                            <li key={c.id}>
                              « {c.text} »
                              <small>
                                {c.who} · {day(c.at)}
                              </small>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : irritant.words.length ? (
                      <p style={{ margin: 0, color: "var(--adm-text-2)", fontSize: "0.875rem" }}>{irritant.words.map((w) => `« ${w} »`).join(" · ")}</p>
                    ) : null}
                    <label className="pi-sort">
                      {solutions.length} solutions
                      <select className="admin-input" value={sort} onChange={(e) => setSort(e.target.value as SolutionSort)} aria-label="Ordre des solutions">
                        {SOLUTION_SORTS.map((x) => (
                          <option key={x.key} value={x.key}>
                            {x.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
                      {solutions.map((sol) => (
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
                  </div>
                ) : null}
              </li>
            );
          })}
          {!more && list.length > 8 ? (
            <li>
              <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} onClick={() => setMore(true)}>
                Voir les {list.length - 8} autres
              </button>
            </li>
          ) : null}
        </ul>
      )}

      <form
        className="pi-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) void run("problem", { action: "problem", title }).then(() => setTitle(""));
        }}
      >
        <input className="admin-input" aria-label="Nouveau problème" placeholder="Un problème qui manque" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />
        <button type="submit" className="admin-btn-ghost" disabled={busy === "problem" || !title.trim()}>
          <Plus size={16} aria-hidden /> Ajouter
        </button>
      </form>
    </div>
  );
}

function CommentLine({ c, all, busy, onLink }: { c: ParentComment; all: Irritant[]; busy: boolean; onLink: (to: string[]) => void }) {
  return (
    <li className="pi-item" style={{ padding: 14, display: "grid", gap: 10, opacity: busy ? 0.6 : 1 }}>
      <p style={{ margin: 0 }}>
        « {c.text} »
        <small style={{ display: "block" }}>
          {c.who} · {c.source} · {day(c.at)}
        </small>
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <select className="admin-input" aria-label="Relier à un problème" value="" disabled={busy} onChange={(e) => onLink([e.target.value])} style={{ minHeight: 44, flex: "1 1 220px", maxWidth: 420 }}>
          <option value="">Relier à un problème…</option>
          {all.map((i) => (
            <option key={i.id} value={i.id}>
              {i.title}
            </option>
          ))}
        </select>
        <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => onLink([])} style={{ minHeight: 44 }}>
          Rien à régler
        </button>
      </div>
    </li>
  );
}

const CSS = `
.admin-shell .pi { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .pi small { color: var(--adm-text-3); font-size: 0.8rem; }
.admin-shell .pi-top { display: grid; gap: 8px; }
.admin-shell .pi-num { margin: 0; color: var(--adm-text-2); }
.admin-shell .pi-num strong { font-size: 1.75rem; font-weight: 600; color: var(--adm-text); font-variant-numeric: tabular-nums; }
.admin-shell .pi-meter { height: 8px; border-radius: 999px; background: var(--adm-surface-3); overflow: hidden; }
.admin-shell .pi-meter span { display: block; height: 100%; background: var(--adm-good); }
.admin-shell .pi-keep summary, .admin-shell .pi-said summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; font-weight: 600; font-size: 0.9rem; color: var(--adm-text); }
.admin-shell .pi-keep ul { margin: 4px 0 12px; padding-left: 18px; display: grid; gap: 6px; font-size: 0.9rem; line-height: 1.5; }
.admin-shell .pi-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
.admin-shell .pi-tabs button { min-height: 44px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--adm-border); background: var(--adm-surface); color: var(--adm-text-2); font: inherit; font-size: 0.85rem; cursor: pointer; }
.admin-shell .pi-tabs button b { font-variant-numeric: tabular-nums; color: var(--adm-text-3); font-weight: 500; }
.admin-shell .pi-tabs button[aria-pressed="true"] { border-color: var(--adm-accent); color: var(--adm-accent); font-weight: 600; }
.admin-shell .pi-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .pi-item { border: 1px solid var(--adm-line); border-radius: 10px; background: var(--adm-surface); scroll-margin-top: 80px; }
.admin-shell .pi-head { width: 100%; min-height: 60px; display: flex; gap: 12px; align-items: center; padding: 10px 14px; border: 0; background: transparent; color: var(--adm-text); font: inherit; text-align: left; cursor: pointer; }
.admin-shell .pi-dot { width: 22px; height: 22px; border-radius: 999px; border: 1px solid var(--adm-border); display: grid; place-items: center; flex-shrink: 0; }
.admin-shell .pi-dot[data-ok] { background: var(--adm-good); border-color: transparent; color: var(--adm-surface); }
.admin-shell .pi-t { flex: 1; min-width: 0; display: grid; gap: 2px; }
.admin-shell .pi-n { font-size: 0.85rem; color: var(--adm-text-2); white-space: nowrap; font-variant-numeric: tabular-nums; }
.admin-shell .pi-body { display: grid; gap: 12px; padding: 0 14px 14px; }
.admin-shell .pi-said ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; max-height: 340px; overflow-y: auto; font-size: 0.9rem; line-height: 1.5; color: var(--adm-text-2); }
.admin-shell .pi-said li small { display: block; }
.admin-shell .pi-sort { display: flex; justify-content: space-between; align-items: center; gap: 12px; font-weight: 600; font-size: 0.9rem; }
.admin-shell .pi-sort select { width: auto; min-height: 44px; font-weight: 400; }
.admin-shell .pi-add { display: flex; gap: 8px; flex-wrap: wrap; }
.admin-shell .pi-add .admin-input { flex: 1 1 220px; min-height: 44px; font-size: 1rem; }
.admin-shell .pi-add button { min-height: 44px; display: inline-flex; align-items: center; gap: 6px; }
`;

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
        {(["oui", "deja", "plus-tard", "non"] as Choice[]).map((c) => {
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
                minHeight: 44,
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
        <strong style={{ color: COST_COLOR[c.cost] }}>{COST_LABEL[c.cost]}</strong>, {COST_BAND[c.cost]} (estimation), {COST_KIND_LABEL[c.kind]}
      </span>
      <span>· Valeur pour les parents : {"●".repeat(c.value)}{"○".repeat(3 - c.value)}</span>
      {c.note ? <span style={{ color: "var(--adm-text-3)" }}>· {c.note}</span> : null}
    </p>
  );
}
