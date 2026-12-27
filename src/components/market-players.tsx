"use client";

import { FileText } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import "@/components/market-board.css";

import { BubbleMap, type Bubble } from "@/components/bubble-map";
import { ClubCareList } from "@/components/club-care-list";
import { LEVELS, levelOf, type ClubCare, type Level } from "@/lib/club-care";
import type { CityMarket } from "@/lib/market-map";
import { draftMarkets, ourPace, PAIRS, playRate, playerMarkets, playerRows, SIGN_LABEL, SOURCES, toCheck, triangulate, UNKNOWN_REGIONS, WEIGHTS, type Call, type ClubRow, type How, type MarketLevel, type PlayerReport, type Range, type Sign, type SourceId } from "@/lib/market-players";

const nb = (n: number) => n.toLocaleString("fr-CA");
const span = ([a, b]: Range) => (a === b ? nb(a) : `entre ${nb(a)} et ${nb(b)}`);
/** Le nombre seul : « 95 », ou « 105 à 110 ». */
const between = ([a, b]: Range) => (a === b ? nb(a) : `${nb(a)} à ${nb(b)}`);
const one = (n: number) => n.toLocaleString("fr-CA", { maximumFractionDigits: 1 });

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const HOW: Record<How, string> = {
  compte: "compté au complet",
  ages: "compté, avec les âges manquants estimés",
  membres: "estimé d'après ses inscriptions publiées",
  population: "estimé d'après les filles de sa ville"
};

function OpenReport({ id, label }: { id: string; label: string }) {
  const [error, setError] = useState("");
  const open = async () => {
    setError("");
    const tab = window.open("", "_blank");
    try {
      const res = await fetch(`/api/admin/documents/${id}/download`);
      const body = await res.json();
      if (!res.ok || !body.signedUrl) throw new Error(body.error);
      if (tab) tab.location.href = body.signedUrl;
      else window.location.href = body.signedUrl;
    } catch {
      tab?.close();
      setError("Le document ne s'ouvre pas. Réessaie.");
    }
  };
  return <><button type="button" className="mm-chip" onClick={open}><FileText size={16} aria-hidden /> {label} (PDF)</button>{error ? <span role="alert">{error}</span> : null}</>;
}

function Sources({ report }: { report: PlayerReport }) {
  return (
    <div className="mda-muted" style={{ display: "grid", gap: 8 }}>
      {report.documents.length ? <div className="mm-row">{report.documents.map((d) => <OpenReport key={d.id} {...d} />)}</div> : null}
      <p><strong>Compté</strong> : {report.title}, relevé du {day(report.readOn)}. Les filles des équipes féminines de l&apos;été 2026, avancées d&apos;une catégorie. Celles des groupes mixtes ou sans équipe de match n&apos;y sont pas : le vrai nombre est plus haut.</p>
      <p><strong>Estimé</strong> : un âge manquant suit la proportion des clubs qui comptent tous leurs âges, sans les cas extrêmes. Un club sans compte, ou au compte visiblement incomplet, suit ses inscriptions publiées, ou les filles de sa ville. Ce n&apos;est jamais un vrai compte.</p>
      <p>Inscriptions publiées, rapports lus le 26 décembre 2026 : {(Object.keys(SOURCES) as SourceId[]).map((k, n) => <span key={k}>{n ? ", " : ""}<a href={SOURCES[k].url} target="_blank" rel="noreferrer">{SOURCES[k].label}</a></span>)}.</p>
    </div>
  );
}
const ZONE: Record<string, string> = { Montréal: "Montréal, centre et est", Bourassa: "Montréal-Nord, Saint-Léonard et Anjou", "Lac-Saint-Louis": "Ouest de Montréal (Lac-Saint-Louis)" };
/** Deux clubs dans la même ville : un petit décalage, pour voir les deux bulles. */
function apart(list: Bubble[]): Bubble[] {
  const seen = new Map<string, number>();
  return list.map((b) => {
    const k = `${b.lat},${b.lng}`;
    const n = seen.get(k) ?? 0;
    seen.set(k, n + 1);
    return n ? { ...b, lng: b.lng - 0.07 * n } : b;
  });
}

