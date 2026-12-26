"use client";

import { BedDouble, Copy, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { TournamentStay } from "@/components/tournament-stay";
import { safeFetch } from "@/lib/admin-post";
import { COMING_LABEL, MAX_LINKS, comingOf, hotelBoard, hotelListText, MAX_PEOPLE, readStay, type HotelFamily, type HotelRow, type Stay, type TournamentHotel } from "@/lib/tournament-hotel";
import { money } from "@/lib/tournaments-core";

/** L'hôtel d'un tournoi (JP, 22 déc. 2026) : Christine y note l'hôtel, son prix et les liens de réservation, voit combien
 *  de chambres il faut, qui a réservé et qui ne vient pas. Les familles avec hôtel voient le prix dans leur page. */

const label: React.CSSProperties = { display: "grid", gap: 4, fontSize: "0.85rem", color: "var(--adm-text-2)", minWidth: 0 };
const grid: React.CSSProperties = { display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))" };
const s = (n: number) => (n > 1 ? "s" : "");

async function post(body: Record<string, unknown>) {
  const res = await safeFetch("/api/admin/tournois", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const data = await res?.json().catch(() => null);
  if (!res?.ok) throw new Error(data?.error ?? "Erreur : rien n'est enregistré.");
}

export function TournamentHotelBoard({ slug, hotel, rows, title, when }: { slug: string; hotel: TournamentHotel; rows: HotelRow[]; title: string; when: string }) {
  const router = useRouter();
  const [f, setF] = useState({ ...hotel, price: hotel.nightCents ? String(hotel.nightCents / 100).replace(".", ",") : "", links: hotel.links.length ? hotel.links : [{ label: "", url: "" }] });
  const [open, setOpen] = useState(!hotel.name);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const board = useMemo(() => hotelBoard(rows, hotel.nightCents), [rows, hotel.nightCents]);

  const run = async (body: Record<string, unknown>, text: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await post({ slug, ...body });
      setMsg({ ok: true, text });
      router.refresh();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { price, ...rest } = f;
    const value = Number(price.replace(/\s|\$/g, "").replace(",", "."));
    if (price.trim() && !(value > 0)) return setMsg({ ok: false, text: "Le prix doit être un montant, par exemple 250." });
    if (await run({ action: "hotel", hotel: { ...rest, nightCents: price.trim() ? Math.round(value * 100) : null } }, f.visible && f.name.trim() ? "Enregistré. Les familles avec hôtel le voient dans leur page." : "Enregistré. Les familles ne le voient pas encore.")) setOpen(false);
  };

  const setStay = (fam: HotelFamily, patch: Partial<Stay>) => run({ action: "chambre", ids: fam.ids, stay: { ...fam.stay, ...patch } }, "Enregistré.");
  const setStaff = (patch: Partial<TournamentHotel["staff"]>) => {
    const staff = { ...hotel.staff, ...patch };
    setF({ ...f, staff });
    return run({ action: "hotel", hotel: { ...hotel, staff } }, "Enregistré.");
  };
  const people = (name: string, value: number | null, set: (n: number | null) => void) => (
    <select className="admin-input" aria-label={`Personnes pour ${name}`} value={value ?? ""} disabled={busy} onChange={(e) => set(e.target.value ? Number(e.target.value) : null)} style={{ width: "auto", ...(value ? {} : { borderColor: "var(--adm-warn)" }) }}>
      <option value="">Personnes ?</option>
      {Array.from({ length: MAX_PEOPLE }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} personne{s(n)}</option>)}
    </select>
  );
  const setLodging = (ids: string[], lodging: "hotel" | "sans_hotel") => run({ action: "chambre", ids, lodging }, "Enregistré.");
  const setLink = (i: number, patch: Partial<{ label: string; url: string }>) => setF({ ...f, links: f.links.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const shown = hotel.visible && !!hotel.name;

  return (
    <section id="hotel" className="mda-card" style={{ display: "grid", gap: 16, scrollMarginTop: 80 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h2 className="mda-h2" style={{ display: "flex", alignItems: "center", gap: 8 }}><BedDouble size={18} aria-hidden /> {hotel.name || "Hôtel à noter"}</h2>
          <p className="mda-sub" style={{ margin: "4px 0 0" }}>
            {hotel.nightCents ? `${money(hotel.nightCents)} la nuit par chambre, taxes comprises` : "Prix à noter"}
            {hotel.included ? ` · ${hotel.included}` : ""}
            {hotel.links.length ? ` · ${hotel.links.length} lien${s(hotel.links.length)} de réservation` : " · aucun lien de réservation"}
          </p>
          <span className="mda-pill" data-tone={shown ? "good" : "warn"}>{shown ? "Les familles avec hôtel le voient" : "Pas encore visible par les familles"}</span>
        </div>
        {open ? null : <button type="button" className="admin-btn-ghost" onClick={() => setOpen(true)}>Modifier l&apos;hôtel</button>}
      </div>

      {open ? (
        <form onSubmit={save} style={{ display: "grid", gap: 12 }}>
          <div style={grid}>
            <label style={label}>Nom de l&apos;hôtel<input className="admin-input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            <label style={label}>Prix d&apos;une nuit, taxes comprises ($)<input className="admin-input" inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
            <label style={label}>Réserver avant le<input className="admin-input" type="date" value={f.bookBy ?? ""} onChange={(e) => setF({ ...f, bookBy: e.target.value || null })} /></label>
            <label style={label}>Adresse<input className="admin-input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
            <label style={label}>Téléphone<input className="admin-input" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
            <label style={label}>Code du groupe<input className="admin-input" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></label>
            <label style={label}>Ce qui est inclus<input className="admin-input" value={f.included} onChange={(e) => setF({ ...f, included: e.target.value })} /></label>
          </div>
          <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 8 }}>
            <legend style={{ fontSize: "0.85rem", color: "var(--adm-text-2)", padding: 0, marginBottom: 6 }}>Liens de réservation</legend>
            {f.links.map((l, i) => (
              <div key={i} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input className="admin-input" aria-label={`Nom du lien ${i + 1}`} placeholder="Ex. 1 nuit" value={l.label} onChange={(e) => setLink(i, { label: e.target.value })} style={{ flex: "1 1 120px", minWidth: 0 }} />
                <input className="admin-input" aria-label={`Adresse du lien ${i + 1}`} placeholder="Colle le lien de l'hôtel" value={l.url} onChange={(e) => setLink(i, { url: e.target.value })} style={{ flex: "3 1 200px", minWidth: 0 }} />
                <button type="button" className="admin-btn-ghost" aria-label={`Enlever le lien ${i + 1}`} onClick={() => setF({ ...f, links: f.links.filter((_, j) => j !== i) })}><X size={14} aria-hidden /></button>
              </div>
            ))}
            {f.links.length < MAX_LINKS ? <div><button type="button" className="admin-btn-ghost" onClick={() => setF({ ...f, links: [...f.links, { label: "", url: "" }] })} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Plus size={14} aria-hidden /> Ajouter un lien</button></div> : null}
          </fieldset>
          <label style={label}>Mot pour les familles (facultatif)<textarea className="admin-input" rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "0.9rem" }}><input type="checkbox" checked={f.visible} onChange={(e) => setF({ ...f, visible: e.target.checked })} /> Montrer l&apos;hôtel, le prix et les liens aux familles qui prennent l&apos;hôtel</label>
          <div><button type="submit" className="admin-btn-primary" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer l'hôtel"}</button></div>
        </form>
      ) : null}

      {msg ? <p role="status" style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>{msg.text}</p> : null}

      <TournamentStay title={title} when={when} hotel={hotel} rows={rows} />

      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 14px", alignItems: "center" }}>
        <strong style={{ flex: "1 1 200px" }}>Chambre de l&apos;académie : {hotel.staff.label}<span className="mda-sub" style={{ display: "block", fontWeight: 400 }}>Aucun autre entraîneur à loger.</span></strong>
        <select className="admin-input" aria-label="Chambres de l'académie" value={hotel.staff.rooms} disabled={busy} onChange={(e) => setStaff({ rooms: Number(e.target.value) })} style={{ width: "auto" }}>
          <option value={0}>Aucune ici</option>
          {[1, 2, 3].map((n) => <option key={n} value={n}>{n} chambre{s(n)}</option>)}
        </select>
        {hotel.staff.rooms ? (
          <>
            <select className="admin-input" aria-label="Nuits de l'académie" value={hotel.staff.nights} disabled={busy} onChange={(e) => setStaff({ nights: Number(e.target.value) })} style={{ width: "auto" }}>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} nuit{s(n)}</option>)}
            </select>
            <label style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: "0.88rem", minHeight: 44 }}><input type="checkbox" checked={hotel.staff.booked} disabled={busy} onChange={(e) => setStaff({ booked: e.target.checked })} /> Réservée</label>
          </>
        ) : null}
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
          <h3 style={{ margin: 0, fontSize: "0.95rem" }}>Viennent avec hôtel · {board.families.length} famille{s(board.families.length)}</h3>
          <button type="button" className="admin-btn-ghost" disabled={!board.confirmedRooms && !hotel.staff.rooms} onClick={() => navigator.clipboard?.writeText(hotelListText(board, hotel.staff)).then(() => setMsg({ ok: true, text: "Liste copiée : noms des parents, chambres et nuits (places payées)." }), () => setMsg({ ok: false, text: "La copie n'a pas marché." }))} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Copy size={14} aria-hidden /> Copier la liste pour l&apos;hôtel
          </button>
        </div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {board.families.map((fam) => (
            <li key={fam.key} style={{ display: "flex", flexWrap: "wrap", gap: "8px 14px", alignItems: "center", padding: "10px 0", borderTop: "1px solid var(--adm-line)" }}>
              <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                <strong>{fam.girls.join(" et ")}</strong>
                <span style={{ display: "block", fontSize: "0.8rem", color: "var(--adm-text-3)" }}>{fam.parentName || fam.parentEmail}</span>
                {fam.confirmed ? null : <span style={{ display: "block", fontSize: "0.8rem", color: "var(--adm-warn)" }}>{COMING_LABEL[fam.coming]}</span>}
              </div>
              {people(fam.girls[0], fam.stay.people, (n) => setStay(fam, { people: n }))}
              <select className="admin-input" aria-label={`Chambres pour ${fam.girls[0]}`} value={fam.stay.rooms} disabled={busy} onChange={(e) => setStay(fam, { rooms: Number(e.target.value) })} style={{ width: "auto" }}>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} chambre{s(n)}</option>)}
              </select>
              <select className="admin-input" aria-label={`Nuits pour ${fam.girls[0]}`} value={fam.stay.nights} disabled={busy} onChange={(e) => setStay(fam, { nights: Number(e.target.value) })} style={{ width: "auto" }}>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} nuit{s(n)}</option>)}
              </select>
              <span className="mda-tnum" style={{ minWidth: 64, textAlign: "right" }}>{fam.totalCents == null ? "—" : money(fam.totalCents)}</span>
              <label style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: "0.88rem" }}><input type="checkbox" checked={fam.stay.booked} disabled={busy} onChange={(e) => setStay(fam, { booked: e.target.checked })} /> Réservée</label>
              <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => setLodging(fam.ids, "sans_hotel")}>Sans hôtel</button>
            </li>
          ))}
        </ul>
        <p className="mda-sub" style={{ margin: "8px 0 0" }}>Au départ : une chambre et une nuit par famille, à changer selon ce qu&apos;elle te dit. « Personnes » : tout le monde qui vient, la joueuse comprise. Chaque famille paie l&apos;hôtel elle-même.</p>
      </div>

      <div style={grid}>
        <People title="Viennent sans hôtel" rows={board.noHotel} action={(r) => <>{people(r.girl, readStay(r.stay).people, (n) => run({ action: "chambre", ids: [r.id!], stay: { ...readStay(r.stay), people: n } }, "Enregistré."))} <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => setLodging([r.id!], "hotel")}>Avec hôtel</button></>} />
        <People title="Pas encore sûr" rows={board.unsure} detail />
        <People title="Ne viennent pas" rows={board.notComing} />
      </div>
    </section>
  );
}

function People({ title, rows, detail, action }: { title: string; rows: HotelRow[]; detail?: boolean; action?: (r: HotelRow) => React.ReactNode }) {
  return (
    <div>
      <h3 style={{ margin: "0 0 6px", fontSize: "0.95rem" }}>{title} · {rows.length}</h3>
      {rows.length ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6, fontSize: "0.9rem" }}>
          {rows.map((r) => (
            <li key={r.id ?? r.girl}>
              {r.girl}
              {detail ? <span style={{ display: "block", fontSize: "0.8rem", color: "var(--adm-text-3)" }}>{COMING_LABEL[comingOf(r)]}</span> : null} {action?.(r)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mda-sub" style={{ margin: 0 }}>Personne</p>
      )}
    </div>
  );
}
