"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { BubbleMap, type Bubble } from "@/components/bubble-map";
import { ClubCareList } from "@/components/club-care-list";
import { LEVELS, levelOf, type ClubCare, type Level } from "@/lib/club-care";
import type { CityMarket } from "@/lib/market-map";
import { ourPace, playerMarkets, playerRows, shareRange, SOURCES, UNKNOWN_REGIONS, type MarketLevel, type Range, type SourceId } from "@/lib/market-players";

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
  const rows = useMemo(() => playerRows(care), [care]);
  const markets = useMemo(() => playerMarkets(cities, care), [cities, care]);
  const total = markets.reduce<Range>((t, m) => [t[0] + m.range[0], t[1] + m.range[1]], [0, 0]);
  const bubbles = useMemo<Bubble[]>(() => rows.flatMap((r) => {
    const at = r.at ? cities.find((c) => c.name === r.at) : undefined;
    return at ? [{ id: r.name, lat: at.lat, lng: at.lng, size: r.range[1], color: LEVELS[levelOf(r.note)].color, label: `${r.name} : ${span(r.range)} joueuses` }] : [];
  }), [rows, cities]);
  const pace = ourPace(cities);
  return (
    <section className="mm">
      <header>
        <p className="mda-eyebrow">Marché potentiel</p>
        <h1 className="mda-h1">{total[0] === total[1] ? nb(total[0]) : `Entre ${nb(Math.round(total[0] / 100) * 100)} et ${nb(Math.round(total[1] / 100) * 100)}`} filles jouent déjà au soccer autour de nous</h1>
        <p className="mda-lead">De vraies joueuses inscrites dans un club, pas la population. Dans les Laurentides, {span(pace.players)} : nos {pace.enrolled} inscrites qui y vivent en font environ {one(pace.pace[0] * 100)} à {one(pace.pace[1] * 100)} %.</p>
      </header>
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
                <b>{r.girls === null ? `${nb(r.range[0])} à ${nb(r.range[1])}` : nb(r.girls)}</b>
              </button>
            </li>
          ))}
        </ol>
        <p className="mda-muted" style={{ marginTop: 12 }}>Pas publié, donc pas compté : {UNKNOWN_REGIONS.join(", ")}.</p>
      </div>
      <ClubCareList care={care} cities={cities} onCare={setCare} />
      <Sources />
    </section>
  );
}

const LEVEL: Record<MarketLevel, { label: string; tone: "good" | "warn" | "bad"; color: string; text: string }> = {
  ouvrir: { label: "Assez pour ouvrir", tone: "good", color: "#15803d", text: "De quoi remplir un programme de 40 places, même dans le cas prudent." },
  tester: { label: "À tester petit", tone: "warn", color: "#a16207", text: "Un ou deux groupes. Commence par une journée ou une clinique." },
  attendre: { label: "Pas assez pour l'instant", tone: "bad", color: "#64748b", text: "Avec les joueuses connues, même pas un groupe plein." }
};
const CENTER: Record<string, string> = { Laval: "Laval", Montréal: "Rosemont-La Petite-Patrie", "Lanaudière Sud": "Repentigny", Longueuil: "Longueuil" };

/** Où ouvrir une succursale, d'après les filles qui jouent déjà. */
export function PlayerMarkets({ cities, care }: { cities: CityMarket[]; care: ClubCare[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const pace = ourPace(cities);
  const all = useMemo(() => playerMarkets(cities, care), [cities, care]);
  const list = all.filter((m) => m.region !== "Laurentides");
  const bubbles = useMemo<Bubble[]>(() => list.flatMap((m) => {
    const at = cities.find((c) => c.name === CENTER[m.region]);
    return at ? [{ id: m.region, lat: at.lat, lng: at.lng, size: m.range[1], color: LEVEL[m.level].color, label: `${m.region} : ${nb(m.range[1])} joueuses` }] : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [all, cities]);
  const weak = all.find((m) => m.region === "Laurentides")!.clubs.filter((c) => c.note !== null && c.note <= 4).sort((a, b) => b.range[1] * (10 - b.note!) - a.range[1] * (10 - a.note!));
  return (
    <section className="mm">
      <header>
        <p className="mda-eyebrow">Marché potentiel</p>
        <h1 className="mda-h1">Les marchés à aller chercher</h1>
        <p className="mda-lead">Dans les Laurentides, il y a {span(pace.players)} joueuses, et {pace.enrolled} sont inscrites chez nous. On applique ce même rythme ailleurs : rien de plus optimiste que ce qu&apos;on a déjà fait.</p>
      </header>
      <p className="mm-legend">{(Object.keys(LEVEL) as MarketLevel[]).map((l) => <span key={l}><i style={{ background: LEVEL[l].color }} /> {LEVEL[l].label}</span>)}</p>
      <BubbleMap bubbles={bubbles} picked={picked} onPick={setPicked} label="Carte des marchés à aller chercher" />
      <ol className="mm-branches">
        {list.map((m, n) => (
          <li key={m.region} data-on={picked === m.region ? "" : undefined}>
            <button type="button" className="mm-pinned" style={{ background: LEVEL[m.level].color }} aria-label={`Voir ${m.region} sur la carte`} onClick={() => setPicked(m.region)}>{n + 1}</button>
            <div>
              <h2>{m.region}</h2>
              <p><span className="mda-pill" data-tone={LEVEL[m.level].tone}>{LEVEL[m.level].label}</span></p>
              <p><b>{span(m.range)} joueuses</b>. Au rythme d&apos;ici : {m.expected[0] === m.expected[1] ? `environ ${m.expected[0]}` : `${m.expected[0]} à ${m.expected[1]}`} inscrites. {LEVEL[m.level].text}</p>
              <p>{m.note === null ? "Encadrement des filles : à noter." : `Encadrement des filles : ${one(m.note)} sur 10 pour les clubs notés.`} {m.enrolled ? `On y a déjà ${m.enrolled} inscrite${m.enrolled > 1 ? "s" : ""}.` : "On n'y a encore personne."}</p>
              <p className="mda-muted">{m.clubs.map((c) => `${c.name} (${nb(c.range[1])}${c.note === null ? "" : `, ${c.note}/10`})`).join(", ")}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mda-card">
        <h2 className="mda-h2">Plus près : les clubs des Laurentides où les filles sont mal encadrées</h2>
        <p className="mda-sub">Pas besoin d&apos;ouvrir ailleurs pour celles-là. Beaucoup de joueuses et un encadrement faible passent devant.</p>
        <ol className="mm-best">{weak.map((c, n) => (
          <li key={c.name}><b className="mm-rank">{n + 1}</b><div><strong>{c.name}</strong><p>{nb(c.range[0])} à {nb(c.range[1])} joueuses</p></div><span className="mm-note" style={{ background: LEVELS[levelOf(c.note)].color }}>{c.note}<small> /10</small></span></li>
        ))}</ol>
      </div>
      <div className="mda-card">
        <h2 className="mda-h2">Avant d&apos;ouvrir</h2>
        <p>C&apos;est un signe, pas une promesse : ici, les familles nous connaissent déjà. Aucun lieu n&apos;ouvre sans assez de réservations. <Link href="/admin/methode-lieux">Commencer un livre de lancement</Link>.</p>
        <p style={{ marginTop: 10 }}>On ne sait pas encore, parce que rien n&apos;est publié : {UNKNOWN_REGIONS.join(", ")}. Ces associations peuvent te donner leur nombre de filles par âge si tu le demandes.</p>
      </div>
      <Sources />
    </section>
  );
}
