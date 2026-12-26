"use client";

import { useRef, useState } from "react";

import { postJson } from "@/lib/admin-post";
import { CLUBS, DAYS, freeByDay, groupByClub, NO_CLUB, type ClubGirl, type ClubTeam, type DayUse, type TeamWeek } from "@/lib/player-clubs";

const EMPTY: TeamWeek = { days: DAYS.map(() => null), note: "" };
const NEXT: Record<string, DayUse | null> = { libre: "pratique", pratique: "match", match: null };
const s = (n: number) => (n > 1 ? "s" : "");

/** D'où viennent nos filles : qui joue où, et quels soirs son club la prend. */
export function PlayerClubs({ firstGirls, firstWeeks }: { firstGirls: ClubGirl[]; firstWeeks: Record<string, TeamWeek> }) {
  const [girls, setGirls] = useState(firstGirls);
  const [weeks, setWeeks] = useState(firstWeeks);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  // Un envoi à la fois : des touches rapides arrivent dans le bon ordre.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const { clubs, missing } = groupByClub(girls);
  const days = freeByDay(girls, weeks);
  const known = girls.length - days[0].unknown;
  const names = [...new Set([...CLUBS, ...girls.flatMap((g) => (g.club && g.club !== NO_CLUB ? [g.club] : []))])];
  const q = query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const found = q ? girls.filter((g) => `${g.name} ${g.city ?? ""} ${g.club ?? ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(q)) : [];

  async function saveClub(g: ClubGirl, value: string) {
    const club = value === "autre" ? window.prompt(`Le club de ${g.name} :`)?.trim() : value;
    if (club === undefined) return;
    const before = g.club;
    const put = (c: string | null) => setGirls((l) => l.map((x) => (x.playerId === g.playerId ? { ...x, club: c } : x)));
    put(club || null);
    try {
      const r = await postJson("/api/admin/clubs-joueuses", { action: "club", playerId: g.playerId, club });
      put(r.club);
      setStatus({ ok: true, text: `${g.name} : ${r.club ?? "club enlevé"}. Enregistré.` });
    } catch (e) {
      put(before);
      setStatus({ ok: false, text: e instanceof Error ? e.message : "Pas enregistré." });
    }
  }
  async function saveWeek(key: string, week: TeamWeek) {
    const before = weeks[key];
    setWeeks((w) => ({ ...w, [key]: week }));
    try {
      const sent = queue.current.then(() => postJson("/api/admin/clubs-joueuses", { action: "semaine", key, week }));
      queue.current = sent.catch(() => null);
      await sent;
      setStatus({ ok: true, text: "Soirs du club enregistrés." });
    } catch (e) {
      setWeeks((w) => ({ ...w, [key]: before ?? EMPTY }));
      setStatus({ ok: false, text: e instanceof Error ? e.message : "Pas enregistré." });
    }
  }

  const row = (g: ClubGirl) => (
    <li key={g.playerId} style={{ display: "flex", gap: "8px 12px", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", padding: "8px 0", borderTop: "1px solid var(--adm-line)" }}>
      <span style={{ flex: "1 1 200px", minWidth: 0, color: "var(--adm-text)" }}>
        <strong>{g.name}</strong>
        <span style={{ display: "block", fontSize: "0.85rem", color: "var(--adm-text-2)" }}>{[g.year ?? "année à compléter", g.city, ...g.groups].filter(Boolean).join(" · ")}</span>
      </span>
      <select className="admin-input" aria-label={`Club de ${g.name}`} value={g.club ?? ""} onChange={(e) => saveClub(g, e.target.value)} style={{ flex: "1 1 200px", maxWidth: 320, minHeight: 44, fontSize: "1rem" }}>
        <option value="">À compléter</option>
        {names.map((c) => <option key={c} value={c}>{c}</option>)}
        <option value={NO_CLUB}>Aucun club</option>
        <option value="autre">Autre club…</option>
      </select>
    </li>
  );
  const team = (club: string, t: ClubTeam) => {
    const w = weeks[t.key] ?? EMPTY;
    return (
      <div key={t.key} style={{ display: "grid", gap: 8, paddingTop: 14, gridTemplateColumns: "minmax(0, 1fr)" }}>
        <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 600, color: "var(--adm-text)" }}>{t.year ? `Nées en ${t.year}` : "Année à compléter"} : {t.girls.length} fille{s(t.girls.length)}</h3>
        {club !== NO_CLUB ? (
          <div role="group" aria-label={`Soirs de ${club} ${t.year ?? ""}`} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(84px, 1fr))", gap: 6 }}>
            {DAYS.map((d, i) => {
              const use = w.days[i];
              return (
                <button key={d} type="button" aria-label={`${d} : ${use ?? "libre"}`} onClick={() => saveWeek(t.key, { ...w, days: w.days.map((x, n) => (n === i ? NEXT[x ?? "libre"] : x)) })}
                  style={{ minHeight: 48, borderRadius: 8, border: `1px solid ${use ? "var(--adm-accent)" : "var(--adm-line)"}`, background: use ? "var(--adm-accent-soft)" : "var(--adm-surface)", color: "var(--adm-text)", cursor: "pointer", fontSize: "0.85rem", lineHeight: 1.25 }}>
                  {d}
                  <strong style={{ display: "block", color: use ? "var(--adm-accent)" : "var(--adm-text-3)", fontWeight: use ? 600 : 400 }}>{use === "pratique" ? "Pratique" : use === "match" ? "Match" : "—"}</strong>
                </button>
              );
            })}
          </div>
        ) : null}
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{t.girls.map(row)}</ul>
      </div>
    );
  };

  return (
    <div style={{ display: "grid", gap: 16, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <header>
        <p className="mda-eyebrow">Saison · pour bâtir l&apos;horaire</p>
        <h1 className="mda-h1">D&apos;où viennent nos {girls.length} filles</h1>
        <p className="mda-lead">{missing.length ? `${missing.length} fille${s(missing.length)} sans club noté : à compléter en premier.` : "Chaque fille a son club. Une nouvelle inscrite apparaît ici, à compléter."}</p>
      </header>

      <section className="mda-card" aria-label="Filles par club">
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
          {clubs.map((c) => (
            <li key={c.club} style={{ display: "grid", gridTemplateColumns: "minmax(0, 9.5rem) minmax(0, 1fr) 2rem", gap: 10, alignItems: "center" }}>
              <a href={`#club-${encodeURIComponent(c.club)}`} style={{ color: "var(--adm-text)", overflowWrap: "anywhere" }}>{c.club === NO_CLUB ? "Aucun club" : c.club}</a>
              <span aria-hidden style={{ height: 10, borderRadius: 5, background: "var(--adm-surface-2)" }}>
                <span style={{ display: "block", height: "100%", borderRadius: 5, width: `${Math.max(2, (c.count / clubs.reduce((m, x) => Math.max(m, x.count), 1)) * 100)}%`, background: "var(--adm-accent)" }} />
              </span>
              <strong style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", color: "var(--adm-text)" }}>{c.count}</strong>
            </li>
          ))}
        </ul>
      </section>

      <section className="mda-card">
        <h2 className="mda-h2" style={{ marginTop: 0 }}>Quels soirs sont libres</h2>
        <p className="mda-muted" style={{ marginTop: 0 }}>{known ? `D'après les soirs notés pour ${known} filles sur ${girls.length}.` : "Touche les soirs de chaque équipe plus bas : une fois = pratique, deux fois = match."}</p>
        {known ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(100px, 1fr))", gap: 8 }}>
            {days.map((d) => (
              <div key={d.day} style={{ border: "1px solid var(--adm-line)", borderRadius: 10, padding: 10 }}>
                <span style={{ color: "var(--adm-text-2)", fontSize: "0.85rem" }}>{d.day}</span>
                <strong style={{ display: "block", fontSize: "1.5rem", color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{d.free}</strong>
                <span style={{ fontSize: "0.8rem", color: "var(--adm-text-2)" }}>libres, {d.busy} prise{s(d.busy)}</span>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <label style={{ display: "grid", gap: 4 }}>
        Chercher une fille, une ville ou un club
        <input className="admin-input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} style={{ minHeight: 44, fontSize: "1rem" }} />
      </label>
      <p role="status" aria-live="polite" style={{ margin: 0, minHeight: "1.4em", color: status?.ok === false ? "var(--adm-bad)" : "var(--adm-good)" }}>{status?.text}</p>

      {q ? (
        <section className="mda-card"><h2 className="mda-h2" style={{ marginTop: 0 }}>{found.length} résultat{s(found.length)}</h2><ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{found.map(row)}</ul></section>
      ) : (
        <>
          {missing.length ? <section className="mda-card"><h2 className="mda-h2" style={{ marginTop: 0 }}>À compléter ({missing.length})</h2><ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{missing.map(row)}</ul></section> : null}
          {clubs.map((c) => (
            <section key={c.club} id={`club-${encodeURIComponent(c.club)}`} className="mda-card" style={{ scrollMarginTop: 90 }}>
              <h2 className="mda-h2" style={{ margin: 0 }}>{c.club === NO_CLUB ? "Aucun club" : c.club} ({c.count})</h2>
              {c.teams.map((t) => team(c.club, t))}
            </section>
          ))}
        </>
      )}
    </div>
  );
}
