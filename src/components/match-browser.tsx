"use client";

import Link from "next/link";
import { ExternalLink, Play, Search, VideoOff } from "lucide-react";
import { useMemo, useState } from "react";

import { MatchBubbles } from "@/components/match-bubbles";
import { matchesFilter, teamsOf, type BrowserMatch } from "@/lib/match-browser";
import { OUTCOME_LABEL, OUTCOME_TONE } from "@/lib/match-results-core";

const dayText = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
const chip: React.CSSProperties = { minHeight: 40, display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" };

function VideoTag({ m }: { m: BrowserMatch }) {
  if (m.video === "oui" && m.videoHref) {
    const inner = (
      <>
        <Play size={15} aria-hidden /> Voir la vidéo {m.videoOutside ? <ExternalLink size={13} aria-hidden /> : null}
      </>
    );
    return m.videoOutside ? (
      <a href={m.videoHref} target="_blank" rel="noopener noreferrer" className="admin-btn-ghost" style={{ ...chip, textDecoration: "none" }}>{inner}</a>
    ) : (
      <Link href={m.videoHref} className="admin-btn-ghost" style={{ ...chip, textDecoration: "none" }}>{inner}</Link>
    );
  }
  if (m.video === "oui") return <span className="mda-pill" data-tone="good">Filmé</span>;
  if (m.video === "preparation") return <span className="mda-pill" data-tone="warn">Vidéo en préparation</span>;
  if (m.video === "a-venir") return null;
  return (
    <span className="mda-pill" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <VideoOff size={13} aria-hidden /> {m.video === "jamais" ? "Jamais filmé (garçons)" : "Pas de vidéo"}
    </span>
  );
}

function Row({ m }: { m: BrowserMatch }) {
  const main = (
    <>
      <MatchBubbles opponent={m.opponent} logo={m.logo} ourName={m.ourName} size={44} />
      <span style={{ flex: "1 1 180px", minWidth: 0, display: "grid", gap: 2 }}>
        <span style={{ fontWeight: 600, color: "var(--adm-text)", overflowWrap: "anywhere" }}>
          {m.team} contre {m.opponent ?? "adversaire à confirmer"}
        </span>
        <span className="mda-sub" style={{ margin: 0 }}>
          {dayText(m.date)}
          {m.time ? `, ${m.time}` : ""}
          {m.place ? ` · ${m.place}` : ""}
        </span>
        {m.missing.length ? <span style={{ fontSize: "0.8rem", color: "var(--adm-warn)" }}>Manque : {m.missing.join(", ")}</span> : null}
      </span>
      {m.scoreUs !== null ? <span className="mda-tnum" style={{ fontSize: "1.15rem", fontWeight: 700, color: "var(--adm-text)", whiteSpace: "nowrap" }}>{m.scoreUs} à {m.scoreThem}</span> : null}
    </>
  );
  return (
    <li style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "12px 20px", borderTop: "1px solid var(--adm-line)" }}>
      {m.href ? <Link href={m.href} style={{ flex: "1 1 260px", minWidth: 0, display: "flex", alignItems: "center", gap: 14, textDecoration: "none", color: "inherit" }}>{main}</Link> : <span style={{ flex: "1 1 260px", minWidth: 0, display: "flex", alignItems: "center", gap: 14 }}>{main}</span>}
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        {m.phase === "annule" ? <span className="mda-pill">Annulé</span> : m.outcome ? <span className="mda-pill" data-tone={OUTCOME_TONE[m.outcome]}>{OUTCOME_LABEL[m.outcome]}</span> : m.phase === "aujourdhui" ? <span className="mda-pill" data-tone="accent">Aujourd&apos;hui</span> : null}
        <VideoTag m={m} />
      </span>
    </li>
  );
}

/** Nos matchs : cherche par équipe, par adversaire ou par date ; chaque match dit s'il est filmé, avec le lien direct
 *  vers sa vidéo (admin et espace du consultant). */
export function MatchBrowser({ matches, emptyPlayed }: { matches: BrowserMatch[]; emptyPlayed?: React.ReactNode }) {
  const [team, setTeam] = useState<string | null>(null);
  const [video, setVideo] = useState<"tous" | "avec" | "sans">("tous");
  const [query, setQuery] = useState("");
  const teams = useMemo(() => teamsOf(matches), [matches]);
  const shown = matches.filter((m) => matchesFilter(m, { team, video, query }, dayText(m.date)));
  const upcoming = shown.filter((m) => m.phase === "a_venir" || m.phase === "aujourdhui").sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  const played = shown.filter((m) => m.phase !== "a_venir" && m.phase !== "aujourdhui").sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
  const filtered = Boolean(team || query.trim() || video !== "tous");
  const withVideo = matches.filter((m) => m.video === "oui").length;
  const without = matches.filter((m) => ["non", "preparation", "jamais"].includes(m.video)).length;
  const button = (on: boolean, label: string, onClick: () => void, key?: string) => (
    <button key={key ?? label} type="button" aria-pressed={on} className={on ? "admin-btn-primary" : "admin-btn-ghost"} style={chip} onClick={onClick}>
      {label}
    </button>
  );
  const list = (title: string, rows: BrowserMatch[]) => (
    <section className="mda-card-flush">
      <div className="mda-card-head">
        <h2 className="mda-h2">{title}</h2>
        <span className="mda-pill">{rows.length}</span>
      </div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{rows.map((m) => <Row key={m.id} m={m} />)}</ul>
    </section>
  );
  return (
    <>
      <section className="mda-card" style={{ display: "grid", gap: 12 }}>
        <label style={{ position: "relative", display: "block" }}>
          <span style={{ position: "absolute", left: 12, top: 0, bottom: 0, display: "inline-flex", alignItems: "center", color: "var(--adm-text-3)" }}><Search size={16} aria-hidden /></span>
          <input className="admin-input" type="search" aria-label="Chercher un match" placeholder="Équipe, adversaire ou date" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: "100%", minHeight: 44, paddingLeft: 36 }} />
        </label>
        <div role="group" aria-label="Équipe" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {button(team === null, "Toutes les équipes", () => setTeam(null))}
          {teams.map((t) => button(team === t.id, `${t.label} · ${t.count}`, () => setTeam(team === t.id ? null : t.id), t.id))}
        </div>
        <div role="group" aria-label="Vidéo" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {button(video === "avec", `Avec vidéo · ${withVideo}`, () => setVideo(video === "avec" ? "tous" : "avec"), "avec")}
          {button(video === "sans", `Sans vidéo · ${without}`, () => setVideo(video === "sans" ? "tous" : "sans"), "sans")}
        </div>
      </section>
      {upcoming.length ? list("Aujourd'hui et à venir", upcoming) : null}
      {played.length ? list("Matchs joués", played) : null}
      {!shown.length ? (
        <section className="mda-card">
          <p className="mda-sub" style={{ margin: 0 }}>
            {filtered ? "Aucun match ne correspond." : emptyPlayed ?? "Aucun match."}
            {filtered ? (
              <>
                {" "}
                <button type="button" className="admin-btn-ghost" onClick={() => { setTeam(null); setVideo("tous"); setQuery(""); }}>Voir tous les matchs</button>
              </>
            ) : null}
          </p>
        </section>
      ) : null}
    </>
  );
}
