"use client";

import "@/components/season-year.css";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { LevelPill } from "@/components/credibility-pill";
import { postJson } from "@/lib/admin-post";
import { isHeld, progress } from "@/lib/field-contracts";
import { expectedOf } from "@/lib/launch-reservations";
import { dollars } from "@/lib/launch-calculator";
import { LEVELS, levelOf, ORDER, PROVEN_KEY, cityIn, type Level } from "@/lib/project-credibility";
import { plain } from "@/lib/season-launch";
import type { YearSeason } from "@/lib/season-year-repo";

type P = YearSeason["projects"][number];
const at70 = (p: P) => Math.floor(p.capacity * 0.7) * p.priceCents;
const TONE: Record<Level, string> = { solide: "var(--adm-good)", confirmer: "var(--adm-warn)", pari: "var(--adm-bad)" };
const sum = (l: P[], f: (p: P) => number) => l.reduce((t, p) => t + f(p), 0);

function Season({ y }: { y: YearSeason }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const by = (l: Level) => y.projects.filter((p) => levelOf(p) === l);
  const total = sum(y.projects, at70);
  const fields = progress(y.needs, y.records);
  const fieldOf = (p: P) => {
    const city = cityIn(`${p.name} ${p.location}`);
    const need = y.needs.find((n) => n.programs.some((x) => x.id === p.id)) ?? (city ? y.needs.find((n) => n.key === plain(city)) : undefined);
    if (!need) return y.shared.some((x) => x.id === p.id) ? "dans les plages de l'horaire" : "à trouver";
    const r = y.records[need.key];
    if (!(r && isHeld(r)) && need.key.startsWith("p:")) return "à trouver";
    return r && isHeld(r) ? (r.status === "signe" ? "signé" : "réservé") : `${need.place}, à aller chercher`;
  };
  const prove = async (p: P) => {
    setBusy(p.id);
    setError("");
    try {
      await postJson("/api/admin/calculateur", { action: "check", id: p.id, key: PROVEN_KEY, done: !p.proven });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pas enregistré.");
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className="mda-card sy-season" id={/^Été/.test(y.season) ? "ete" : "automne-hiver"}>
      <header>
        <h2>{y.title}</h2>
        <p className="mda-muted">Vente dès le {new Date(`${y.opensOn}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(/^1 /, "1er ")}{y.opensGuessed ? ", date habituelle" : ""}</p>
      </header>
      {y.projects.length ? (
        <>
          <p className="sy-big">{dollars(sum(by("solide"), at70))}</p>
          <p>viennent de programmes solides, sur {dollars(total)} possibles à 70 % des places.</p>
          <div className="sy-stack" role="img" aria-label={ORDER.map((l) => `${LEVELS[l].label} : ${dollars(sum(by(l), at70))}`).join(", ")}>
            {ORDER.map((l) => (total && sum(by(l), at70) ? <i key={l} style={{ width: `${(sum(by(l), at70) / total) * 100}%`, background: TONE[l] }} /> : null))}
          </div>
          <dl className="sy-key">{ORDER.map((l) => <div key={l}><dt><i style={{ background: TONE[l] }} /> {LEVELS[l].label}</dt><dd>{dollars(sum(by(l), at70))}</dd></div>)}</dl>
          <p><b>Avec les filles sur qui compter : {dollars(sum(y.projects, (p) => expectedOf(p) * p.priceCents))}</b></p>
          <p>Terrains : {fields.held} réservé{fields.held > 1 ? "s" : ""} sur {fields.total}. <Link href={`/admin/lancement/terrains#${/^Été/.test(y.season) ? "ete" : "automne-hiver"}`}>Voir les contrats à aller chercher</Link></p>
          {error ? <p role="alert" style={{ color: "var(--adm-bad)" }}>{error}</p> : null}
          <ol className="sy-list">
            {y.projects.map((p, n) => (
              <li key={p.id}>
                <b className="sy-n">{n + 1}</b>
                <div>
                  <Link href={`/admin/lancement/simulation?scenario=${p.id}`}>{p.name}</Link>
                  <LevelPill p={p} />
                  <p>{p.priceCents ? dollars(p.priceCents) : "Prix à fixer"}{p.format === "camp" ? " par semaine" : ""}, {p.capacity || "?"} places, {dollars(at70(p))} à 70 %</p>
                  <p className="mda-muted">Terrain : {fieldOf(p)}. {p.when || "Jours à choisir"}.{p.ready ? "" : " Coûts à remplir."}{p.included ? "" : " Pas compté dans la saison."}</p>
                  {p.base ? null : <button type="button" className="sy-proof" aria-pressed={p.proven} disabled={busy === p.id} onClick={() => prove(p)}>{p.proven ? "Déjà fait chez nous" : "Jamais fait : changer"}</button>}
                </div>
              </li>
            ))}
          </ol>
        </>
      ) : <p>Aucun programme encore.</p>}
      <div className="sy-row">
        <Link className="admin-btn-primary" href={`/admin/lancement/saison?saison=${encodeURIComponent(y.season)}`}>Tout le détail</Link>
        <Link className="admin-btn-ghost" href={`/admin/lancement/simulation?saison=${encodeURIComponent(y.season)}`}>Ajouter un programme</Link>
        <Link className="admin-btn-ghost" href={`/admin/lancement/horaire?saison=${encodeURIComponent(y.season)}`}>Horaire</Link>
      </div>
    </section>
  );
}

export function SeasonYear({ seasons }: { seasons: YearSeason[] }) {
  return (
    <div className="sy">
      <header>
        <p className="mda-eyebrow">Simulation 2027</p>
        <h1 className="mda-h1">Été et automne-hiver, côte à côte</h1>
        <p className="mda-lead">Chaque saison, du projet le plus crédible au plus risqué. Un « peut-être » compte pour la moitié. Les paris ouvrent seulement quand c&apos;est prêt : <Link href="/admin/lancement/reservations">suivre les réservations</Link>.</p>
      </header>
      <ul className="sy-legend">{ORDER.map((l) => <li key={l}><span className="mda-pill" data-tone={LEVELS[l].tone}>{LEVELS[l].label}</span> {LEVELS[l].text}</li>)}</ul>
      <div className="sy-two">{seasons.map((y) => <Season key={y.season} y={y} />)}</div>
      <p className="mda-muted">« Assez de filles » et « sur qui compter » : les sûres plus la moitié des « peut-être », d&apos;après les réponses des parents. Montants avant les coûts et les taxes. Une même fille peut être sûre dans deux programmes.</p>
    </div>
  );
}
