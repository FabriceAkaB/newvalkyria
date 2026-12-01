"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { PracticeDeckViewer } from "@/components/practice-deck-viewer";
import { Avatar } from "@/components/admin-avatar";
import type { ConsultantReview } from "@/lib/consultant-core";
import { QUICK_CRITERIA, QUICK_SCALE } from "@/lib/coach-report";

async function send(activityId: string, body: Record<string, unknown>): Promise<string | null> {
  const res = await fetch(`/api/coach/consultant/${activityId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const data = await res?.json().catch(() => null);
  return res?.ok ? null : data?.error ?? "Pas enregistré. Vérifie ta connexion et réessaie.";
}

type Texts = { strengths: string; toImprove: string; comment: string };
const textsOf = (r: ConsultantReview | null): Texts => ({ strengths: r?.strengths ?? "", toImprove: r?.toImprove ?? "", comment: r?.comment ?? "" });

/** L'analyse du consultant sur toute l'activité (un match ou une pratique). */
export function ConsultantActivityReview({ activityId, initial, isMatch }: { activityId: string; initial: ConsultantReview | null; isMatch: boolean }) {
  const router = useRouter();
  const [f, setF] = useState<Texts>(textsOf(initial));
  const [state, setState] = useState<{ busy: boolean; saved: boolean; error: string | null }>({ busy: false, saved: Boolean(initial), error: null });
  const field = (key: keyof Texts, label: string, placeholder: string) => (
    <label style={{ display: "grid", gap: 4 }}>
      <span style={{ fontWeight: 600, color: "var(--adm-text)" }}>{label}</span>
      <textarea className="admin-input" rows={4} value={f[key]} placeholder={placeholder} onChange={(e) => (setF({ ...f, [key]: e.target.value }), setState({ busy: false, saved: false, error: null }))} />
    </label>
  );
  return (
    <section className="mda-card" style={{ display: "grid", gap: 12 }}>
      <div>
        <h2 className="mda-h2" style={{ margin: 0 }}>Mon analyse {isMatch ? "du match" : "de la pratique"}</h2>
        <p className="mda-sub" style={{ margin: 0 }}>Lue par JP. Elle ne change rien aux rapports ni aux notes des éducateurs.</p>
      </div>
      {field("strengths", "Ce qui va bien", isMatch ? "Ex. : sortie de balle courte, beaucoup de soutien autour de la porteuse" : "Ex. : le thème ressort, beaucoup de ballons touchés")}
      {field("toImprove", "À améliorer", isMatch ? "Ex. : le bloc se coupe en deux à la perte du ballon" : "Ex. : trop d'attente entre les répétitions")}
      {field("comment", "Ce que je propose", "Ex. : deux semaines sur les transitions, rondo 4 contre 2 avec sortie")}
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <button
          type="button"
          className="admin-btn-primary"
          disabled={state.busy || !Object.values(f).some((v) => v.trim())}
          onClick={async () => {
            setState({ busy: true, saved: false, error: null });
            const error = await send(activityId, f);
            setState({ busy: false, saved: !error, error });
            if (!error) router.refresh();
          }}
        >
          {state.busy ? "Enregistrement…" : "Enregistrer mon analyse"}
        </button>
        {state.saved ? <span style={{ color: "var(--adm-good)" }}>Enregistrée</span> : null}
        {state.error ? <span role="alert" style={{ color: "var(--adm-bad)" }}>{state.error}</span> : null}
      </div>
    </section>
  );
}

export interface ReviewPlayer {
  registrationId: string;
  name: string;
  photoUrl: string | null;
  review: ConsultantReview | null;
}

/** L'évaluation de chaque fille d'une pratique par le consultant : 3 critères et ses observations, une à la fois. */
export function ConsultantPlayerReviews({ activityId, players }: { activityId: string; players: ReviewPlayer[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="mda-card-flush">
      <div className="mda-card-head">
        <div>
          <h2 className="mda-h2" style={{ margin: 0 }}>Évaluer une joueuse</h2>
          <p className="mda-sub" style={{ margin: 0 }}>Seulement celles que tu veux. Rangé à part des évaluations des éducateurs.</p>
        </div>
      </div>
      <ul className="mda-tasks">
        {players.map((p) => (
          <li key={p.registrationId} className="mda-task" style={{ display: "grid", gap: 10 }}>
            <button type="button" onClick={() => setOpen(open === p.registrationId ? null : p.registrationId)} aria-expanded={open === p.registrationId} style={{ display: "flex", gap: 12, alignItems: "center", background: "none", border: 0, padding: 0, cursor: "pointer", textAlign: "left", color: "var(--adm-text)", font: "inherit", minHeight: 44, width: "100%" }}>
              <Avatar firstName={p.name} lastName={p.name.split(" ")[1] ?? ""} photoUrl={p.photoUrl} size={36} />
              <span style={{ flex: 1, fontWeight: 600 }}>{p.name}</span>
              <span className="mda-muted" style={{ fontSize: "0.82rem", color: p.review ? "var(--adm-good)" : undefined }}>{p.review ? "Évaluée" : open === p.registrationId ? "Fermer" : "Évaluer"}</span>
            </button>
            {open === p.registrationId ? <PlayerForm activityId={activityId} p={p} /> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PlayerForm({ activityId, p }: { activityId: string; p: ReviewPlayer }) {
  const router = useRouter();
  const [criteria, setCriteria] = useState<Record<string, number>>(p.review?.criteria ?? {});
  const [f, setF] = useState<Texts>(textsOf(p.review));
  const [state, setState] = useState<{ busy: boolean; saved: boolean; error: string | null }>({ busy: false, saved: false, error: null });
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {QUICK_CRITERIA.map((c) => (
        <div key={c} style={{ display: "grid", gap: 4 }}>
          <span style={{ fontWeight: 600, color: "var(--adm-text)" }}>{c}</span>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {QUICK_SCALE.map((s) => (
              <button key={s.value} type="button" className={criteria[c] === s.value ? "admin-btn-primary" : "admin-btn-ghost"} style={{ minWidth: 44, minHeight: 44 }} title={s.label} aria-pressed={criteria[c] === s.value} onClick={() => setCriteria({ ...criteria, [c]: s.value })}>
                {s.value}
              </button>
            ))}
          </div>
        </div>
      ))}
      {([["strengths", "Points forts"], ["toImprove", "À travailler"], ["comment", "Observation"]] as [keyof Texts, string][]).map(([k, label]) => (
        <label key={k} style={{ display: "grid", gap: 4 }}>
          <span style={{ fontWeight: 600, color: "var(--adm-text)" }}>{label}</span>
          <textarea className="admin-input" rows={2} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
        </label>
      ))}
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <button
          type="button"
          className="admin-btn-primary"
          disabled={state.busy}
          onClick={async () => {
            setState({ busy: true, saved: false, error: null });
            const error = await send(activityId, { registrationId: p.registrationId, criteria, ...f });
            setState({ busy: false, saved: !error, error });
            if (!error) router.refresh();
          }}
        >
          {state.busy ? "Enregistrement…" : "Enregistrer"}
        </button>
        {state.saved ? <span style={{ color: "var(--adm-good)" }}>Enregistrée</span> : null}
        {state.error ? <span role="alert" style={{ color: "var(--adm-bad)" }}>{state.error}</span> : null}
      </div>
    </div>
  );
}

/** Les diapos de la pratique, déjà ouvertes (passées et à venir). */
export function ConsultantDecks({ decks }: { decks: { id: string; fileName: string }[] }) {
  return <PracticeDeckViewer decks={decks} downloadUrl={(id) => `/api/coach/documents/${id}/download`} />;
}
