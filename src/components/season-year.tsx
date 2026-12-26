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

function Season({ y, contracts }: { y: YearSeason; contracts: boolean }) {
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
          <p>Terrains : {fields.held} réservé{fields.held > 1 ? "s" : ""} sur {fields.total}.{contracts ? <> <Link href={`/admin/lancement/terrains#${/^Été/.test(y.season) ? "ete" : "automne-hiver"}`}>Voir les contrats à aller chercher</Link></> : null}</p>
          {y.potential && y.potential.ancienne + y.potential.essai ? <p>Potentiel, pas compté : {y.potential.ancienne} anciennes et {y.potential.essai} filles à l&apos;essai à ramener. <Link href={`/admin/lancement/horaire?saison=${encodeURIComponent(y.season)}#potentiel`}>Voir qui</Link></p> : null}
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
      ) : <p>Aucun programme encore. Ajoute le premier : la saison et ta paie se calculent toutes seules ensuite.</p>}
      <div className="sy-row">
        <Link className="admin-btn-primary" href={`/admin/lancement/saison?saison=${encodeURIComponent(y.season)}`}>Tout le détail</Link>
        <Link className="admin-btn-ghost" href={`/admin/lancement/simulation?saison=${encodeURIComponent(y.season)}`}>Ajouter un programme</Link>
        <Link className="admin-btn-ghost" href={`/admin/lancement/horaire?saison=${encodeURIComponent(y.season)}`}>Horaire</Link>
      </div>
    </section>
  );
}

/** Une année du lancement : ses deux saisons, puis leur résumé et la paie de l'année (JP, 26 déc. 2026). */
export function SeasonYear({ seasons, year, years, children }: { seasons: YearSeason[]; year: number; years: number[]; children?: React.ReactNode }) {
  return (
    <div className="sy">
      <header>
        <p className="mda-eyebrow"><Link href="/admin/lancement/annee">Année par année</Link></p>
        <h1 className="mda-h1">Année {year}</h1>
        <p className="mda-lead">Tes deux saisons, leur résumé, puis ce que tu peux te payer du 1er janvier au 31 décembre.</p>
        <nav className="sy-row" aria-label="Années" style={{ marginTop: 12 }}>{years.map((y) => <Link key={y} href={`/admin/lancement/annee/${y}`} className={y === year ? "admin-btn-primary" : "admin-btn-ghost"} aria-current={y === year ? "page" : undefined}>{y}</Link>)}<a className="admin-btn-ghost" href="#paie">Aller à ma paie</a></nav>
      </header>
      <div className="sy-two">{seasons.map((y) => <Season key={y.season} y={y} contracts={year === years[0]} />)}</div>
      <details className="sy-help">
        <summary>Comment lire ces chiffres</summary>
        <ul className="sy-legend">{ORDER.map((l) => <li key={l}><span className="mda-pill" data-tone={LEVELS[l].tone}>{LEVELS[l].label}</span> {LEVELS[l].text}</li>)}</ul>
        <p className="mda-muted">Un « peut-être » compte pour la moitié. Dans les cartes des saisons, les montants sont avant les coûts et les taxes. Une même fille peut être sûre dans deux programmes. Les paris ouvrent seulement quand c&apos;est prêt : <Link href="/admin/lancement/reservations">suivre les réservations</Link>.</p>
      </details>
      {children}
    </div>
  );
}

export interface YearCard {
  year: number;
  seasons: { title: string; programs: number; leftCents: number | null; estimated: boolean }[];
  wantNet: number;
  canNet: number;
  auto: boolean;
  /** Si les projets en simulation ouvrent aussi ; null = aucun. */
  withSimsNet: number | null;
}
/** Les années du lancement : on en choisit une. */
export function YearList({ cards }: { cards: YearCard[] }) {
  return (
    <div className="sy">
      <header>
        <h1 className="mda-h1">Année par année</h1>
        <p className="mda-lead">Choisis une année : ses deux saisons, leur résumé, et ta paie de janvier à décembre.</p>
      </header>
      <div className="sy-years">
        {cards.map((c) => (
          <Link key={c.year} href={`/admin/lancement/annee/${c.year}`} className="mda-card sy-year">
            <strong className="sy-big">{c.year}</strong>
            <dl className="sy-key">
              {c.seasons.map((s) => <div key={s.title}><dt>{s.title}<small>{s.programs ? `${s.programs} programme${s.programs > 1 ? "s" : ""}` : "à monter"}{s.estimated ? ", estimation" : ""}</small></dt><dd style={s.leftCents !== null && s.leftCents < 0 ? { color: "var(--adm-bad)" } : undefined}>{s.leftCents === null ? "—" : dollars(s.leftCents)}</dd></div>)}
              <div className="sy-pay"><dt>Ta paie, nette<small>{c.auto ? "le plus possible" : `sur ${dollars(c.wantNet)} voulus`}</small></dt><dd>{dollars(c.canNet)}</dd></div>
              {c.withSimsNet !== null ? <div><dt>Avec les projets en simulation</dt><dd>{dollars(c.withSimsNet)}</dd></div> : null}
            </dl>
            <span className="sy-open">Ouvrir {c.year}</span>
          </Link>
        ))}
      </div>
      <p className="mda-muted">À 70 % des places, avec les programmes qui comptent déjà dans la saison. À côté de chaque saison : ce qu&apos;elle laisse avant ta paie. Une saison pas encore montée est estimée d&apos;après la même saison, un an plus tôt.</p>
    </div>
  );
}
