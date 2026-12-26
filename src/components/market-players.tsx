"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { BubbleMap, type Bubble } from "@/components/bubble-map";
import { ClubCareList } from "@/components/club-care-list";
import { LEVELS, levelOf, type ClubCare, type Level } from "@/lib/club-care";
import type { CityMarket } from "@/lib/market-map";
import { AGE_SHARE, AGE_SOURCE, draftMarkets, ourPace, playRate, playerMarkets, playerRows, shareRange, SIGN_LABEL, SOURCES, toCheck, triangulate, UNKNOWN_REGIONS, WEIGHTS, youngOf, type Call, type MarketLevel, type Range, type Sign, type SourceId } from "@/lib/market-players";

const nb = (n: number) => n.toLocaleString("fr-CA");
const pct = (n: number) => Math.round(n * 100);
const span = ([a, b]: Range) => (a === b ? nb(a) : `entre ${nb(a)} et ${nb(b)}`);
const one = (n: number) => n.toLocaleString("fr-CA", { maximumFractionDigits: 1 });

function Sources() {
  const [a, b] = shareRange();
  return (
    <div className="mda-muted" style={{ display: "grid", gap: 6 }}>
      <p>Tous les âges, enfants et adultes : ces rapports ne donnent pas les 8 à 14 ans à part. « Entre … et … » : Soccer Laurentides publie ses membres sans séparer les filles, alors on applique la part de filles de Montréal, de Laval et de l&apos;Union Lanaudière Sud ({pct(a)} à {pct(b)} %). À Montréal, les neuf clubs donnent 2 321, et le rapport écrit 2 391 en tout, sans expliquer l&apos;écart.</p>
      <p>Rapports officiels lus le 26 décembre 2026 : {(Object.keys(SOURCES) as SourceId[]).map((k, n) => <span key={k}>{n ? ", " : ""}<a href={SOURCES[k].url} target="_blank" rel="noreferrer">{SOURCES[k].label}</a></span>)}.</p>
    </div>
  );
}

/** Les filles qui jouent déjà, club par club. */
export function PlayersBoard({ cities, care: first }: { cities: CityMarket[]; care: ClubCare[] }) {
  const [care, setCare] = useState(first);
  const [picked, setPicked] = useState<string | null>(null);
  const [young, setYoung] = useState(false);
  const show = (r: Range) => (young ? youngOf(r) : r);
  const rows = useMemo(() => playerRows(care), [care]);
  const markets = useMemo(() => playerMarkets(cities, care), [cities, care]);
  const everyone = markets.reduce<Range>((t, m) => [t[0] + m.range[0], t[1] + m.range[1]], [0, 0]);
  const bubbles = useMemo<Bubble[]>(() => rows.flatMap((r) => {
    const at = r.at ? cities.find((c) => c.name === r.at) : undefined;
    return at ? [{ id: r.name, lat: at.lat, lng: at.lng, size: young ? youngOf(r.range)[1] : r.range[1], color: LEVELS[levelOf(r.note)].color, label: `${r.name} : ${span(young ? youngOf(r.range) : r.range)} joueuses` }] : [];
  }), [rows, cities, young]);
  const total = show(everyone);
  const pace = ourPace(cities);
  return (
    <section className="mm">
      <header>
        <p className="mda-eyebrow">Carte 1 : seulement les filles qui jouent déjà</p>
        <h1 className="mda-h1">{total[0] === total[1] ? nb(total[0]) : `Entre ${nb(Math.round(total[0] / 100) * 100)} et ${nb(Math.round(total[1] / 100) * 100)}`} joueuses{young ? " de U8 à U14" : " de tous les âges"} autour de nous</h1>
        <p className="mda-lead">De vraies joueuses inscrites dans un club, pas la population. Dans les Laurentides, {span(pace.players)} : nos {pace.enrolled} inscrites qui y vivent en font environ {one(pace.pace[0] * 100)} à {one(pace.pace[1] * 100)} %.</p>
      </header>
      <div className="mm-row" role="group" aria-label="Âge">
        <button type="button" className="mm-chip" aria-pressed={!young} onClick={() => setYoung(false)}>Tous les âges, publié</button>
        <button type="button" className="mm-chip" aria-pressed={young} onClick={() => setYoung(true)}>U8 à U14, estimé</button>
      </div>
      {young ? <p className="mda-muted">Les U8 à U14 font {pct(AGE_SHARE)} % des joueuses dans <a href={AGE_SOURCE.url} target="_blank" rel="noreferrer">le seul rapport qui publie les filles par âge</a>, celui de l&apos;Estrie. On applique cette part ici.</p> : null}
      <p className="mm-legend">{(Object.keys(LEVELS) as Level[]).map((l) => <span key={l}><i style={{ background: LEVELS[l].color }} /> {LEVELS[l].label}</span>)}</p>
      <BubbleMap bubbles={bubbles} picked={picked} onPick={setPicked} label="Carte des clubs et de leurs joueuses" />
      <div className="mda-card">
        <h2 className="mda-h2">Club par club</h2>
        <ol className="mm-list">
          {rows.map((r) => (
            <li key={r.name}>
              <button type="button" aria-pressed={picked === r.name} onClick={() => setPicked(r.name)}>
                <i style={{ background: LEVELS[levelOf(r.note)].color, width: 11, height: 11, borderRadius: "50%", flex: "none" }} aria-hidden />
                <span>{r.name}<small>{r.region}{r.members && r.girls === null ? `, ${nb(r.members)} membres garçons et filles` : ""}{r.note === null ? ", encadrement à noter" : `, encadrement ${r.note} sur 10`}</small></span>
                <b>{show(r.range)[0] === show(r.range)[1] ? nb(show(r.range)[0]) : `${nb(show(r.range)[0])} à ${nb(show(r.range)[1])}`}</b>
              </button>
            </li>
          ))}
        </ol>
        <p className="mda-muted" style={{ marginTop: 12 }}>Pas publié, donc pas compté ici : {UNKNOWN_REGIONS.join(", ")}. <Link href="/admin/lancement/marche/a-chercher#ebauche">Voir l&apos;ébauche</Link></p>
      </div>
      <ClubCareList care={care} cities={cities} onCare={setCare} />
      <Sources />
    </section>
  );
}

