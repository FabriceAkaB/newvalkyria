"use client";

import "@/components/season-year.css";

import Link from "next/link";
import { useRef, useState } from "react";

import { postJson } from "@/lib/admin-post";
import { ADVICE, EMPTY_RECORD, isHeld, progress, STATUSES, type ContractRecord, type Need, type Status } from "@/lib/field-contracts";
import { dollars } from "@/lib/launch-calculator";
import { DAYS } from "@/lib/player-clubs";
import { LEVELS } from "@/lib/project-credibility";
import type { YearSeason } from "@/lib/season-year-repo";
import { timeLabel } from "@/lib/launch-schedule";

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(/^1 /, "1er ");
const hours = (n: number) => n.toLocaleString("fr-CA", { maximumFractionDigits: 1 });

function Contract({ need, record, onSave }: { need: Need; record: ContractRecord; onSave: (r: ContractRecord) => void }) {
  const [note, setNote] = useState("");
  const [quote, setQuote] = useState(record.quoteCents === null ? "" : String(record.quoteCents / 100).replace(".", ","));
  const cents = Math.round(Number(quote.replace(/[\s\u00a0\u202f$]/g, "").replace(",", ".")) * 100);
  const quoteOk = !quote.trim() || (Number.isFinite(cents) && cents >= 0);
  const over = record.quoteCents !== null && need.budgetCents !== null ? record.quoteCents - need.budgetCents : null;
  const addNote = () => {
    if (!note.trim()) return;
    onSave({ ...record, notes: [...record.notes, { on: today(), text: note.trim() }] });
    setNote("");
  };
  return (
    <li className="fc" data-held={isHeld(record) ? "" : undefined} data-out={record.status === "laisse" ? "" : undefined}>
      <header>
        <h3>{need.place}</h3>
        {need.renew ? <span className="mda-pill">À renouveler ou pas</span> : <span className="mda-pill" data-tone={LEVELS[need.level].tone}>{LEVELS[need.level].label}</span>}
      </header>
      {need.renew ? <p>Loué à la dernière saison. Aucun programme prévu n&apos;en a besoin pour l&apos;instant.</p> : <p><b>{ADVICE[need.level]}</b></p>}
      {need.programs.length ? <p>Sans ce terrain, ça n&apos;ouvre pas : {need.programs.map((p, n) => <span key={p.id}>{n ? ", " : ""}<Link href={`/admin/lancement/projet?scenario=${p.id}`}>{p.name}</Link></span>)}.</p> : null}
      {need.slots.length ? (
        <div>
          <p>Ce qu&apos;il faut chaque semaine :</p>
          <ul className="fc-slots">{need.slots.map((s) => <li key={s.key}><b>{DAYS[s.day]}</b> {timeLabel(s.start)} à {timeLabel(s.end)}, {hours(s.hours)} h, {s.size.toLowerCase()}</li>)}</ul>
        </div>
      ) : need.programs.length ? <p>{need.programs.map((p) => `${p.name} : ${p.when || "jours à choisir"}, ${hours(p.hours)} h en tout, ${p.capacity} places`).join(". ")}.</p> : null}
      {need.budgetCents !== null ? <p>Prévu dans tes fiches : <b>{dollars(need.budgetCents)}</b></p> : need.renew ? null : <p className="mda-muted">Budget de terrain pas encore écrit dans les fiches.</p>}
      {need.past.map((r) => <p key={r.id} className="mda-muted">Dernière fois, {r.venue} ({r.space || "terrain"}) : {r.totalCents ? `${dollars(r.totalCents)}${r.taxIncluded ? " taxes comprises" : " plus taxes"}${r.hours ? `, ${dollars(Math.round(r.totalCents / r.hours), true)} l'heure` : ""}` : "gratuit"}. {r.schedule}.</p>)}
      <div className="fc-status" role="group" aria-label={`Où on en est, ${need.place}`}>
        {STATUSES.map((s) => <button key={s.id} type="button" aria-pressed={record.status === s.id} onClick={() => onSave({ ...record, status: s.id as Status })}>{s.label}</button>)}
      </div>
      <details>
        <summary>Lieu, contact, prix et notes{record.notes.length ? ` (${record.notes.length})` : ""}</summary>
        <div className="fc-fields">
          <label>Lieu choisi<input className="admin-input" defaultValue={record.venue} maxLength={120} placeholder={need.past[0]?.venue ?? "École, parc, complexe"} onBlur={(e) => e.target.value.trim() !== record.venue && onSave({ ...record, venue: e.target.value })} /></label>
          <label>Contact<input className="admin-input" defaultValue={record.contact} maxLength={160} placeholder="Nom, téléphone, courriel" onBlur={(e) => e.target.value.trim() !== record.contact && onSave({ ...record, contact: e.target.value })} /></label>
          <label>Prix reçu, en dollars<input className="admin-input" inputMode="decimal" value={quote} onChange={(e) => setQuote(e.target.value)} onBlur={() => quoteOk && onSave({ ...record, quoteCents: quote.trim() ? cents : null })} />{quoteOk ? null : <span role="alert" style={{ color: "var(--adm-bad)" }}>Écris un montant, par exemple 2500.</span>}</label>
          <label>Répondre avant le<input className="admin-input" type="date" defaultValue={record.by ?? ""} onBlur={(e) => (e.target.value || null) !== record.by && onSave({ ...record, by: e.target.value || null })} /></label>
        </div>
        {record.notes.length ? <ul className="fc-notes">{[...record.notes].reverse().map((n, i) => <li key={`${n.on}${i}`}><small>{day(n.on)}</small> {n.text}</li>)}</ul> : null}
        <form className="sy-row" onSubmit={(e) => { e.preventDefault(); addNote(); }}>
          <input className="admin-input" aria-label={`Note, ${need.place}`} placeholder="Qui as-tu appelé, qu'est-ce qu'il a dit ?" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} style={{ flex: "1 1 220px", minHeight: 44 }} />
          <button className="admin-btn-ghost">Ajouter la note</button>
        </form>
      </details>
      {over !== null && over > 0 ? <p style={{ color: "var(--adm-warn)" }}>Le prix reçu dépasse ta fiche de {dollars(over)} : change le coût du terrain dans la fiche, ou négocie.</p> : null}
    </li>
  );
}

function SeasonFields({ y, onSave }: { y: YearSeason; onSave: (key: string, r: ContractRecord) => void }) {
  const p = progress(y.needs, y.records);
  const main = y.needs.filter((n) => !n.renew);
  const renew = y.needs.filter((n) => n.renew);
  const bets = main.filter((n) => n.level === "pari" && y.records[n.key]?.status !== "laisse").length;
  const row = (n: Need) => <Contract key={n.key} need={n} record={y.records[n.key] ?? EMPTY_RECORD} onSave={(r) => onSave(n.key, r)} />;
  return (
    <section className="mda-card sy-season" id={/^Été/.test(y.season) ? "ete" : "automne-hiver"}>
      <header>
        <h2>{y.title}</h2>
        <p className="mda-muted">À réserver avant le {day(y.opensOn)}, l&apos;ouverture des ventes{y.opensGuessed ? " (date habituelle)" : ""}.</p>
      </header>
      <p className="sy-big">{p.held} sur {p.total}</p>
      <p>terrain{p.total > 1 ? "s" : ""} réservé{p.total > 1 ? "s" : ""}. {p.budgetCents ? `${dollars(p.budgetCents)} prévus dans tes fiches` : "Budget à écrire dans les fiches"}{p.quotedCents ? `, ${dollars(p.quotedCents)} de prix reçus` : ""}.{bets ? ` ${bets} de ces terrains servent à des paris : rien à signer pour eux.` : ""}</p>
      <div className="sy-stack" role="progressbar" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.held} aria-label="Terrains réservés"><i style={{ width: `${p.total ? (p.held / p.total) * 100 : 0}%`, background: "var(--adm-good)" }} /></div>
      {y.schedule ? <p className="mda-muted">Les jours viennent de l&apos;<Link href={`/admin/lancement/horaire?saison=${encodeURIComponent(y.season)}`}>horaire préliminaire</Link> : « {y.schedule.name} », {y.schedule.chosen ? "que tu as choisi" : "la proposition avec le moins de conflits, pas encore choisie"}. Ils changent avec lui.</p> : null}
      {y.shared.length ? <p className="mda-muted">Ces programmes se donnent dans ces mêmes plages : {y.shared.map((x) => x.name).join(", ")}.</p> : null}
      {main.length ? <ol className="fc-list">{main.map(row)}</ol> : <p>Aucun terrain à trouver : ajoute d&apos;abord un programme.</p>}
      {renew.length ? <><h3 className="fc-h">Contrats de la dernière saison, à renouveler ou pas</h3><ol className="fc-list">{renew.map(row)}</ol></> : null}
    </section>
  );
}

/** Tout ce qu'il faut aller chercher comme terrain, par saison. */
export function FieldContracts({ seasons: first }: { seasons: YearSeason[] }) {
  const [seasons, setSeasons] = useState(first);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const put = (season: string, key: string, r: ContractRecord) => setSeasons((l) => l.map((y) => (y.season === season ? { ...y, records: { ...y.records, [key]: r } } : y)));
  const save = (season: string, key: string, record: ContractRecord) => {
    const before = seasons.find((y) => y.season === season)?.records[key] ?? EMPTY_RECORD;
    put(season, key, record);
    const sent = queue.current.then(() => postJson("/api/admin/terrains-saison", { season, key, record }));
    queue.current = sent.catch(() => null);
    sent.then(() => setStatus({ ok: true, text: "Enregistré." }), (e) => {
      put(season, key, before);
      setStatus({ ok: false, text: e instanceof Error ? e.message : "Pas enregistré. Réessaie." });
    });
  };
  return (
    <div className="sy">
      <header>
        <p className="mda-eyebrow">Lancement 2027</p>
        <h1 className="mda-h1">Les terrains à aller chercher</h1>
        <p className="mda-lead">Sans ces contrats, les programmes n&apos;ouvrent pas. Les plus solides en premier, les paris en dernier.</p>
        <nav className="sy-row" aria-label="Saisons" style={{ marginTop: 12 }}>{seasons.map((y) => <a key={y.season} className="admin-btn-ghost" href={`#${/^Été/.test(y.season) ? "ete" : "automne-hiver"}`}>{y.title}</a>)}<Link className="admin-btn-ghost" href="/admin/lancement/annee">Les deux simulations</Link></nav>
      </header>
      <p role="status" aria-live="polite" className="fc-saved" style={{ color: status?.ok === false ? "var(--adm-bad)" : "var(--adm-good)" }}>{status?.text}</p>
      {seasons.map((y) => <SeasonFields key={y.season} y={y} onSave={(key, r) => save(y.season, key, r)} />)}
    </div>
  );
}
