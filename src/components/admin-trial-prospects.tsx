"use client";

import { CalendarClock, ChevronDown, Link2, Mail, Phone, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { safeFetch } from "@/lib/admin-post";
import { ACQUISITION_SOURCES } from "@/lib/acquisition-core";
import { isOpenProspect, PROSPECT_STATUSES, PROSPECT_STATUS_DEFS, type ProspectStatus, type TrialProspect } from "@/lib/trial-prospects";

/** Filles à suivre (hors plateforme), dans l'entonnoir des essais : fiches faites à la main, ajout et note rapides au
 *  téléphone. Chaque action passe par /api/admin/acquisition (actions « prospect-* »). */

export interface ProspectItem {
  fiche: TrialProspect;
  name: string;
  alert: { tone: "bad" | "warn"; text: string } | null;
  linked: { ref: string; playerName: string; stage: string; visible: boolean } | null;
}

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const DAY_FR = (iso: string) => {
  const [, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d === 1 ? "1er" : d} ${MONTHS[m - 1]}`;
};
const stamp = (iso: string) => new Date(iso).toLocaleString("fr-CA", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" });
const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
const TONE: Record<ProspectStatus, string | undefined> = {
  "a-contacter": "warn",
  "en-discussion": "info",
  "essai-prevu": "accent",
  "essai-fait": "accent",
  inscrite: "good",
  "pas-interessee": undefined,
  "liste-chaude": undefined
};
/** Le bouton principal : l'étape qui suit normalement. */
const NEXT: Partial<Record<ProspectStatus, ProspectStatus>> = { "a-contacter": "en-discussion", "essai-prevu": "essai-fait", "essai-fait": "inscrite" };

async function post(body: unknown) {
  const res = await safeFetch("/api/admin/acquisition", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? "Erreur");
  return json;
}

export function TrialProspects({ items, owners, today }: { items: ProspectItem[]; owners: { name: string; role: string }[]; today: string }) {
  const [adding, setAdding] = useState(false);
  const list = items.filter((i) => !i.linked?.visible);
  const inFunnel = items.filter((i) => i.linked?.visible);
  const open = list.filter((i) => isOpenProspect(i.fiche));

  return (
    <section className="mda-card-flush" id="suivre">
      <div className="mda-card-head" style={{ flexWrap: "wrap", gap: 12 }}>
        <div style={{ minWidth: 0, flex: "1 1 280px" }}>
          <h2 className="mda-h2">
            Filles à suivre (hors plateforme) <span className="mda-muted" style={{ fontWeight: 500 }}>· {open.length}</span>
          </h2>
          <p className="mda-sub" style={{ margin: 0 }}>
            Celles qui pourraient venir à l&apos;essai sans avoir rempli de formulaire : bouche-à-oreille, un parent, Christine. Si elle remplit le formulaire, sa fiche s&apos;y relie toute seule.
          </p>
        </div>
        {!adding ? (
          <button type="button" className="admin-btn-primary" onClick={() => setAdding(true)} style={{ minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6 }}>
            <UserPlus size={16} aria-hidden /> Ajouter une fille
          </button>
        ) : null}
      </div>
      {adding ? (
        <div style={{ padding: "0 20px 16px" }}>
          <ProspectForm owners={owners} onDone={() => setAdding(false)} />
        </div>
      ) : null}
      {list.length ? (
        <ul className="mda-tasks">
          {list.map((i) => (
            <ProspectRow key={i.fiche.id} item={i} owners={owners} today={today} />
          ))}
        </ul>
      ) : !adding ? (
        <p style={{ padding: "12px 20px 16px", margin: 0, color: "var(--adm-text-3)" }}>Aucune fille notée à la main pour l&apos;instant.</p>
      ) : null}
      {inFunnel.length ? (
        <details id="fiches-reliees" style={{ borderTop: "1px solid var(--adm-line)" }}>
          <summary style={{ padding: "12px 20px", cursor: "pointer", minHeight: 44, fontSize: "0.85rem", color: "var(--adm-text-2)" }}>
            <Link2 size={14} aria-hidden style={{ display: "inline-block", verticalAlign: "-2px", margin: "0 6px 0 4px" }} />
            Déjà dans l&apos;entonnoir avec son formulaire :{" "}
            {inFunnel.map((i, n) => (
              <span key={i.fiche.id}>
                <a href={`#essai-${i.linked!.ref.split(":")[1]}`} style={{ color: "var(--adm-accent)" }}>
                  {i.linked!.playerName || i.name}
                </a>{" "}
                ({i.linked!.stage}){n < inFunnel.length - 1 ? ", " : ""}
              </span>
            ))}
            <span className="mda-muted"> · voir {inFunnel.length > 1 ? "leurs fiches" : "sa fiche"}</span>
          </summary>
          <ul className="mda-tasks">
            {inFunnel.map((i) => (
              <ProspectRow key={i.fiche.id} item={i} owners={owners} today={today} />
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

function ProspectRow({ item, owners, today }: { item: ProspectItem; owners: { name: string; role: string }[]; today: string }) {
  const router = useRouter();
  const p = item.fiche;
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [allNotes, setAllNotes] = useState(false);

  async function run(key: string, body: unknown) {
    setBusy(key);
    setError(null);
    try {
      await post(body);
      router.refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
      return false;
    } finally {
      setBusy(null);
    }
  }
  async function addNote(e: FormEvent) {
    e.preventDefault();
    if (!note.trim()) return;
    if (await run("note", { action: "prospect-note", id: p.id, text: note.trim() })) setNote("");
  }
  const setStatus = (status: ProspectStatus) => run(status, { action: "prospect-save", id: p.id, fiche: { status } });

  const next = NEXT[p.status];
  const notes = allNotes ? [...p.notes].reverse() : [...p.notes].reverse().slice(0, 2);
  const lateColor = item.alert?.tone === "bad" ? "var(--adm-bad)" : item.alert?.tone === "warn" ? "var(--adm-warn)" : "var(--adm-text-2)";

  return (
    <li className="mda-task" style={{ display: "block" }} id={`fiche-${p.id}`}>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, flex: "1 1 260px" }}>
          <p className="mda-task-title" style={{ fontWeight: 600, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span>
              {item.name}
              <span className="mda-muted" style={{ fontWeight: 400 }}>
                {p.birthYear ? ` · ${p.birthYear}` : ""}
                {p.origin && (p.firstName || p.lastName) ? ` · ${p.origin}` : ""}
              </span>
            </span>
            <span className="mda-pill" data-tone={TONE[p.status]}>
              {PROSPECT_STATUS_DEFS[p.status].label}
            </span>
          </p>
          <div className="mda-task-meta">
            <span>Suivi : {p.owner}</span>
            {p.via ? <span>Par {p.via}</span> : null}
            {p.parentName ? <span>{p.parentName}</span> : null}
            {p.parentPhone ? (
              <a href={telHref(p.parentPhone)} style={{ color: "var(--adm-accent)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                <Phone size={13} aria-hidden /> {p.parentPhone}
              </a>
            ) : null}
            {p.parentEmail ? (
              <a href={`mailto:${p.parentEmail}`} style={{ color: "var(--adm-text-2)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                <Mail size={13} aria-hidden /> {p.parentEmail}
              </a>
            ) : null}
          </div>
          {p.nextStep || item.alert ? (
            <p style={{ margin: "6px 0 0", fontSize: "0.85rem", color: lateColor, display: "flex", gap: 6, alignItems: "flex-start" }}>
              <CalendarClock size={14} aria-hidden style={{ marginTop: 3, flexShrink: 0 }} />
              <span>
                {p.nextStep ? <span style={{ color: "var(--adm-text)" }}>{p.nextStep}</span> : null}
                {p.nextStepOn ? ` · ${p.nextStepOn === today ? "aujourd'hui" : `le ${DAY_FR(p.nextStepOn)}`}` : ""}
                {item.alert && item.alert.text !== "Aujourd'hui" ? `${p.nextStep ? " · " : ""}${item.alert.text}` : ""}
              </span>
            </p>
          ) : null}
          {p.trialOn ? (
            <p style={{ margin: "4px 0 0", fontSize: "0.85rem", color: "var(--adm-text-2)" }}>
              Essai {p.trialKind === "match" ? "au match" : p.trialKind === "pratique" ? "à la pratique" : ""} le {DAY_FR(p.trialOn)}
              {p.trialDetail ? ` : ${p.trialDetail}` : ""}
            </p>
          ) : null}
          {item.linked && !item.linked.visible ? (
            <p style={{ margin: "4px 0 0", fontSize: "0.8rem", color: "var(--adm-text-3)" }}>Reliée à son formulaire d&apos;essai ({item.linked.stage})</p>
          ) : null}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end", flex: "0 0 auto" }}>
          {p.status === "en-discussion" ? (
            <button type="button" className="admin-btn-primary" onClick={() => setEditing(true)} style={{ minHeight: 44 }}>
              Fixer l&apos;essai
            </button>
          ) : next ? (
            <button type="button" className="admin-btn-primary" disabled={busy !== null} onClick={() => setStatus(next)} style={{ minHeight: 44 }}>
              {busy === next ? "…" : PROSPECT_STATUS_DEFS[next].label}
            </button>
          ) : null}
          <button type="button" className="admin-btn-ghost" onClick={() => setEditing((v) => !v)} aria-expanded={editing} style={{ minHeight: 44 }}>
            {editing ? "Fermer" : "Modifier"}
          </button>
        </div>
      </div>

      {notes.length ? (
        <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0, display: "grid", gap: 4 }}>
          {notes.map((n, i) => (
            <li key={`${n.at}-${i}`} style={{ fontSize: "0.85rem", color: "var(--adm-text-2)", borderLeft: "2px solid var(--adm-line)", paddingLeft: 8 }}>
              <span style={{ color: "var(--adm-text-3)", fontSize: "0.75rem" }}>
                {stamp(n.at)} · {n.by}
              </span>
              <br />
              {n.text}
            </li>
          ))}
        </ul>
      ) : null}
      {p.notes.length > 2 ? (
        <button type="button" className="mda-task-more" onClick={() => setAllNotes((v) => !v)} style={{ display: "inline-flex", alignItems: "center", gap: 4, minHeight: 32 }}>
          {allNotes ? "Moins de notes" : `Voir les ${p.notes.length} notes`} <ChevronDown size={13} aria-hidden style={{ transform: allNotes ? "rotate(180deg)" : undefined }} />
        </button>
      ) : null}

      <form onSubmit={addNote} style={{ display: "flex", gap: 6, marginTop: 8 }}>
        <input className="admin-input" value={note} maxLength={600} onChange={(e) => setNote(e.target.value)} placeholder="Ce qu'on a entendu (note rapide)" aria-label={`Note pour ${item.name}`} style={{ minHeight: 44, flex: 1, minWidth: 0 }} />
        <button type="submit" className="admin-btn-ghost" disabled={busy !== null || !note.trim()} style={{ minHeight: 44 }}>
          {busy === "note" ? "…" : "Noter"}
        </button>
      </form>

      {editing ? (
        <div style={{ marginTop: 10 }}>
          <ProspectForm owners={owners} fiche={p} linkedRef={item.linked?.ref ?? null} onDone={() => setEditing(false)} />
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
            {PROSPECT_STATUSES.filter((s) => s !== p.status).map((s) => (
              <button key={s} type="button" className="admin-btn-ghost" disabled={busy !== null} onClick={() => setStatus(s)} style={{ minHeight: 40, fontSize: "0.82rem" }}>
                {busy === s ? "…" : PROSPECT_STATUS_DEFS[s].label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {error ? <p style={{ margin: "6px 0 0", fontSize: "0.8rem", color: "var(--adm-bad)" }}>{error}</p> : null}
    </li>
  );
}

const field = { display: "grid", gap: 4, fontSize: "0.8rem", color: "var(--adm-text-2)", minWidth: 0 } as const;
const grid = { display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" } as const;

function ProspectForm({ owners, fiche, linkedRef, onDone }: { owners: { name: string; role: string }[]; fiche?: TrialProspect; linkedRef?: string | null; onDone: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({
    firstName: fiche?.firstName ?? "",
    lastName: fiche?.lastName ?? "",
    birthYear: fiche?.birthYear ? String(fiche.birthYear) : "",
    origin: fiche?.origin ?? "",
    via: fiche?.via ?? "",
    owner: fiche?.owner ?? "JP",
    nextStep: fiche?.nextStep ?? "",
    nextStepOn: fiche?.nextStepOn ?? "",
    parentName: fiche?.parentName ?? "",
    parentPhone: fiche?.parentPhone ?? "",
    parentEmail: fiche?.parentEmail ?? "",
    trialOn: fiche?.trialOn ?? "",
    trialKind: fiche?.trialKind ?? "",
    trialDetail: fiche?.trialDetail ?? "",
    source: fiche?.source ?? "bouche_a_oreille"
  });
  const [note, setNote] = useState("");
  const [more, setMore] = useState(Boolean(fiche && (fiche.parentName || fiche.parentEmail || fiche.parentPhone || fiche.trialOn || fiche.status === "en-discussion")));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const ownerNames = owners.some((o) => o.name === f.owner) ? owners : [{ name: f.owner, role: "" }, ...owners];

  async function act(body: unknown) {
    setBusy(true);
    setError(null);
    try {
      await post(body);
      router.refresh();
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    act({ action: "prospect-save", id: fiche?.id ?? null, note: note.trim() || null, fiche: { ...f, birthYear: f.birthYear.trim() || null } });
  }

  return (
    <form onSubmit={submit} className="mda-task-edit" style={{ border: "1px solid var(--adm-line)", borderRadius: "var(--adm-radius)", padding: 14, background: "var(--adm-surface-2)" }}>
      <div style={grid}>
        <label style={field}>
          Prénom
          <input className="admin-input" value={f.firstName} onChange={set("firstName")} placeholder="Inconnu ? Laisser vide" autoFocus={!fiche} style={{ minHeight: 44 }} />
        </label>
        <label style={field}>
          Année de naissance
          <input className="admin-input" value={f.birthYear} onChange={set("birthYear")} inputMode="numeric" maxLength={4} placeholder="2016" style={{ minHeight: 44 }} />
        </label>
        <label style={field}>
          Club ou école
          <input className="admin-input" value={f.origin} onChange={set("origin")} placeholder="Boréal" style={{ minHeight: 44 }} />
        </label>
      </div>
      <div style={grid}>
        <label style={field}>
          Par qui on passe
          <input className="admin-input" value={f.via} onChange={set("via")} placeholder="le père d'Olivia" style={{ minHeight: 44 }} />
        </label>
        <label style={field}>
          Qui fait le suivi
          <select className="admin-input" value={f.owner} onChange={set("owner")} style={{ minHeight: 44 }}>
            {ownerNames.map((o) => (
              <option key={o.name} value={o.name}>
                {o.name}
                {o.role && o.name !== "JP" ? ` (${o.role})` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div style={grid}>
        <label style={field}>
          Prochaine étape
          <input className="admin-input" value={f.nextStep} onChange={set("nextStep")} placeholder="Appeler sa maman" style={{ minHeight: 44 }} />
        </label>
        <label style={field}>
          Pour quand (devient une tâche)
          <input className="admin-input" type="date" value={f.nextStepOn} onChange={set("nextStepOn")} style={{ minHeight: 44 }} />
        </label>
      </div>
      {!fiche ? (
        <label style={field}>
          Ce qu&apos;on a entendu
          <textarea className="admin-input" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={600} placeholder="Une nouvelle fille de Boréal, Christine va parler à sa maman" />
        </label>
      ) : null}
      <button type="button" className="mda-task-more" onClick={() => setMore((v) => !v)} aria-expanded={more} style={{ display: "inline-flex", alignItems: "center", gap: 4, minHeight: 32, justifySelf: "start" }}>
        Nom, parent et essai <ChevronDown size={13} aria-hidden style={{ transform: more ? "rotate(180deg)" : undefined }} />
      </button>
      {more ? (
        <>
          <div style={grid}>
            <label style={field}>
              Nom de famille
              <input className="admin-input" value={f.lastName} onChange={set("lastName")} style={{ minHeight: 44 }} />
            </label>
            <label style={field}>
              Parent
              <input className="admin-input" value={f.parentName} onChange={set("parentName")} style={{ minHeight: 44 }} />
            </label>
            <label style={field}>
              Téléphone du parent
              <input className="admin-input" type="tel" value={f.parentPhone} onChange={set("parentPhone")} style={{ minHeight: 44 }} />
            </label>
            <label style={field}>
              Courriel du parent
              <input className="admin-input" type="email" value={f.parentEmail} onChange={set("parentEmail")} style={{ minHeight: 44 }} />
            </label>
          </div>
          <div style={grid}>
            <label style={field}>
              Essai prévu le
              <input className="admin-input" type="date" value={f.trialOn} onChange={set("trialOn")} style={{ minHeight: 44 }} />
            </label>
            <label style={field}>
              À une pratique ou un match
              <select className="admin-input" value={f.trialKind} onChange={set("trialKind")} style={{ minHeight: 44 }}>
                <option value="">—</option>
                <option value="pratique">Pratique</option>
                <option value="match">Match</option>
              </select>
            </label>
            <label style={field}>
              Lequel
              <input className="admin-input" value={f.trialDetail} onChange={set("trialDetail")} placeholder="Lundi 18 h, 2016-2017 AV" style={{ minHeight: 44 }} />
            </label>
            <label style={field}>
              D&apos;où elle vient
              <select className="admin-input" value={f.source} onChange={set("source")} style={{ minHeight: 44 }}>
                {ACQUISITION_SOURCES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.short}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </>
      ) : null}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button type="submit" className="admin-btn-primary" disabled={busy} style={{ minHeight: 44 }}>
          {busy ? "…" : fiche ? "Enregistrer" : "Ajouter la fille"}
        </button>
        <button type="button" className="admin-btn-ghost" disabled={busy} onClick={onDone} style={{ minHeight: 44 }}>
          Annuler
        </button>
        {fiche && linkedRef ? (
          <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => act({ action: "prospect-link", id: fiche.id, ref: null })} style={{ minHeight: 44 }}>
            Détacher de son formulaire
          </button>
        ) : null}
        {fiche ? (
          <button
            type="button"
            className="admin-btn-ghost"
            disabled={busy}
            onClick={() => {
              if (window.confirm("Effacer cette fiche et son fil de notes ? Pour une fille qui ne viendra pas, choisir plutôt « Pas intéressée ».")) act({ action: "prospect-delete", id: fiche.id });
            }}
            style={{ minHeight: 44, color: "var(--adm-bad)", marginLeft: "auto" }}
          >
            Effacer la fiche
          </button>
        ) : null}
      </div>
      {error ? <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--adm-bad)" }}>{error}</p> : null}
    </form>
  );
}
