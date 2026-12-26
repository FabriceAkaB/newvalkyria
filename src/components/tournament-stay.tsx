"use client";

import { Copy } from "lucide-react";
import { useMemo, useState } from "react";

import { COMING_LABEL, comingOf, hotelBoard, readStay, staySummary, summaryText, type HotelRow, type TournamentHotel } from "@/lib/tournament-hotel";

const s = (n: number) => (n > 1 ? "s" : "");
const cell: React.CSSProperties = { padding: "9px 8px 9px 0", borderTop: "1px solid var(--adm-line)", textAlign: "left", verticalAlign: "top" };

/** Qui vient, qui prend une chambre, qui n'en prend pas (JP, 27 déc. 2026) : la même vue dans l'onglet Tournois et dans la fiche. */
export function TournamentStay({ title, when, hotel, rows }: { title: string; when: string; hotel: TournamentHotel; rows: HotelRow[] }) {
  const board = useMemo(() => hotelBoard(rows, hotel.nightCents), [rows, hotel.nightCents]);
  const sum = staySummary(board, hotel.staff);
  const [copied, setCopied] = useState("");
  const alone = board.noHotel.filter((r) => comingOf(r) === "confirmee");
  const later = [
    ...board.families.filter((f) => !f.confirmed).map((f) => ({ name: f.girls.join(" et "), room: "avec chambre", why: COMING_LABEL[f.coming] })),
    ...board.noHotel.filter((r) => comingOf(r) !== "confirmee").map((r) => ({ name: r.girl, room: "sans chambre", why: COMING_LABEL[comingOf(r)] }))
  ];
  const lines = [
    ...board.families.filter((f) => f.confirmed).map((f) => ({ key: f.key, name: f.girls.join(" et "), parent: f.parentName, room: `Oui, ${f.stay.rooms} chambre${s(f.stay.rooms)}`, yes: true, nights: String(f.stay.nights), people: f.stay.people, booked: f.stay.booked ? "Oui" : "Pas encore" })),
    ...alone.map((r) => ({ key: r.id ?? r.girl, name: r.girl, parent: r.parentName, room: "Non", yes: false, nights: "—", people: readStay(r.stay).people, booked: "—" }))
  ];
  const stats: [string, string][] = [
    [String(sum.girls), `joueuse${s(sum.girls)}, place payée`],
    [String(sum.withRoom), `famille${s(sum.withRoom)} avec chambre`],
    [String(sum.withoutRoom), "sans chambre"],
    [String(sum.rooms), `chambre${s(sum.rooms)} à prévoir${sum.staffRooms ? `, dont ${sum.staffRooms} pour ${hotel.staff.label}` : ""}`],
    [sum.people ? String(sum.people) : "?", sum.peopleToAsk ? `personnes des familles, ${sum.peopleToAsk} famille${s(sum.peopleToAsk)} à demander` : "personnes des familles"]
  ];
  return (
    <div style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
        {stats.map(([n, l]) => <div key={l}><div className="mda-num">{n}</div><div className="mda-label">{l}</div></div>)}
      </div>
      {lines.length ? (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.92rem" }}>
            <thead><tr>{["Joueuse", "Chambre", "Nuits", "Personnes", "Réservée"].map((h) => <th key={h} scope="col" style={{ ...cell, borderTop: 0, fontSize: "0.85rem", color: "var(--adm-text-2)" }}>{h}</th>)}</tr></thead>
            <tbody>
              {lines.map((x) => (
                <tr key={x.key}>
                  <td style={cell}><strong>{x.name}</strong><span style={{ display: "block", fontSize: "0.85rem", color: "var(--adm-text-2)" }}>{x.parent}</span></td>
                  <td style={{ ...cell, color: x.yes ? "var(--adm-good)" : "var(--adm-text)" }}>{x.room}</td>
                  <td style={cell}>{x.nights}</td>
                  <td style={{ ...cell, color: x.people ? undefined : "var(--adm-warn)" }}>{x.people ?? "À demander"}</td>
                  <td style={cell}>{x.booked}</td>
                </tr>
              ))}
              {sum.staffRooms ? <tr><td style={cell}><strong>{hotel.staff.label}</strong><span style={{ display: "block", fontSize: "0.85rem", color: "var(--adm-text-2)" }}>Académie, aucun autre entraîneur</span></td><td style={{ ...cell, color: "var(--adm-good)" }}>Oui, {hotel.staff.rooms} chambre{s(hotel.staff.rooms)}</td><td style={cell}>{hotel.staff.nights}</td><td style={cell}>1</td><td style={cell}>{hotel.staff.booked ? "Oui" : "Pas encore"}</td></tr> : null}
            </tbody>
          </table>
        </div>
      ) : <p style={{ margin: 0 }}>Aucune place payée pour l&apos;instant.</p>}
      {later.length ? <p style={{ margin: 0 }}><strong>Disponibles, place pas encore payée ({later.length}) :</strong> {later.map((x) => `${x.name} (${x.room})`).join(", ")}.</p> : null}
      {board.unsure.length ? <p style={{ margin: 0 }}><strong>Pas encore sûr ({board.unsure.length}) :</strong> {board.unsure.map((r) => r.girl).join(", ")}.</p> : null}
      {board.notComing.length ? <p style={{ margin: 0, color: "var(--adm-text-2)" }}><strong>Ne viennent pas ({board.notComing.length}) :</strong> {board.notComing.map((r) => r.girl).join(", ")}.</p> : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <button type="button" className="admin-btn-ghost" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => navigator.clipboard.writeText(summaryText(title, when, board, hotel.staff)).then(() => setCopied("Résumé copié : colle-le dans ton message."), () => setCopied("La copie n'a pas marché."))}><Copy size={15} aria-hidden /> Copier le résumé</button>
        <span role="status" aria-live="polite">{copied}</span>
      </div>
    </div>
  );
}