/** Les filles de 8 à 14 ans qui jouent déjà, club par club : ce qui est compté, et ce qui est estimé. */
export function PlayersBoard({ report, cities, care: first }: { report: PlayerReport; cities: CityMarket[]; care: ClubCare[] }) {
  const [care, setCare] = useState(first);
  const [picked, setPicked] = useState<string | null>(null);
  const [only, setOnly] = useState(false);
  const [zone, setZone] = useState<string | null>(null);
  const rows = useMemo(() => playerRows(report, cities, care), [report, cities, care]);
  const areas = useMemo(() => playerMarkets(rows, cities).sort((a, b) => b.range[1] - a.range[1]), [rows, cities]);
  const list = useMemo(() => {
    const here = zone ? rows.filter((r) => r.region === zone) : rows;
    return only ? here.filter((r) => r.counted !== null).sort((a, b) => b.counted! - a.counted!) : here;
  }, [rows, only, zone]);
  const counted = rows.reduce((n, r) => n + (r.counted ?? 0), 0);
  const all = rows.reduce<Range>((t, r) => [t[0] + r.range[0], t[1] + r.range[1]], [0, 0]);
  const clubs = rows.filter((r) => r.counted !== null).length;
  const bubbles = useMemo(() => apart(list.flatMap((r) => {
    const at = r.at ? cities.find((c) => c.name === r.at) : undefined;
    const range: Range = only ? [r.counted!, r.counted!] : r.range;
    return at ? [{ id: r.name, lat: at.lat, lng: at.lng, size: range[1] * 3, color: LEVELS[levelOf(r.note)].color, label: `${r.name} : ${span(range)} joueuses${only || r.how === "compte" ? "" : " (estimé)"}` }] : [];
  })), [list, cities, only]);
  const pace = ourPace(rows, cities);
  const detail = (r: ClubRow) => PAIRS.map((p, i) => ({ ...p, n: r.pairs[i] }));
  return (
    <section className="mm">
      <header>
        <p className="mda-eyebrow">Carte 1 : seulement les filles qui jouent déjà</p>
        <h1 className="mda-h1">{nb(counted)} joueuses de 8 à 14 ans comptées dans {clubs} clubs</h1>
        <p className="mda-lead">Avec les âges et les clubs qui manquent, on estime entre {nb(Math.round(all[0] / 50) * 50)} et {nb(Math.round(all[1] / 50) * 50)}. Dans les Laurentides, {span(pace.players)} : nos {pace.enrolled} inscrites qui y vivent en font {one(pace.pace[0] * 100)} à {one(pace.pace[1] * 100)} %.</p>
      </header>
      <div className="mk-ages" role="group" aria-label="Comptées, par années de naissance">
        {PAIRS.map((p, i) => (
          <div key={p.id} className="mda-card">
            <p className="mk-num">{nb(rows.reduce((n, r) => n + r.pairs[i], 0))}</p>
            <p><strong>Nées en {p.born}</strong></p>
            <p className="mda-muted">{p.label} à l&apos;été 2027, dans {rows.filter((r) => r.pairs[i]).length} clubs</p>
          </div>
        ))}
      </div>
      <p className="mda-muted">Comptées seulement, sans estimation. Une fille qui joue dans deux catégories peut y être deux fois. Beaucoup de clubs n&apos;affichent pas les U8 et U9.</p>
      <div className="mda-card">
        <h2 className="mda-h2">Territoire par territoire</h2>
        <p className="mda-sub">Touche un territoire pour voir seulement ses clubs. « Jouent » : la part des filles de 8 à 14 ans qui y vivent et qui jouent dans un club. Un tiret : cet âge n&apos;est pas affiché par les clubs.</p>
        <ul className="mm-zones">
          {areas.map((m) => (
            <li key={m.region}>
              <button type="button" aria-pressed={zone === m.region} onClick={() => { setZone(zone === m.region ? null : m.region); setPicked(null); }}>
                <span className="mm-zone-top"><strong>{ZONE[m.region] ?? m.region}</strong><b>{between(m.range.map((n) => Math.round(n / 10) * 10) as Range)}<small>{m.counted === m.range[0] && m.range[0] === m.range[1] ? "comptées" : `estimé, ${nb(m.counted)} comptées`}</small></b></span>
                {m.counted ? <span className="mm-zone-ages">{PAIRS.map((p, i) => <span key={p.id}>{p.born}<b>{m.pairs[i] ? nb(m.pairs[i]) : "—"}</b></span>)}</span> : null}
                <span className="mda-muted">{m.clubs.filter((c) => c.counted !== null).length} club{m.clubs.filter((c) => c.counted !== null).length > 1 ? "s" : ""} sur {m.clubs.length} compté{m.clubs.filter((c) => c.counted !== null).length > 1 ? "s" : ""}{m.girls ? `, jouent : ${one((m.range[0] / m.girls) * 100)} à ${one((m.range[1] / m.girls) * 100)} %` : ""}, {m.enrolled ? `${m.enrolled} chez nous` : "personne chez nous"}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="mm-row" role="group" aria-label="Ce qu'on montre">
        <button type="button" className="mm-chip" aria-pressed={!only} onClick={() => setOnly(false)}>Compté et estimé</button>
        <button type="button" className="mm-chip" aria-pressed={only} onClick={() => setOnly(true)}>Compté seulement</button>
        {zone ? <button type="button" className="mm-chip" aria-pressed onClick={() => setZone(null)}>{ZONE[zone] ?? zone}, voir tout</button> : null}
      </div>
      <p className="mm-legend">{(Object.keys(LEVELS) as Level[]).map((l) => <span key={l}><i style={{ background: LEVELS[l].color }} /> {LEVELS[l].label}</span>)}</p>
      <BubbleMap bubbles={bubbles} picked={picked} onPick={setPicked} label="Carte des clubs et de leurs joueuses" />
      <div className="mda-card">
        <h2 className="mda-h2">Club par club{zone ? ` : ${ZONE[zone] ?? zone}` : ""}</h2>
        <p className="mda-sub">Touche un club pour voir ses années de naissance.</p>
        <ol className="mm-list">
          {list.map((r) => (
            <li key={r.name}>
              <button type="button" aria-pressed={picked === r.name} onClick={() => setPicked(picked === r.name ? null : r.name)}>
                <i style={{ background: LEVELS[levelOf(r.note)].color, width: 11, height: 11, borderRadius: "50%", flex: "none" }} aria-hidden />
                <span>{r.name}<small>{r.region}, {r.counted === null ? HOW[r.how] : `${nb(r.counted)} comptées${r.raw ? ", à confirmer" : ""}`}{r.note === null ? ", encadrement à noter" : `, encadrement ${r.note} sur 10`}</small></span>
                <b>{only ? nb(r.counted!) : r.how === "compte" ? nb(r.range[0]) : <>{between(r.range)}<small>estimé</small></>}</b>
              </button>
              {picked === r.name ? <p className="mm-ages" role="status">{r.counted === null ? "Aucun compte pour ce club." : detail(r).map((p) => `${p.born} : ${p.n || "pas affiché"}`).concat(r.across).join(" · ")}{only ? "" : ` (${HOW[r.how]})`}</p> : null}
            </li>
          ))}
        </ol>
        <p className="mda-muted" style={{ marginTop: 12 }}>Pas encore dans le relevé : {UNKNOWN_REGIONS.join(", ")}. <Link href="/admin/lancement/marche/a-chercher#ebauche">Voir l&apos;estimation</Link></p>
      </div>
      <ClubCareList care={care} cities={cities} onCare={setCare} />
      <Sources report={report} />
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
export function PlayerMarkets({ report, cities, care }: { report: PlayerReport; cities: CityMarket[]; care: ClubCare[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const clubs = useMemo(() => playerRows(report, cities, care), [report, cities, care]);
  const pace = ourPace(clubs, cities);
  const list = useMemo(() => triangulate(clubs, cities, care), [clubs, cities, care]);
  const check = useMemo(() => toCheck(clubs, cities, care), [clubs, cities, care]);
  const drafts = useMemo(() => draftMarkets(report, clubs, cities), [report, clubs, cities]);
  const rate = playRate(report, cities);
  const areas = useMemo(() => playerMarkets(clubs, cities).filter((m) => m.region !== "Laurentides"), [clubs, cities]);
  const bubbles = useMemo(() => apart(list.map((p, n) => ({ id: p.name, lat: p.at.lat, lng: p.at.lng, size: (p.score * p.score) / 5, color: CALL[p.call].color, label: `${n + 1}. ${p.name} : ${p.score} sur 100` }))), [list]);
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
              <p>Joueuses de 8 à 14 ans : {span(p.players)}{p.players[0] === p.players[1] ? "" : " (estimé)"}. Encadrement : {p.note === null ? "pas noté (compté 5)" : `${one(p.note)} sur 10`}. {p.enrolled ? `${p.enrolled} déjà chez nous` : "Personne chez nous"}{p.girls ? `, sur ${nb(p.girls)} filles de 8 à 14 ans` : ""}.</p>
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
        <p className="mda-sub">Dans les Laurentides, il y a {span(pace.players)} joueuses de 8 à 14 ans, et {pace.enrolled} sont inscrites chez nous. On applique ce même rythme ailleurs.</p>
        <ul className="mm-check">
          {areas.map((m) => (
            <li key={m.region}>
              <strong>{ZONE[m.region] ?? m.region}</strong> <span className="mda-pill" data-tone={LEVEL[m.level].tone}>{LEVEL[m.level].label}</span>
              <span>{nb(m.counted)} comptées, {span(m.range)} avec l&apos;estimation, donc {m.expected[0] === m.expected[1] ? `environ ${m.expected[0]}` : `${m.expected[0]} à ${m.expected[1]}`} inscrites au rythme d&apos;ici. {LEVEL[m.level].text}</span>
            </li>
          ))}
        </ul>
        <p style={{ marginTop: 12 }}>C&apos;est un signe, pas une promesse : ici, les familles nous connaissent déjà. Aucun lieu n&apos;ouvre sans assez de réservations. <Link href="/admin/methode-lieux">Commencer un livre de lancement</Link>.</p>
      </div>
      <div className="mda-card" id="ebauche">
        <h2 className="mda-h2">Estimation : les régions pas encore comptées</h2>
        <p className="mda-sub">Une estimation, à ne pas prendre comme un compte. Dans les Laurentides, à Laval, dans Lanaudière Sud et dans l&apos;ouest de Montréal, il y a {one(rate[0] * 100)} à {one(rate[1] * 100)} joueuses pour 100 filles de 8 à 14 ans. On applique cette part aux filles qui vivent ici.</p>
        <ul className="mm-check">
          {drafts.map((d) => (
            <li key={d.region}>
              <strong>{d.region}</strong> <span className="mda-pill" data-tone={LEVEL[d.level].tone}>{LEVEL[d.level].label}</span>
              <span>Environ {nb(d.players[0])} à {nb(d.players[1])} joueuses de 8 à 14 ans. Au rythme d&apos;ici : {d.expected[0]} à {d.expected[1]} inscrites.</span>
            </li>
          ))}
        </ul>
        <p style={{ marginTop: 12 }}>La vraie preuve avant de dépenser : une petite pub et une liste d&apos;attente. On ouvre à 16 filles, pas avant.</p>
      </div>
      <Sources report={report} />
    </section>
  );
}
