"use client";

import { Check, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";

import { CityInput } from "@/components/city-input";
import { DictateButton } from "@/components/coach-group-evaluation";
import { Bar, Choice, Field, LearnedLine, longDay, newId, plural, Section, useSaver } from "@/components/venue-launch-parts";
import { dollars } from "@/lib/launch-calculator";
import {
  BOOK_STATES, bookMoney, cancelAlert, FAMILY_STATES, gateOf, interested, isSettled, liveSteps, LOG_KINDS, nextStep, normalizeMark, PHASES, PROGRAM_KINDS, programLabel, progressOf, unitOf,
  type BookField, type FamilyState, type Learned, type ListKey, type LogKind, type Method, type VenueBook
} from "@/lib/venue-launch";
import type { OpenVenue, SectorFamily } from "@/lib/venue-launch-facts";
import type { ScenarioChoice } from "@/lib/venue-launch-repo";

/** Le livre de lancement d'un lieu (JP, 24 déc. 2026) : la décision en haut, puis tout ce qu'on garde comme trace. */

const append = (a: string, b: string) => (a.trim() ? `${a.trimEnd()} ${b}` : b.charAt(0).toUpperCase() + b.slice(1));

interface Props {
  first: VenueBook;
  method: Method;
  learned: Learned[];
  /** null = le carnet n'a pas pu être lu. */
  sector: SectorFamily[] | null;
  scenarios: ScenarioChoice[];
  venue: OpenVenue | null;
  files: ReactNode;
  fileCount: number;
  today: string;
  /** Les pages de finances restent à JP. */
  isJp: boolean;
}

export function VenueBookView({ first, method, learned, sector, scenarios, venue, files, fileCount, today, isJp }: Props) {
  const { value: b, save, busy, status } = useSaver<VenueBook>(first, (j) => j.book);
  const router = useRouter();
  const set = async (fields: Partial<Record<BookField, unknown>>) => {
    const ok = await save({ action: "set", id: b.id, fields });
    // La ville et la distance changent les familles proposées.
    if (ok && ("city" in fields || "radiusKm" in fields)) router.refresh();
    return ok;
  };
  const put = (list: ListKey, item: Record<string, unknown>, ok?: string) => save({ action: "item", id: b.id, list, item }, ok);
  const drop = (list: ListKey, itemId: string, what: string) => confirm(`Supprimer ${what} ?`) && save({ action: "remove", id: b.id, list, itemId }, "Supprimé");

  const gate = gateOf(b, method);
  const alert = cancelAlert(b, method, today);
  const next = nextStep(b, method);
  const progress = progressOf(b, method);
  const money = bookMoney(b);
  const scenario = scenarios.find((s) => s.id === b.scenarioId) ?? null;
  const preparing = b.state === "prepare";
  const unit = unitOf(b.program);

  return (
    <div className="vl">
      <header>
        <p className="mda-eyebrow">{["Livre de lancement", b.legacy ? "ouvert avant la méthode" : programLabel(b.program), b.city].filter(Boolean).join(" · ")}</p>
        <h1 className="mda-h1">{b.name}</h1>
        {preparing ? null : <span className="mda-pill" data-tone={b.state === "ouvert" ? "good" : undefined}>{BOOK_STATES[b.state]}{b.openedOn && b.state === "ouvert" ? ` depuis le ${longDay(b.openedOn)}` : ""}</span>}
        {b.closedWhy && !preparing && b.state !== "ouvert" ? <p className="mda-lead" style={{ marginTop: 8 }}>{b.closedWhy}</p> : null}
      </header>

      {alert ? <p className="vl-warn" data-late={alert.late} role="alert">{alert.text}</p> : null}

      {preparing ? (
        <section className="mda-card" aria-label="Est-ce qu'on ouvre ?">
          <div>
            <p className="mda-eyebrow">Est-ce qu&apos;on ouvre ?</p>
            <p className="vl-big" data-tone={gate.key === "on-ouvre" ? "good" : undefined}>{gate.title}</p>
            <p>{gate.detail}</p>
          </div>
          {b.required ? (
            <div>
              <Bar value={gate.reached} goal={b.required} label={`${gate.reached} réservés sur ${b.required}`} />
              <small>{gate.reached} sur {b.required} {unit}, réservés{interested(b) ? ` · ${plural(interested(b), "autre intéressé", "autres intéressés")}` : ""}</small>
            </div>
          ) : null}
          <div className="vl-three">
            <Field label="Pour ne pas perdre" kind="count" value={b.breakEven} onSave={(v) => set({ breakEven: v })} placeholder="?" />
            <Field label="Présents visés" kind="count" value={b.targetPresent} onSave={(v) => set({ targetPresent: v })} placeholder="?" />
            <Field label="Réservés pour ouvrir" kind="count" value={b.required} onSave={(v) => set({ required: v })} placeholder="?" />
          </div>
          {b.program === "camp" ? <small>En {unit}. Départ : des estimations, à confirmer avec le vrai prix du terrain.</small> : null}
          {scenario?.breakEven && scenario.breakEven !== b.breakEven ? (
            <p className="vl-row">
              <small>La fiche « {scenario.name} » donne {scenario.breakEven} {unit} pour ne pas perdre{scenario.provisional ? ", chiffre provisoire" : ""}.</small>
              <button type="button" className="vl-link" onClick={() => set({ breakEven: scenario.breakEven })}>Prendre ce nombre</button>
            </p>
          ) : null}
          <Field label="Dernier jour pour annuler le terrain sans frais" kind="date" value={b.cancelBy} onSave={(v) => set({ cancelBy: v })} />
          {gate.key === "on-ouvre" && gate.todo.length ? (
            <ul className="vl-list">
              {gate.todo.map((s) => <li key={s.key}>{s.label}</li>)}
            </ul>
          ) : null}
          {gate.ready ? <OpenForm today={today} busy={busy} onOpen={(on) => save({ action: "open", id: b.id, on }, "Lieu ouvert")} /> : null}
        </section>
      ) : null}

      {preparing && next ? (
        <section className="mda-card">
          <div className="vl-between">
            <p><small>Prochaine étape</small><br /><strong>{next.label}</strong></p>
            <button type="button" className="admin-btn-primary" disabled={busy} onClick={() => save({ action: "step", id: b.id, key: next.key, mark: { ...(b.steps[next.key] ?? {}), done: true, on: today } }, "Étape faite")}><Check size={16} aria-hidden /> Fait</button>
          </div>
        </section>
      ) : null}

      <LogSection b={b} put={put} drop={drop} today={today} />

      <Section id="etapes" title="Étapes de la méthode" right={`${progress.done} sur ${progress.total}`}>
        {PHASES.map((p) => (
          <div key={p.key} className="vl-stack" style={{ gap: 8 }}>
            <h3>{p.label}</h3>
            <ul className="vl-list">
              {liveSteps(method).filter((s) => s.phase === p.key).map((s) => {
                const m = b.steps[s.key] ?? normalizeMark(null);
                const mark = (x: object, ok?: string) => save({ action: "step", id: b.id, key: s.key, mark: { ...m, ...x } }, ok);
                return (
                  <li key={s.key} className="vl-step" data-on={isSettled(b, s.key)}>
                    <button type="button" className="mda-check" data-s={m.done ? "fait" : m.skip ? "abandonne" : "a_faire"} aria-pressed={m.done} aria-label={s.label} onClick={() => mark(m.done ? { done: false, on: null } : { done: true, skip: false, on: m.on ?? today })}>
                      <span>{m.done ? <Check size={14} aria-hidden /> : null}</span>
                    </button>
                    <div>
                      <span><strong>{s.label}</strong>{s.must && !isSettled(b, s.key) ? <small> · obligatoire avant d&apos;ouvrir</small> : null}</span>
                      {s.how ? <small>{s.how}</small> : null}
                      {learned.filter((l) => l.step === s.key).map((l) => <LearnedLine key={l.bookId + l.id} l={l} />)}
                      {m.done && m.on ? <small>Fait le {longDay(m.on)}</small> : m.skip ? <small>Pas besoin ici</small> : null}
                      {m.note ? <p className="vl-text">{m.note}</p> : null}
                      <details>
                        <summary className="vl-link" style={{ display: "inline-flex", alignItems: "center" }}>{m.note ? "Modifier la note" : "Noter comment on a fait"}</summary>
                        <div className="vl-stack" style={{ gap: 12, paddingTop: 4 }}>
                          <Field label="Comment on a fait" kind="long" max={600} value={m.note} onSave={(v) => mark({ note: v })} />
                          {m.done ? <Field label="Fait le" kind="date" value={m.on} onSave={(v) => mark({ on: v })} /> : null}
                          <button type="button" className="vl-link" onClick={() => mark(m.skip ? { skip: false } : { skip: true, done: false })}>{m.skip ? "Finalement, à faire" : "Pas besoin ici"}</button>
                        </div>
                      </details>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </Section>

      {b.state === "prepare" || b.families.length ? <FamiliesSection b={b} sector={sector} put={put} drop={drop} set={set} today={today} /> : null}

      <Section id="couts" title="Coûts" right={money.actualCents ? `${dollars(money.actualCents)} payés` : money.plannedCents ? `${dollars(money.plannedCents)} prévus` : "à remplir"}>
        {!b.legacy ? <p>{money.advancedCents ? <>Tu as avancé <strong>{dollars(money.advancedCents)}</strong> avant l&apos;ouverture.</> : "Rien d'avancé avant l'ouverture."}</p> : null}
        <ul className="vl-list">
          {b.costs.map((c) => (
            <li key={c.id} className="vl-stack" style={{ gap: 8 }}>
              <div className="vl-between">
                <strong>{c.label}</strong>
                <button type="button" className="vl-x" aria-label={`Supprimer ${c.label}`} onClick={() => drop("costs", c.id, `« ${c.label} »`)}><Trash2 size={16} aria-hidden /></button>
              </div>
              <div className="vl-grid">
                <Field label="Prévu ($)" kind="money" value={c.plannedCents} onSave={(v) => put("costs", { ...c, plannedCents: v })} />
                <Field label="Réel ($)" kind="money" value={c.actualCents} onSave={(v) => put("costs", { ...c, actualCents: v })} />
                <Field label="Payé le" kind="date" value={c.paidOn} onSave={(v) => put("costs", { ...c, paidOn: v })} />
              </div>
            </li>
          ))}
        </ul>
        <AddLine label="Nouveau poste" button="Ajouter" onAdd={(label) => put("costs", { id: newId(), label }, "Poste ajouté")} />
        <dl className="vl-dl">
          <dt>Prévu</dt><dd>{dollars(money.plannedCents)}</dd>
          <dt>Réel</dt><dd>{dollars(money.actualCents)}</dd>
          {money.unknown.length ? <><dt>Pas encore chiffré</dt><dd>{money.unknown.join(", ")}</dd></> : null}
        </dl>
        {venue?.rentals.length ? (
          <div>
            <h3>Contrats déjà dans le site</h3>
            <ul className="vl-list" style={{ marginTop: 8 }}>
              {venue.rentals.map((r) => (
                <li key={r.id}>{dollars(r.totalCents)}{r.hourlyCents ? `, soit ${dollars(r.hourlyCents)} l'heure` : ""}{r.taxIncluded ? ", taxes comprises" : ", avant taxes"}<br /><small>{[r.space, r.period, r.hours ? plural(r.hours, "heure") : ""].filter(Boolean).join(" · ")}</small></li>
              ))}
            </ul>
            {isJp ? <Link href="/admin/registre-contrats">Échéances des contrats</Link> : null}
          </div>
        ) : null}
      </Section>

      <Lessons b={b} method={method} put={put} drop={drop} />

      {b.state === "ouvert" || b.state === "ferme" ? (
        <Section id="bilan" title="Bilan" right={b.present === null || b.withoutJp === null ? "à remplir" : "rempli"} open>
          <div className="vl-grid">
            <Field label="Enfants présents" kind="count" value={b.present} onSave={(v) => set({ present: v })} hint={b.program === "camp" ? "En moyenne par semaine" : undefined} />
            <Field label="Ce que ça a rapporté ($)" kind="money" value={b.revenueCents} onSave={(v) => set({ revenueCents: v })} />
            <Field label="Avis des familles, sur 10" kind="count" value={b.satisfaction} onSave={(v) => set({ satisfaction: v })} />
            {b.breakEven === null || b.legacy ? <Field label="Enfants pour ne pas perdre" kind="count" value={b.breakEven} onSave={(v) => set({ breakEven: v })} /> : null}
          </div>
          {money.leftCents !== null ? <p>Il reste <strong>{dollars(money.leftCents)}</strong> une fois les coûts notés payés.</p> : null}
          <div className="vl-row"><span>Ça a roulé sans toi ?</span><Choice label="A roulé sans JP" value={b.withoutJp} options={[{ key: true, label: "Oui" }, { key: false, label: "Non" }]} onPick={(v) => set({ withoutJp: v })} /></div>
          <div className="vl-row"><span>On refait pareil ailleurs ?</span><Choice label="On refait pareil ailleurs" value={b.again} options={[{ key: "oui", label: "Oui" }, { key: "ajuster", label: "En ajustant" }, { key: "non", label: "Non" }]} onPick={(v) => set({ again: v })} /></div>
        </Section>
      ) : null}

      <Section id="fichiers" title="Fichiers" right={plural(fileCount, "fichier")}>
        <small>Ententes, devis, rapports, photos du lieu. Aucune photo ni aucun nom d&apos;enfant.</small>
        {files}
      </Section>

      <Section id="infos" title="Infos du lieu" right={b.address || b.city}>
        <div className="vl-grid">
          <Field label="Nom" value={b.name} max={100} onSave={(v) => v && set({ name: v })} />
          <CityField value={b.city} onSave={(city) => set({ city })} />
          <Field label="Adresse" value={b.address} onSave={(v) => set({ address: v })} />
          <Field label="Contact au lieu" value={b.contact} max={300} onSave={(v) => set({ contact: v })} placeholder="Nom, rôle, téléphone" />
          <Field label="Livre commencé le" kind="date" value={b.startedOn} onSave={(v) => v && set({ startedOn: v })} />
          {preparing ? <Field label="Ouverture visée" kind="date" value={b.targetOn} onSave={(v) => set({ targetOn: v })} /> : <Field label="Première séance" kind="date" value={b.openedOn} onSave={(v) => set({ openedOn: v })} />}
          {b.program === "camp" ? <Field label="Semaines de camp offertes" kind="count" value={b.weeks} onSave={(v) => set({ weeks: v ?? 1 })} /> : null}
        </div>
        <Choice label="Ce qu'on lance" value={b.program} options={PROGRAM_KINDS} onPick={(program) => set({ program })} />
        <label className="vl-f">
          Fiche de Lancer un projet qui chiffre ce lieu
          <select className="admin-input" value={b.scenarioId ?? ""} onChange={(e) => set({ scenarioId: e.target.value || null })}>
            <option value="">Aucune</option>
            {scenarios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {isJp && scenario ? <Link href={`/admin/lancement/projet?scenario=${scenario.id}`}>Ouvrir la fiche</Link> : null}
        {venue?.sessions ? <small>Dans ton calendrier : {plural(venue.sessions, "séance")}{venue.firstOn && venue.lastOn ? `, du ${longDay(venue.firstOn)} au ${longDay(venue.lastOn)}` : ""}.</small> : null}
        {b.state === "ouvert" || preparing ? <CloseForm preparing={preparing} busy={busy} onClose={(why) => save({ action: "close", id: b.id, why }, "Noté")} /> : <button type="button" className="admin-btn-ghost" style={{ justifySelf: "start" }} onClick={() => save({ action: "reopen", id: b.id }, "Livre rouvert")}>Rouvrir ce livre</button>}
      </Section>
      {status}
    </div>
  );
}

type Put = (list: ListKey, item: Record<string, unknown>, ok?: string) => Promise<boolean>;
type Drop = (list: ListKey, id: string, what: string) => unknown;

function OpenForm({ today, busy, onOpen }: { today: string; busy: boolean; onOpen: (on: string) => void }) {
  const [on, setOn] = useState(today);
  return (
    <form className="vl-row" onSubmit={(e) => (e.preventDefault(), onOpen(on))}>
      <label className="vl-f" style={{ flex: "1 1 160px" }}>Première séance<input className="admin-input" type="date" required max={today} value={on} onChange={(e) => setOn(e.target.value)} /></label>
      <button className="admin-btn-primary" style={{ alignSelf: "end" }} disabled={busy}>Le lieu est ouvert</button>
    </form>
  );
}

function CloseForm({ preparing, busy, onClose }: { preparing: boolean; busy: boolean; onClose: (why: string) => void }) {
  const [why, setWhy] = useState("");
  return (
    <details>
      <summary className="vl-link" style={{ display: "inline-flex", alignItems: "center" }}>{preparing ? "Laisser tomber ce lieu" : "Fermer ce lieu"}</summary>
      <form className="vl-stack" style={{ gap: 8 }} onSubmit={(e) => (e.preventDefault(), onClose(why))}>
        <label className="vl-f">Pourquoi ? Le livre reste, avec cette raison.<textarea className="admin-input" required maxLength={600} value={why} onChange={(e) => setWhy(e.target.value)} /></label>
        <button className="admin-btn-ghost" style={{ justifySelf: "start" }} disabled={busy || !why.trim()}>{preparing ? "Laisser tomber" : "Fermer"}</button>
      </form>
    </details>
  );
}

function CityField({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="vl-f" onBlur={() => (draft !== null && draft.trim() !== value && onSave(draft.trim()), setDraft(null))}>
      Ville
      <CityInput value={draft ?? value} onChange={setDraft} />
    </label>
  );
}

function AddLine({ label, button, onAdd }: { label: string; button: string; onAdd: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState("");
  return (
    <form
      className="vl-row"
      onSubmit={async (e) => {
        e.preventDefault();
        if (text.trim() && (await onAdd(text.trim()))) setText("");
      }}
    >
      <input className="admin-input" style={{ flex: "1 1 180px" }} aria-label={label} placeholder={label} maxLength={80} value={text} onChange={(e) => setText(e.target.value)} />
      <button className="admin-btn-ghost" disabled={!text.trim()}><Plus size={16} aria-hidden /> {button}</button>
    </form>
  );
}

function LogSection({ b, put, drop, today }: { b: VenueBook; put: Put; drop: Drop; today: string }) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<LogKind>("rapport");
  const [on, setOn] = useState(today);
  const [id, setId] = useState(newId);
  const [sending, setSending] = useState(false);
  const [all, setAll] = useState(false);
  const rows = [...b.log].sort((x, y) => y.on.localeCompare(x.on));
  const shown = all ? rows : rows.slice(0, 5);
  return (
    <section id="journal" className="mda-card">
      <div className="vl-between"><h2 className="mda-h2">Journal et rapports</h2><small>{plural(rows.length, "note")}</small></div>
      <form
        className="vl-stack" style={{ gap: 10 }}
        onSubmit={async (e) => {
          e.preventDefault();
          setSending(true);
          // Le texte reste tant que le serveur n'a pas dit oui.
          if (await put("log", { id, on, kind, text }, "Noté dans le livre")) (setText(""), setId(newId()));
          setSending(false);
        }}
      >
        <textarea className="admin-input" aria-label="Ce qui s'est passé" placeholder="Qui tu as appelé, ce qu'ils ont dit, le prix, ce qui a bloqué…" maxLength={6000} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="vl-row">
          <select className="admin-input" style={{ width: "auto", flex: "1 1 130px" }} aria-label="Sorte de note" value={kind} onChange={(e) => setKind(e.target.value as LogKind)}>
            {LOG_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
          </select>
          <input className="admin-input" style={{ width: "auto", flex: "1 1 150px" }} type="date" aria-label="Date" required value={on} onChange={(e) => setOn(e.target.value)} />
          <DictateButton onText={(t) => setText((x) => append(x, t))} />
          <button className="admin-btn-primary" disabled={sending || !text.trim()}>{sending ? "Envoi…" : "Ajouter"}</button>
        </div>
      </form>
      {rows.length ? (
        <ul className="vl-list">
          {shown.map((r) => (
            <li key={r.id}>
              <div className="vl-between">
                <small>{longDay(r.on)} · {LOG_KINDS.find((k) => k.key === r.kind)?.label}</small>
                <button type="button" className="vl-x" aria-label="Supprimer cette note" onClick={() => drop("log", r.id, "cette note")}><Trash2 size={16} aria-hidden /></button>
              </div>
              <p className="vl-text">{r.text}</p>
            </li>
          ))}
        </ul>
      ) : null}
      {rows.length > shown.length ? <button type="button" className="vl-link" onClick={() => setAll(true)}>Voir les {rows.length} notes</button> : null}
    </section>
  );
}

function FamiliesSection({ b, sector, put, drop, set, today }: { b: VenueBook; sector: SectorFamily[] | null; put: Put; drop: Drop; set: (f: Partial<Record<BookField, unknown>>) => Promise<boolean>; today: string }) {
  const [q, setQ] = useState("");
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState({ parent: "", kids: "1" });
  const camp = b.program === "camp" && b.weeks > 1;
  const free = useMemo(() => {
    const taken = new Set(b.families.map((f) => f.email));
    const words = q.trim().toLowerCase();
    return (sector ?? []).filter((f) => !taken.has(f.email) && (!words || `${f.parent} ${f.city} ${f.years.join(" ")}`.toLowerCase().includes(words)));
  }, [sector, b.families, q]);
  const kids = free.reduce((n, f) => n + f.kids, 0);
  const order: FamilyState[] = ["reservee", "interessee", "non"];
  const mine = [...b.families].sort((x, y) => order.indexOf(x.state) - order.indexOf(y.state) || x.parent.localeCompare(y.parent, "fr"));
  return (
    <Section id="familles" title="Familles" right={`${plural(b.families.filter((f) => f.state === "reservee").length, "réservée")} · ${plural(b.families.filter((f) => f.state === "interessee").length, "intéressée")}`}>
      {mine.length ? (
        <ul className="vl-list">
          {mine.map((f) => (
            <li key={f.id} className="vl-stack" style={{ gap: 8 }}>
              <div className="vl-between">
                <span><strong>{f.parent}</strong><br /><small>{plural(f.kids, "enfant")}{camp ? ` · ${plural(f.weeks, "semaine")}` : ""} · {longDay(f.on)}</small></span>
                <button type="button" className="vl-x" aria-label={`Retirer ${f.parent}`} onClick={() => drop("families", f.id, f.parent)}><Trash2 size={16} aria-hidden /></button>
              </div>
              <div className="vl-row">
                <Choice label={`Réponse de ${f.parent}`} value={f.state} options={FAMILY_STATES} onPick={(state) => put("families", { ...f, state, on: today })} />
                <details>
                  <summary className="vl-link" style={{ display: "inline-flex", alignItems: "center" }}>Changer le nombre</summary>
                  <div className="vl-row">
                    <Field label="Enfants" kind="count" value={f.kids} onSave={(v) => v && put("families", { ...f, kids: v })} />
                    {camp ? <Field label="Semaines" kind="count" value={f.weeks} onSave={(v) => v && put("families", { ...f, weeks: v })} /> : null}
                  </div>
                </details>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="vl-row"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await put("families", { id: newId(), parent: draft.parent, kids: Number(draft.kids) || 1, state: "interessee", on: today }, "Famille ajoutée")) setDraft({ parent: "", kids: "1" });
        }}
      >
        <input className="admin-input" style={{ flex: "2 1 180px", width: "auto" }} aria-label="Nom du parent" placeholder="Nom du parent (jamais l'enfant)" maxLength={80} value={draft.parent} onChange={(e) => setDraft((d) => ({ ...d, parent: e.target.value }))} />
        <input className="admin-input" style={{ flex: "0 1 80px", width: "auto" }} aria-label="Combien d'enfants" inputMode="numeric" value={draft.kids} onChange={(e) => setDraft((d) => ({ ...d, kids: e.target.value }))} />
        <button className="admin-btn-ghost" disabled={!draft.parent.trim()}><Plus size={16} aria-hidden /> Ajouter</button>
      </form>

      <div className="vl-stack" style={{ gap: 10 }}>
        <h3>Nos familles près de {b.city || "ce lieu"}</h3>
        {!b.city ? (
          <p className="mda-muted">Écris la ville dans Infos du lieu pour les voir ici.</p>
        ) : sector === null ? (
          <p className="mda-muted">Le carnet des familles ne répond pas : recharge la page dans un moment.</p>
        ) : (
          <>
            <p>{free.length ? `${plural(free.length, "famille")} et ${plural(kids, "enfant")} pas encore dans ce livre, à ${b.radiusKm} km ou moins.` : q ? "Personne avec ces mots." : `Aucune autre famille à ${b.radiusKm} km ou moins.`}</p>
            <div className="vl-row">
              <Choice label="Distance" value={String(b.radiusKm)} options={["5", "10", "20", "30"].map((k) => ({ key: k, label: `${k} km` }))} onPick={(k) => set({ radiusKm: Number(k) })} />
              <input className="admin-input" style={{ flex: "1 1 160px", width: "auto" }} type="search" aria-label="Chercher une famille" placeholder="Nom, ville ou année" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <ul className="vl-list">
              {(more ? free : free.slice(0, 8)).map((f) => {
                const add = (state: FamilyState) => put("families", { id: newId(), parent: f.parent.slice(0, 80), email: f.email, kids: f.kids, state, on: today }, "Famille ajoutée");
                return (
                  <li key={f.email} className="vl-stack" style={{ gap: 6 }}>
                    <span><strong>{f.parent}</strong><br /><small>{[f.city, plural(f.kids, "enfant") + (f.years.length ? ` (${f.years.join(", ")})` : ""), f.statusLabel].join(" · ")}</small></span>
                    <div className="vl-row"><button type="button" className="admin-btn-ghost" onClick={() => add("interessee")}>Intéressée</button><button type="button" className="admin-btn-ghost" onClick={() => add("reservee")}>Réservée</button></div>
                  </li>
                );
              })}
            </ul>
            {!more && free.length > 8 ? <button type="button" className="vl-link" onClick={() => setMore(true)}>Voir les {free.length} familles</button> : null}
          </>
        )}
      </div>
    </Section>
  );
}

function Lessons({ b, method, put, drop }: { b: VenueBook; method: Method; put: Put; drop: Drop }) {
  const [kind, setKind] = useState<"garder" | "eviter">("garder");
  const [text, setText] = useState("");
  const [step, setStep] = useState("");
  return (
    <Section id="appris" title="Ce qu'on a appris" right={plural(b.lessons.length, "leçon")} open={b.state !== "prepare"}>
      <form
        className="vl-stack" style={{ gap: 10 }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (await put("lessons", { id: newId(), kind, text, step: step || null, inMethod: true }, "Ajouté à la méthode")) setText("");
        }}
      >
        <Choice label="Sorte de leçon" value={kind} options={[{ key: "garder", label: "À refaire" }, { key: "eviter", label: "À éviter" }]} onPick={setKind} />
        <textarea className="admin-input" aria-label="La leçon" placeholder="Une phrase que tu dirais à la personne qui ouvre le prochain lieu." maxLength={600} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="vl-row">
          <select className="admin-input" style={{ width: "auto", flex: "1 1 200px" }} aria-label="Étape touchée" value={step} onChange={(e) => setStep(e.target.value)}>
            <option value="">En général</option>
            {liveSteps(method).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <DictateButton onText={(t) => setText((x) => append(x, t))} />
          <button className="admin-btn-primary" disabled={!text.trim()}>Ajouter</button>
        </div>
        <small>Chaque leçon s&apos;affiche dans la méthode et dans les prochains livres, à la bonne étape.</small>
      </form>
      {b.lessons.length ? (
        <ul className="vl-list">
          {b.lessons.map((l) => (
            <li key={l.id}>
              <div className="vl-between">
                <p><strong>{l.kind === "garder" ? "À refaire" : "À éviter"}</strong> : {l.text}<br /><small>{method.steps.find((s) => s.key === l.step)?.label ?? "En général"}</small></p>
                <button type="button" className="vl-x" aria-label="Supprimer cette leçon" onClick={() => drop("lessons", l.id, "cette leçon")}><Trash2 size={16} aria-hidden /></button>
              </div>
              <button type="button" className="vl-link" onClick={() => put("lessons", { ...l, inMethod: !l.inMethod })}>{l.inMethod ? "Garder seulement dans ce livre" : "Remettre dans la méthode"}</button>
            </li>
          ))}
        </ul>
      ) : null}
    </Section>
  );
}
