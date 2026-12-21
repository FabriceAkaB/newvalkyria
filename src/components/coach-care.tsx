"use client";

import { HeartHandshake } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { CARE_QUESTIONS, needsNews, type CareField } from "@/lib/player-care";
import type { CareGirl, CareRow } from "@/lib/player-care-repo";

/** Portail : « Mes joueuses à suivre ». Prendre une fille en charge, noter ce qu'elle a dit, puis où elle en est. */

async function post(body: unknown) {
  const res = await fetch("/api/coach/prise-en-charge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!res?.ok) throw new Error((await res?.json().catch(() => null))?.error ?? "Pas enregistré. Vérifie le réseau et réessaie.");
}

const day = (iso: string) => new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "America/Toronto" });
const field: React.CSSProperties = { width: "100%", minHeight: 72, fontSize: "1rem", boxSizing: "border-box", lineHeight: 1.45 };

function useRun() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (body: unknown, ok: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await post(body);
      setMsg({ ok: true, text: ok });
      router.refresh();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const status = msg ? <p role="status" style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</p> : null;
  return { busy, run, status };
}

function CareCard({ e, girl, today }: { e: CareRow; girl: CareGirl | undefined; today: string }) {
  const { busy, run, status } = useRun();
  const [v, setV] = useState<Record<CareField, string>>({ goals: e.goals, wantsToWork: e.wantsToWork, wouldLike: e.wouldLike, myPlan: e.myPlan });
  const [note, setNote] = useState("");
  const empty = !e.goals && !e.wantsToWork && !e.wouldLike && !e.myPlan && !e.updates.length;
  return (
    <details className="coach-card" open={empty}>
      <summary style={{ cursor: "pointer", minHeight: 32 }}>
        <strong style={{ color: "var(--adm-text)" }}>{girl?.name ?? "Joueuse"}</strong> <span className="coach-muted">· {girl?.group}</span>{" "}
        <span className="coach-pill" data-tone={empty || needsNews(e, today) ? "warn" : "good"}>{empty ? "à lui parler" : needsNews(e, today) ? "à revoir : 4 semaines sans note" : "suivie"}</span>
      </summary>
      <form
        style={{ display: "grid", gap: 14, marginTop: 14 }}
        onSubmit={(ev) => {
          ev.preventDefault();
          void run({ action: "save", id: e.id, ...v }, "Enregistré.");
        }}
      >
        {CARE_QUESTIONS.map((q) => (
          <label key={q.key}>
            <span style={{ fontWeight: 600, color: "var(--adm-text)" }}>{q.label}</span>
            <span className="coach-muted" style={{ display: "block", margin: "2px 0 6px" }}>{q.ask}</span>
            <textarea className="admin-input" style={field} maxLength={600} value={v[q.key]} onChange={(x) => setV({ ...v, [q.key]: x.target.value })} />
          </label>
        ))}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="submit" className="admin-btn-primary" style={{ minHeight: 44 }} disabled={busy}>Enregistrer</button>
          {girl ? <Link href={`/entraineur/joueuses/${e.registrationId}`} className="admin-btn-ghost" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Son dossier</Link> : null}
          {empty ? <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} disabled={busy} onClick={() => run({ action: "release", id: e.id }, "Retirée de ta liste.")}>Retirer</button> : null}
        </div>
      </form>
      {empty ? null : (
        <div style={{ borderTop: "1px solid var(--adm-line)", marginTop: 16, paddingTop: 14, display: "grid", gap: 8 }}>
          <label>
            <span style={{ fontWeight: 600, color: "var(--adm-text)" }}>Où elle en est</span>
            <textarea className="admin-input" style={{ ...field, marginTop: 6 }} maxLength={600} value={note} onChange={(x) => setNote(x.target.value)} />
          </label>
          <button type="button" className="admin-btn-ghost" style={{ minHeight: 44, justifySelf: "start" }} disabled={busy || !note.trim()} onClick={async () => (await run({ action: "update", id: e.id, text: note }, "Note ajoutée.")) && setNote("")}>
            Ajouter la note
          </button>
          {[...e.updates].reverse().map((u) => (
            <p key={u.at} className="coach-sub" style={{ margin: 0 }}>
              <strong>{day(u.at)}</strong> : {u.text}
            </p>
          ))}
        </div>
      )}
      {status}
    </details>
  );
}

