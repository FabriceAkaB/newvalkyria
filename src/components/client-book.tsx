"use client";

import { Copy } from "lucide-react";
import { useMemo, useState } from "react";

import { BOOK_STATUS, filterBook, type BookFamily, type BookStatus } from "@/lib/client-book";

/** Carnet des familles : on filtre par année, garçon ou fille, statut ; on copie les courriels ou le message prêt. Rien ne
 *  part d'ici tout seul. */
export function ClientBook({ families, season }: { families: BookFamily[]; season: string }) {
  const [q, setQ] = useState("");
  const [year, setYear] = useState("");
  const [gender, setGender] = useState("");
  const [status, setStatus] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const years = useMemo(() => [...new Set(families.flatMap((f) => f.children.map((c) => c.year)).filter((y): y is number => y !== null))].sort((a, b) => b - a), [families]);
  const shown = useMemo(() => filterBook(families, { q, year: year ? Number(year) : null, gender: gender || null, status: status || null }), [families, q, year, gender, status]);
  const who = gender === "garcon" ? "votre garçon" : "votre fille";
  const message = `Bonjour,\n\nNous préparons ${season} chez New Valkyria${year ? `, avec des places pour les ${gender === "garcon" ? "garçons" : "filles"} de ${year}` : ""}. Comme ${who} nous connaît déjà, nous voulions vous l'annoncer avant tout le monde.\n\nEst-ce que ça l'intéresserait ? Répondez simplement à ce message et nous vous réservons les détails en premier.\n\nL'équipe New Valkyria`;
  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMsg(done);
    } catch {
      setMsg("Copie impossible dans ce navigateur.");
    }
  };
  const field = { minHeight: 44, fontSize: "1rem" } as const;
  return (
    <div style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))" }}>
        <input className="admin-input" type="search" aria-label="Chercher" placeholder="Parent, enfant ou courriel" style={field} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="admin-input" aria-label="Année de naissance" style={field} value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">Toutes les années</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <select className="admin-input" aria-label="Fille ou garçon" style={field} value={gender} onChange={(e) => setGender(e.target.value)}>
          <option value="">Filles et garçons</option>
          <option value="fille">Filles</option>
          <option value="garcon">Garçons</option>
        </select>
        <select className="admin-input" aria-label="Statut" style={field} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Tous les statuts</option>
          {(Object.keys(BOOK_STATUS) as BookStatus[]).map((s) => (
            <option key={s} value={s}>{BOOK_STATUS[s]}</option>
          ))}
        </select>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <strong>{shown.length} famille{shown.length > 1 ? "s" : ""}</strong>
        <button type="button" className="admin-btn-ghost" style={{ minHeight: 44, display: "inline-flex", gap: 6, alignItems: "center" }} disabled={!shown.length} onClick={() => copy(shown.map((f) => f.email).join(", "), `${shown.length} courriels copiés : colle-les en copie cachée (Cci).`)}>
          <Copy size={16} aria-hidden /> Copier les courriels
        </button>
        <button type="button" className="admin-btn-ghost" style={{ minHeight: 44, display: "inline-flex", gap: 6, alignItems: "center" }} onClick={() => copy(message, "Message copié.")}>
          <Copy size={16} aria-hidden /> Copier le message
        </button>
        {msg ? <span role="status" className="mda-muted">{msg}</span> : null}
      </div>
      <div className="mda-card-flush">
        <div className="mda-scroll">
          <table className="mda-table" style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th>Famille</th>
                <th>Enfants</th>
                <th>Passages</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, 300).map((f) => (
                <tr key={f.email}>
                  <td>
                    <strong>{f.parent || "Parent"}</strong>
                    <span className="mda-muted" style={{ display: "block", fontSize: "0.8rem" }}>{f.email}{f.phone ? ` · ${f.phone}` : ""}</span>
                  </td>
                  <td>{f.children.map((c) => `${c.name}${c.year ? ` (${c.year})` : ""}`).join(", ") || "—"}</td>
                  <td className="mda-muted">{f.seasons.join(", ")}</td>
                  <td><span className="mda-pill" data-tone={f.status === "inscrite" ? "good" : undefined}>{BOOK_STATUS[f.status]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {shown.length > 300 ? <p className="mda-muted" style={{ margin: 0 }}>Les 300 premières : filtre pour voir les autres.</p> : null}
    </div>
  );
}
