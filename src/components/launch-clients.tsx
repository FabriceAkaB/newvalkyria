"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { ParentIrritants } from "@/components/admin-parent-irritants";
import { FamilyMap } from "@/components/family-map";
import { BOOK_STATUS, type BookFamily } from "@/lib/client-book";
import { countStatus, splitFull, STATUS_COLUMNS, type GirlStatus, type SeasonStatus } from "@/lib/launch-clients";
import type { LaunchClients } from "@/lib/launch-clients-repo";
import { girlKey, type DemandBucket } from "@/lib/return-intents";

/** Chapitre Clients du lancement (JP, 23 déc. 2026) : ce qui les dérange, qui sera là, d'où elles viennent. */

type NoteGirl = (project: string, girl: GirlStatus, bucket: Exclude<DemandBucket, "sans-reponse"> | null) => void;

export function ClientVoices({ clients, onChange }: { clients: LaunchClients; onChange: () => void }) {
  return <ParentIrritants initial={clients.voices.state} comments={clients.voices.comments} onChange={onChange} />;
}

export function ClientStatus({ status, busy, onNote }: { status: SeasonStatus[]; busy: boolean; onNote: NoteGirl }) {
  const [project, setProject] = useState(status[0]?.project ?? "");
  const [column, setColumn] = useState<DemandBucket>("sure");
  const [q, setQ] = useState("");
  const current = status.find((s) => s.project === project) ?? status[0];
  if (!current) return <p className="mda-muted">Les réponses des sondages ne se lisent pas pour l&apos;instant. Recharge la page.</p>;
  const n = countStatus(current.girls);
  const words = q.trim().toLowerCase();
  const list = current.girls.filter((g) => (words ? `${g.first} ${g.last}`.toLowerCase().includes(words) : g.bucket === column));
  return (
    <div className="lc">
      <div className="lc-seg" role="group" aria-label="Saison">
        {status.map((s) => (
          <button key={s.project} type="button" aria-pressed={s.project === current.project} onClick={() => setProject(s.project)}>
            {s.label}
          </button>
        ))}
      </div>
      <div className="lc-cols" role="group" aria-label="Réponse">
        {STATUS_COLUMNS.map((c) => (
          <button key={c.key} type="button" data-b={c.key} aria-pressed={!words && column === c.key} onClick={() => (setColumn(c.key), setQ(""))}>
            <b>{n[c.key]}</b>
            {c.label}
          </button>
        ))}
      </div>
      <input className="admin-input" type="search" aria-label="Chercher une fille" placeholder="Chercher un nom" value={q} onChange={(e) => setQ(e.target.value)} style={{ minHeight: 44, fontSize: "1rem" }} />
      <form
        className="lt-add"
        onSubmit={(e) => {
          e.preventDefault();
          const input = e.currentTarget.elements.namedItem("fille") as HTMLInputElement;
          const name = input.value.trim();
          const key = girlKey(name);
          if (key.length < 2) return;
          onNote(current.project, { key, ...splitFull(name), familyKey: `ajoutee:${key}`, bucket: "sure", slots: [], source: null, noted: true, year: null, elite: false }, "sure");
          input.value = "";
        }}
      >
        <input name="fille" className="admin-input" maxLength={120} aria-label="Ajouter une fille qui sera là" placeholder="Ajouter une fille qui sera là : prénom et nom" />
        <button type="submit" className="admin-btn-ghost sl-add" disabled={busy}>
          Ajouter
        </button>
      </form>
      <ul className="lc-girls">
        {list.map((g) => (
          <li key={g.key}>
            <span>
              <strong>
                {g.last ? `${g.last}, ` : ""}
                {g.first}
              </strong>
              <small>{[g.slots.join(" ou "), g.source ?? "Aucune réponse"].filter(Boolean).join(" · ")}</small>
            </span>
            <select className="admin-input" aria-label={`Réponse de ${g.first} ${g.last}`} disabled={busy} value={g.bucket} onChange={(e) => onNote(current.project, g, e.target.value === "sans-reponse" ? null : (e.target.value as "sure"))}>
              {STATUS_COLUMNS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.key === "sans-reponse" && g.noted ? "Revenir au sondage" : c.label}
                </option>
              ))}
            </select>
          </li>
        ))}
        {!list.length ? <li>Personne ici.</li> : null}
      </ul>
      <p className="mda-muted" style={{ margin: 0 }}>Une famille t&apos;a répondu de vive voix ? Change sa réponse ici : les places de chaque programme suivent.</p>
    </div>
  );
}