export function CoachCareBoard({ entries, girls, coachId, today }: { entries: CareRow[]; girls: CareGirl[]; coachId: string; today: string }) {
  const { busy, run, status } = useRun();
  const [query, setQuery] = useState("");
  const byGirl = new Map(girls.map((g) => [g.registrationId, g]));
  const taken = new Set(entries.map((e) => e.registrationId));
  const mine = entries.filter((e) => e.coachId === coachId).sort((a, b) => (byGirl.get(a.registrationId)?.name ?? "").localeCompare(byGirl.get(b.registrationId)?.name ?? "", "fr"));
  const free = girls.filter((g) => !taken.has(g.registrationId));
  const shown = free.filter((g) => `${g.name} ${g.group}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="coach-grid2" style={{ marginTop: 16, gap: 24, alignItems: "start" }}>
      <section style={{ display: "grid", gap: 12 }}>
        <h2 className="coach-h2" style={{ margin: 0 }}>Mes joueuses ({mine.length})</h2>
        {mine.length ? mine.map((e) => <CareCard key={e.id} e={e} girl={byGirl.get(e.registrationId)} today={today} />) : <div className="coach-card"><p className="coach-sub" style={{ margin: 0 }}>Choisis 1 ou 2 filles à ta prochaine pratique et prends 3 minutes avec chacune.</p></div>}
      </section>
      <section className="coach-card">
        <p className="coach-card__label">Personne ne la suit encore ({free.length})</p>
        <input className="admin-input" type="search" aria-label="Chercher une joueuse" placeholder="Nom ou année" style={{ width: "100%", minHeight: 44, fontSize: "1rem", boxSizing: "border-box" }} value={query} onChange={(e) => setQuery(e.target.value)} />
        {status}
        <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0, maxHeight: 480, overflow: "auto" }}>
          {shown.map((g) => (
            <li key={g.registrationId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "6px 0", borderTop: "1px solid var(--adm-line)" }}>
              <span style={{ minWidth: 0 }}>{g.name} <span className="coach-muted">· {g.group}</span></span>
              <button type="button" className="admin-btn-ghost" style={{ minHeight: 44, whiteSpace: "nowrap" }} disabled={busy} aria-label={`Je m'occupe de ${g.name}`} onClick={() => run({ action: "take", registrationId: g.registrationId }, `${g.name} est dans ta liste.`)}>
                Je m&apos;en occupe
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Dans la pratique du jour : les filles que je suis et, en début de saison, à qui aller parler. */
export function CarePracticeCard({ mine, free, open }: { mine: { registrationId: string; name: string; entry: CareRow }[]; free: { registrationId: string; name: string }[]; open: boolean }) {
  const { busy, run, status } = useRun();
  if (!mine.length && !open) return null;
  return (
    <div className="coach-card" style={{ marginTop: 16, display: "grid", gap: 10 }}>
      <p className="coach-card__label" style={{ margin: 0, display: "flex", alignItems: "center", gap: 6 }}>
        <HeartHandshake size={15} aria-hidden /> {mine.length ? "Tes joueuses à suivre, présentes à cette séance" : "Prends 1 ou 2 filles à part aujourd'hui"}
      </p>
      {mine.map((m) => (
        <p key={m.registrationId} className="coach-sub" style={{ margin: 0 }}>
          <strong style={{ color: "var(--adm-text)" }}>{m.name}</strong> : {m.entry.myPlan || m.entry.wantsToWork || m.entry.goals || "va lui parler, puis note ce qu'elle t'a dit"}
        </p>
      ))}
      {open && free.length ? (
        <>
          <p className="coach-sub" style={{ margin: 0 }}>Début de saison : demande-lui ses objectifs, ce qu&apos;elle veut travailler et ce qu&apos;elle aimerait faire. Touche son nom pour la prendre en charge.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {free.map((g) => (
              <button key={g.registrationId} type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} disabled={busy} onClick={() => run({ action: "take", registrationId: g.registrationId }, `${g.name} est dans ta liste.`)}>
                {g.name}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {status}
      <Link href="/entraineur/prise-en-charge" style={{ color: "var(--adm-accent)", fontWeight: 600, textDecoration: "none", minHeight: 32, display: "inline-flex", alignItems: "center" }}>
        Écrire mes notes →
      </Link>
    </div>
  );
}

/** Ce que la fille a dit à son coach de référence, dans son dossier et dans l'admin. */
export function CareSummary({ entry }: { entry: CareRow }) {
  return (
    <div style={{ display: "grid", gap: 6 }}>
      {CARE_QUESTIONS.filter((q) => entry[q.key]).map((q) => (
        <p key={q.key} style={{ margin: 0, color: "var(--adm-text-2)" }}>
          <strong style={{ color: "var(--adm-text)" }}>{q.label}</strong> : {entry[q.key]}
        </p>
      ))}
      {[...entry.updates].reverse().slice(0, 3).map((u) => (
        <p key={u.at} style={{ margin: 0, color: "var(--adm-text-2)" }}>
          <strong style={{ color: "var(--adm-text)" }}>{day(u.at)}</strong> : {u.text}
        </p>
      ))}
    </div>
  );
}
