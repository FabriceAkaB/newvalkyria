"use client";

import { useState } from "react";
import { Check, Lightbulb, ListChecks, Loader2, MessageCircle, RefreshCw, Trash2, TrendingUp } from "lucide-react";

import { durationLabel, STATUS_LABEL } from "@/lib/group-talk";
import type { GroupTalk } from "@/lib/group-talk-repo";

/** Le rapport d'une causerie de groupe : idées des filles (prénom + initiale), ce qu'elles aimeraient améliorer et
 *  pourquoi, décisions et suites. Dans l'admin, JP retient une suite (elle devient une tâche), corrige le texte et
 *  refait le rapport ; dans le portail, les éducateurs le lisent. */

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const dateLabel = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};
const SOURCE: Record<string, string> = { audio: "transcription de l'audio", direct: "texte en direct de l'iPad", manuel: "texte corrigé à la main" };

const heading = (Icon: typeof Lightbulb, label: string) => (
  <p style={{ margin: 0, display: "flex", alignItems: "center", gap: 6, fontWeight: 600, color: "var(--adm-text)" }}>
    <Icon size={16} aria-hidden style={{ color: "var(--adm-accent)" }} />
    {label}
  </p>
);

export function GroupTalkReport({ talk: initial, admin = false, showGroup = false, activityHref }: { talk: GroupTalk; admin?: boolean; showGroup?: boolean; activityHref?: string }) {
  const [talk, setTalk] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(initial.transcript ?? "");
  const r = talk.report;

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch("/api/admin/coaching/causeries", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, id: talk.id, ...extra }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Erreur ${res.status}`);
      if (json.talk) {
        setTalk(json.talk);
        setText(json.talk.transcript ?? "");
      }
      if (action === "texte") setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(null);
    }
  };

  const tone = talk.status === "pret" ? "var(--adm-good)" : talk.status === "erreur" ? "var(--adm-bad)" : "var(--adm-warn)";
  return (
    <article className="admin-stat-card" style={{ display: "grid", gap: 12 }}>
      <header style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "baseline" }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontWeight: 600, color: "var(--adm-text)", textTransform: "capitalize" }}>
            {showGroup ? `${talk.groupLabel} · ` : ""}
            {dateLabel(talk.activityDate)}
          </p>
          <p style={{ margin: "2px 0 0", fontSize: "0.85rem", color: "var(--adm-text-3)" }}>
            Causerie de {durationLabel(talk.durationSeconds)}
            {talk.transcriptSource ? ` · ${SOURCE[talk.transcriptSource]}` : ""}
            {talk.reportBy === "simple" ? " · rapport simple" : ""}
            {activityHref ? (
              <>
                {" · "}
                <a href={activityHref} style={{ color: "var(--adm-accent)" }}>la pratique</a>
              </>
            ) : null}
          </p>
        </div>
        <span style={{ fontSize: "0.85rem", fontWeight: 600, color: tone }}>{STATUS_LABEL[talk.status]}</span>
      </header>

      {talk.status === "sans_texte" ? (
        <p style={{ margin: 0, color: "var(--adm-text-2)" }}>
          L&apos;audio est gardé (compartiment privé) mais le texte en direct n&apos;a rien donné, souvent faute de réseau au terrain. Le rapport se fera dès que la clé de transcription sera ajoutée{admin ? " (tâche dans Ma journée), ou écris le texte toi-même avec « Corriger le texte »." : "."}
        </p>
      ) : null}
      {talk.status === "erreur" && admin ? <p style={{ margin: 0, color: "var(--adm-bad)" }}>{talk.reportError}</p> : null}

      {r ? (
        <>
          {r.summary ? <p style={{ margin: 0, color: "var(--adm-text)" }}>{r.summary}</p> : null}
          {r.ideas.length ? (
            <section style={{ display: "grid", gap: 6 }}>
              {heading(Lightbulb, "Les idées des filles")}
              <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4, color: "var(--adm-text-2)" }}>
                {r.ideas.map((i, k) => (
                  <li key={k}>
                    <strong style={{ color: "var(--adm-text)" }}>{i.who}</strong> : {i.idea}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {r.improvements.length ? (
            <section style={{ display: "grid", gap: 6 }}>
              {heading(TrendingUp, "Ce qu'elles aimeraient améliorer, et pourquoi")}
              <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4, color: "var(--adm-text-2)" }}>
                {r.improvements.map((i, k) => (
                  <li key={k}>
                    <strong style={{ color: "var(--adm-text)" }}>{i.what}</strong>
                    {i.why ? ` : parce que ${i.why.replace(/^parce que\s*/i, "")}` : ""}
                    {i.who.length ? <span style={{ color: "var(--adm-text-3)" }}> ({i.who.join(", ")})</span> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section style={{ display: "grid", gap: 6 }}>
            {heading(ListChecks, "Décisions et suites à donner")}
            {r.decisions.length ? (
              <div style={{ display: "grid", gap: 6 }}>
                {r.decisions.map((d, k) => {
                  const kept = talk.retained.includes(k);
                  return (
                    <div key={k} style={{ display: "flex", gap: 10, alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", padding: "8px 10px", borderRadius: 10, background: "var(--adm-surface-2)" }}>
                      <div style={{ minWidth: 0, flex: "1 1 240px" }}>
                        <p style={{ margin: 0, color: "var(--adm-text)" }}>{d.decision}</p>
                        {d.followUp ? <p style={{ margin: "2px 0 0", fontSize: "0.9rem", color: "var(--adm-text-2)" }}>Suite : {d.followUp}</p> : null}
                      </div>
                      {admin ? (
                        <button type="button" className={kept ? "admin-btn-ghost" : "admin-btn-primary"} disabled={busy !== null} onClick={() => act("retenir", { index: k, retained: !kept })} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          {kept ? <Check size={16} aria-hidden /> : null}
                          {kept ? "Dans mes tâches" : "Retenir (tâche)"}
                        </button>
                      ) : kept ? (
                        <span style={{ fontSize: "0.85rem", color: "var(--adm-good)", fontWeight: 600 }}>Retenue par JP</span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p style={{ margin: 0, color: "var(--adm-text-3)" }}>Aucune décision notée{admin ? " : relis le texte et ajoute la suite toi-même au besoin." : "."}</p>
            )}
          </section>
        </>
      ) : null}

      {talk.transcript ? (
        <details>
          <summary style={{ cursor: "pointer", color: "var(--adm-text-2)", display: "inline-flex", alignItems: "center", gap: 6 }}>
            <MessageCircle size={16} aria-hidden /> Le texte de la causerie
          </summary>
          <p style={{ margin: "8px 0 0", whiteSpace: "pre-line", color: "var(--adm-text-2)", fontSize: "0.92rem" }}>{talk.transcript}</p>
        </details>
      ) : null}

      {admin ? (
        <div style={{ display: "grid", gap: 8 }}>
          {editing ? (
            <>
              <label style={{ display: "grid", gap: 4, color: "var(--adm-text-2)", fontSize: "0.9rem" }}>
                Une ligne par personne : « Prénom I. : ce qu&apos;elle a dit »
                <textarea className="admin-input" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
              </label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="admin-btn-primary" disabled={busy !== null || !text.trim()} onClick={() => act("texte", { text })}>
                  {busy === "texte" ? "Rapport en cours…" : "Enregistrer et refaire le rapport"}
                </button>
                <button type="button" className="admin-btn-ghost" onClick={() => setEditing(false)}>Annuler</button>
              </div>
            </>
          ) : (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {talk.status !== "envoi" ? (
                <button type="button" className="admin-btn-ghost" disabled={busy !== null} onClick={() => act("rapport")} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  {busy === "rapport" ? <Loader2 size={16} aria-hidden /> : <RefreshCw size={16} aria-hidden />}
                  Refaire le rapport
                </button>
              ) : null}
              <button type="button" className="admin-btn-ghost" onClick={() => setEditing(true)}>Corriger le texte</button>
              {talk.audioKept ? (
                <button type="button" className="admin-btn-ghost" disabled={busy !== null} onClick={() => confirm("Effacer l'audio de cette causerie ? Le texte reste.") && act("audio")} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Trash2 size={16} aria-hidden /> Effacer l&apos;audio
                </button>
              ) : null}
            </div>
          )}
          {error ? <p role="alert" style={{ margin: 0, color: "var(--adm-bad)" }}>{error}</p> : null}
        </div>
      ) : null}
    </article>
  );
}

/** Les causeries d'une pratique (fiche admin et portail). */
export function GroupTalkList({ talks, admin = false }: { talks: GroupTalk[]; admin?: boolean }) {
  if (!talks.length) return null;
  return (
    <section className="admin-section">
      <p className="admin-section-title">Causerie de groupe</p>
      <div style={{ display: "grid", gap: "0.75rem" }}>
        {talks.map((t) => (
          <GroupTalkReport key={t.id} talk={t} admin={admin} />
        ))}
      </div>
    </section>
  );
}
