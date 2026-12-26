"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { postJson } from "@/lib/admin-post";
import { LEVELS, levelOf, unknownCities, type ClubCare, type Staff } from "@/lib/club-care";
import type { CityMarket } from "@/lib/market-map";

const STAFF: { value: string; label: string }[] = [{ value: "", label: "On ne sait pas" }, { value: "benevoles", label: "Surtout des parents bénévoles" }, { value: "coachs", label: "Des coachs" }];

/** La note de chaque club, à changer au doigt : enregistrée dès qu'on touche. */
export function ClubCareList({ care, cities, onCare }: { care: ClubCare[]; cities: CityMarket[]; onCare: (c: ClubCare[]) => void }) {
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [name, setName] = useState("");
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const send = (club: ClubCare, remove = false) => {
    const before = care;
    const exists = care.some((c) => c.club === club.club);
    // La ligne ne saute pas ailleurs pendant qu'on la change : l'ordre est refait à la prochaine ouverture.
    onCare(remove ? care.filter((c) => c.club !== club.club) : exists ? care.map((c) => (c.club === club.club ? club : c)) : [club, ...care]);
    const sent = queue.current.then(() => postJson("/api/admin/marche", { action: remove ? "enlever" : "club", club }));
    queue.current = sent.catch(() => null);
    sent.then(() => setStatus({ ok: true, text: `${club.club} : enregistré.` }), (e) => {
      onCare(before);
      setStatus({ ok: false, text: e instanceof Error ? e.message : "Pas enregistré. Réessaie." });
    });
  };
  const add = () => {
    const club = name.replace(/\s+/g, " ").trim();
    if (!club) return;
    if (care.some((c) => c.club.toLowerCase() === club.toLowerCase())) return setStatus({ ok: false, text: "Ce club est déjà dans la liste." });
    setName("");
    send({ club, note: null, staff: null, words: "", cities: [] });
  };
  return (
    <section className="mda-card" id="clubs">
      <h2 className="mda-h2">Les filles y sont bien servies ?</h2>
      <p className="mda-sub">Ton avis sur chaque club, pour ses équipes de filles. 0 : très mal servies. 10 : très bien servies. Interne seulement.</p>
      <p role="status" aria-live="polite" style={{ color: status?.ok === false ? "var(--adm-bad)" : "var(--adm-good)", minHeight: "1.5em" }}>{status?.text}</p>
      <ul className="mm-clubs">
        {care.map((c) => {
          const bad = unknownCities(c.cities, cities);
          return (
            <li key={c.club}>
              <div className="mm-club">
                <span className="mm-note" style={{ background: LEVELS[levelOf(c.note)].color }}>{c.note ?? "?"}<small> /10</small></span>
                <strong>{c.club}</strong>
                <button type="button" className="mm-del" aria-label={`Enlever ${c.club}`} onClick={() => window.confirm(`Enlever ${c.club} de la liste ?`) && send(c, true)}><Trash2 size={18} aria-hidden /></button>
              </div>
              <div className="mm-scale" role="group" aria-label={`Note de ${c.club}`}>{Array.from({ length: 11 }, (_, n) => <button key={n} type="button" aria-pressed={c.note === n} onClick={() => send({ ...c, note: c.note === n ? null : n })}>{n}</button>)}</div>
              <div className="mm-fields">
                <label>Qui entraîne<select className="admin-input" value={c.staff ?? ""} onChange={(e) => send({ ...c, staff: (e.target.value || null) as Staff })}>{STAFF.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
                <label>Ses villes, séparées par des virgules<input key={c.cities.join()} className="admin-input" defaultValue={c.cities.join(", ")} onBlur={(e) => { const next = e.target.value.split(",").map((x) => x.trim()).filter(Boolean); if (next.join() !== c.cities.join()) send({ ...c, cities: next }); }} /></label>
                <label>Ce que tu en sais<input key={c.words} className="admin-input" maxLength={200} defaultValue={c.words} onBlur={(e) => { const next = e.target.value.trim(); if (next !== c.words) send({ ...c, words: next }); }} /></label>
              </div>
              {bad.length ? <p style={{ color: "var(--adm-warn)" }}>Ville pas trouvée sur la carte : {bad.join(", ")}.</p> : null}
            </li>
          );
        })}
      </ul>
      <form className="mm-row" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input className="admin-input" aria-label="Nom du club à ajouter" placeholder="Nom du club" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} style={{ flex: "1 1 220px", minHeight: 44 }} />
        <button className="mm-chip"><Plus size={16} aria-hidden /> Ajouter un club</button>
      </form>
    </section>
  );
}