export function ClientFamilies({ families }: { families: LaunchClients["families"] }) {
  const [city, setCity] = useState<string | null>(null);
  const list = useMemo<BookFamily[]>(() => (city === "" ? families.noCity : (families.cities.find((c) => c.city === city)?.families ?? [])), [city, families]);
  const unplaced = families.cities.filter((c) => !c.at);
  return (
    <div className="lc">
      <p style={{ margin: 0 }}>
        <strong>{families.now}</strong> familles avec nous, <strong>{families.before}</strong> déjà venues.{" "}
        {families.withAddress ? `${families.withAddress} ont donné leur adresse ; ` : "Aucune n'a donné son adresse postale ; "}
        la carte les place par ville.
      </p>
      <p className="lc-key">
        <i data-k="now" /> avec nous <i data-k="before" /> déjà venues
      </p>
      <FamilyMap cities={families.cities} selected={city} onSelect={setCity} />
      <div className="lc-chips" role="group" aria-label="Ville">
        {families.cities.map((c) => (
          <button key={c.city} type="button" aria-pressed={city === c.city} onClick={() => setCity(city === c.city ? null : c.city)}>
            {c.city} <b>{c.families.length}</b>
          </button>
        ))}
        {families.noCity.length ? (
          <button type="button" aria-pressed={city === ""} onClick={() => setCity(city === "" ? null : "")}>
            Ville inconnue <b>{families.noCity.length}</b>
          </button>
        ) : null}
      </div>
      {unplaced.length ? <small>Pas sur la carte, nom de ville pas reconnu : {unplaced.map((c) => c.city).join(", ")}.</small> : null}
      {list.length ? (
        <ul className="lc-girls">
          {list.map((f) => (
            <li key={f.email}>
              <span>
                <strong>{f.parent || f.email}</strong>
                <small>{f.children.map((c) => c.name).join(", ") || "Enfant pas nommée"}</small>
                <small>{f.address || "Adresse pas donnée"}</small>
              </span>
              <small>{BOOK_STATUS[f.status]}</small>
            </li>
          ))}
        </ul>
      ) : null}
      <Link className="admin-btn-ghost sl-add" href="/admin/relances/carnet">
        Ouvrir le carnet des familles
      </Link>
    </div>
  );
}

export const CLIENTS_CSS = `
.admin-shell .lc { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .lc small { color: var(--adm-text-3); font-size: 0.8rem; }
.admin-shell .lc-seg, .admin-shell .lc-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.admin-shell .lc-seg button, .admin-shell .lc-chips button { min-height: 44px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--adm-border); background: var(--adm-surface); color: var(--adm-text-2); font: inherit; font-size: 0.85rem; cursor: pointer; }
.admin-shell .lc-seg button[aria-pressed="true"], .admin-shell .lc-chips button[aria-pressed="true"] { border-color: var(--adm-accent); color: var(--adm-accent); font-weight: 600; }
.admin-shell .lc-chips b { font-weight: 500; color: var(--adm-text-3); font-variant-numeric: tabular-nums; }
.admin-shell .lc-cols { display: grid; gap: 8px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.admin-shell .lc-cols button { display: grid; gap: 2px; padding: 12px; text-align: left; border: 1px solid var(--adm-line); border-top: 3px solid var(--adm-border); border-radius: 10px; background: var(--adm-surface); color: var(--adm-text-2); font: inherit; font-size: 0.85rem; cursor: pointer; }
.admin-shell .lc-cols b { font-size: 1.6rem; font-weight: 600; color: var(--adm-text); font-variant-numeric: tabular-nums; line-height: 1.2; }
.admin-shell .lc-cols button[data-b="sure"] { border-top-color: var(--adm-good); }
.admin-shell .lc-cols button[data-b="probable"] { border-top-color: var(--adm-warn); }
.admin-shell .lc-cols button[data-b="non"] { border-top-color: var(--adm-bad); }
.admin-shell .lc-cols button[aria-pressed="true"] { box-shadow: 0 0 0 1px var(--adm-accent); border-left-color: var(--adm-accent); border-right-color: var(--adm-accent); border-bottom-color: var(--adm-accent); }
.admin-shell .lc-girls { list-style: none; margin: 0; padding: 0; max-height: 460px; overflow-y: auto; }
.admin-shell .lc-girls li { display: flex; justify-content: space-between; gap: 12px; align-items: center; padding: 8px 2px; border-top: 1px solid var(--adm-line); }
.admin-shell .lc-girls li > span { display: grid; gap: 1px; min-width: 0; }
.admin-shell .lc-girls select { width: 168px; min-height: 44px; flex-shrink: 0; }
.admin-shell .lc-key { display: flex; gap: 6px; align-items: center; margin: 0; font-size: 0.82rem; color: var(--adm-text-2); }
.admin-shell .lc-key i { width: 12px; height: 12px; border-radius: 3px; }
.admin-shell .lc-key i + i, .admin-shell .lc-key i[data-k="before"] { margin-left: 10px; }
.admin-shell .lc-key i[data-k="now"] { background: #6d28d9; }
.admin-shell .lc-key i[data-k="before"] { background: #64748b; }
.fmap { position: relative; isolation: isolate; height: 380px; border: 1px solid var(--adm-line); border-radius: 10px; overflow: hidden; }
.fmap-pin { display: inline-flex; gap: 2px; padding: 2px; border-radius: 999px; background: #fff; box-shadow: 0 1px 5px rgba(0, 0, 0, 0.35); }
.fmap-pin.is-on { outline: 3px solid #6d28d9; outline-offset: 2px; }
.fmap-pin b { min-width: 24px; height: 24px; padding: 0 6px; box-sizing: border-box; display: grid; place-items: center; border-radius: 999px; color: #fff; font: 700 12px/1 Inter, system-ui, sans-serif; }
.fmap-pin b[data-k="now"] { background: #6d28d9; }
.fmap-pin b[data-k="before"] { background: #64748b; }
@media (max-width: 640px) { .admin-shell .lc-cols { grid-template-columns: 1fr 1fr; } .admin-shell .lc-girls select { width: 140px; } .fmap { height: 300px; } }
`;