const LEVEL: Record<MarketLevel, { label: string; tone: "good" | "warn" | "bad"; text: string }> = {
  ouvrir: { label: "Assez pour ouvrir", tone: "good", text: "De quoi remplir un programme de 40 places, même dans le cas prudent." },
  tester: { label: "À tester petit", tone: "warn", text: "Un ou deux groupes. Commence par une journée ou une clinique." },
  attendre: { label: "Pas assez pour l'instant", tone: "bad", text: "Avec les joueuses connues, même pas un groupe plein." }
};

const SIGNS = Object.keys(WEIGHTS) as Sign[];
const SIGN_COLOR: Record<Sign, string> = { encadrement: "#c2410c", joueuses: "#6d28d9", place: "#0f766e", filles: "#a16207" };
const CALL: Record<Call, { label: string; color: string; tone?: "good" | "warn" | "info" }> = {
  priorite: { label: "Priorité", color: "#15803d", tone: "good" },
  verifier: { label: "Note ce club d'abord", color: "#a16207", tone: "warn" },
  "bien-servi": { label: "Gros marché, déjà bien servi", color: "#1d4ed8", tone: "info" },
  "plus-tard": { label: "Plus tard", color: "#64748b" }
};

/** Tout croisé : joueuses, encadrement, place qui reste, filles du même âge. Le meilleur marché d'abord. */
export function PlayerMarkets({ cities, care }: { cities: CityMarket[]; care: ClubCare[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const pace = ourPace(cities);
  const list = useMemo(() => triangulate(cities, care), [cities, care]);
  const check = useMemo(() => toCheck(cities, care), [cities, care]);
  const drafts = useMemo(() => draftMarkets(cities), [cities]);
  const rate = playRate(cities);
  const areas = useMemo(() => playerMarkets(cities, care).filter((m) => m.region !== "Laurentides"), [cities, care]);
  const bubbles = useMemo<Bubble[]>(() => list.map((p, n) => ({ id: p.name, lat: p.at.lat, lng: p.at.lng, size: (p.score * p.score) / 5, color: CALL[p.call].color, label: `${n + 1}. ${p.name} : ${p.score} sur 100` })), [list]);
  const rows = all ? list : list.slice(0, 8);
  const first = list.filter((p) => p.call === "priorite");
  return (
    <section className="mm">
      <header>
        <p className="mda-eyebrow">Carte 3 : tout croisé</p>
        <h1 className="mda-h1">{first.length ? `À aller chercher en priorité : ${first.slice(0, 3).map((p) => p.name).join(", ")}` : "Les marchés à aller chercher"}</h1>
        <p className="mda-lead">Chaque club reçoit une note sur 100. Plus la bulle est grosse, plus le marché est intéressant pour nous.</p>
      </header>
      <ul className="mm-signs">{SIGNS.map((k) => <li key={k}><i style={{ background: SIGN_COLOR[k] }} /> {SIGN_LABEL[k]}, sur {WEIGHTS[k]}</li>)}</ul>
      <p className="mm-legend">{(Object.keys(CALL) as Call[]).map((k) => <span key={k}><i style={{ background: CALL[k].color }} /> {CALL[k].label}</span>)}</p>
      <BubbleMap bubbles={bubbles} picked={picked} onPick={setPicked} label="Carte des marchés classés" />
      <ol className="mm-ranked">
        {rows.map((p, n) => (
          <li key={p.name} data-on={picked === p.name ? "" : undefined}>
            <button type="button" className="mm-pinned" style={{ background: CALL[p.call].color }} aria-label={`Voir ${p.name} sur la carte`} onClick={() => setPicked(p.name)}>{n + 1}</button>
            <div>
              <h2>{p.name} <span className="mda-pill" data-tone={CALL[p.call].tone}>{CALL[p.call].label}</span></h2>
              <span className="mm-parts" role="img" aria-label={SIGNS.map((k) => `${SIGN_LABEL[k]} : ${Math.round(p.parts[k])} sur ${WEIGHTS[k]}`).join(", ")}>{SIGNS.map((k) => <i key={k} style={{ width: `${p.parts[k]}%`, background: SIGN_COLOR[k] }} />)}</span>
              <p>Joueuses : {span(p.players)}. Encadrement : {p.note === null ? "pas noté (compté 5)" : `${one(p.note)} sur 10`}. {p.enrolled ? `${p.enrolled} déjà chez nous` : "Personne chez nous"}{p.girls ? `, sur ${nb(p.girls)} filles de 8 à 14 ans` : ""}.</p>
              <p className="mda-muted">{p.served ? `Près de tes terrains (${p.at.near}, ${p.at.km} km) : va les chercher sans ouvrir ailleurs.` : `Trop loin ou de l'autre côté d'un pont : il faudrait un nouveau lieu.`}</p>
            </div>
            <b className="mm-score">{p.score}</b>
          </li>
        ))}
      </ol>
      {list.length > 8 ? <button type="button" className="mm-chip" onClick={() => setAll(!all)}>{all ? "Voir moins" : `Voir les ${list.length} marchés`}</button> : null}
      {check.length ? (
        <div className="mda-card">
          <h2 className="mda-h2">À vérifier : mal encadré, mais on ne connaît pas le nombre de joueuses</h2>
          <ul className="mm-check">{check.map((c) => <li key={c.club}><strong>{c.club}</strong> <span>encadrement {c.note} sur 10, {nb(c.girls)} filles de 8 à 14 ans dans ses villes</span></li>)}</ul>
        </div>
      ) : null}
      <div className="mda-card">
        <h2 className="mda-h2">Assez de joueuses pour ouvrir un nouveau lieu ?</h2>
        <p className="mda-sub">Dans les Laurentides, il y a {span(pace.players)} joueuses, et {pace.enrolled} sont inscrites chez nous. On applique ce même rythme ailleurs.</p>
        <ul className="mm-check">
          {areas.map((m) => (
            <li key={m.region}>
              <strong>{m.region}</strong> <span className="mda-pill" data-tone={LEVEL[m.level].tone}>{LEVEL[m.level].label}</span>
              <span>{span(m.range)} joueuses, donc {m.expected[0] === m.expected[1] ? `environ ${m.expected[0]}` : `${m.expected[0]} à ${m.expected[1]}`} inscrites au rythme d&apos;ici. {LEVEL[m.level].text}</span>
            </li>
          ))}
        </ul>
        <p style={{ marginTop: 12 }}>C&apos;est un signe, pas une promesse : ici, les familles nous connaissent déjà. Aucun lieu n&apos;ouvre sans assez de réservations. <Link href="/admin/methode-lieux">Commencer un livre de lancement</Link>.</p>
      </div>
      <div className="mda-card" id="ebauche">
        <h2 className="mda-h2">Ébauche : les régions sans chiffres publiés</h2>
        <p className="mda-sub">Une estimation, à ne pas prendre comme un compte. À Laval et dans Lanaudière Sud, il y a {pct(rate[0])} à {pct(rate[1])} joueuses de tous les âges pour 100 filles de 8 à 14 ans. On applique cette part aux filles qui vivent ici.</p>
        <ul className="mm-check">
          {drafts.map((d) => (
            <li key={d.region}>
              <strong>{d.region}</strong> <span className="mda-pill" data-tone={LEVEL[d.level].tone}>{LEVEL[d.level].label}</span>
              <span>Environ {nb(d.players[0])} à {nb(d.players[1])} joueuses, dont {span(youngOf(d.players))} de U8 à U14. Au rythme d&apos;ici : {d.expected[0]} à {d.expected[1]} inscrites.</span>
            </li>
          ))}
        </ul>
        <p style={{ marginTop: 12 }}>La vraie preuve avant de dépenser : une petite pub et une liste d&apos;attente. On ouvre à 16 filles, pas avant.</p>
      </div>
      <Sources />
    </section>
  );
}
