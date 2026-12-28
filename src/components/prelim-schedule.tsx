"use client";

import "./prelim-schedule.css";

import { Check, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import { ClubWeekEditor } from "@/components/club-week-editor";
import { PrintButton } from "@/components/print-button";
import { PrelimPlay } from "@/components/prelim-play";
import { postJson, safeFetch } from "@/lib/admin-post";
import { initials } from "@/lib/club-map-core";
import { timeLabel } from "@/lib/launch-schedule";
import { newId } from "@/lib/new-id";
import { DAYS, EMPTY_WEEK, groupByClub, LAURENTIDES, isKnown, LINK_LABEL, NO_CLUB, seasonRef, teamKey, categoryOf, TIER_LABEL, USE_LABEL, yearSeasons, type ClubGirl, type TeamWeek, type Tier } from "@/lib/player-clubs";
import { FUTSAL_TEAM, futsalTeams, GROUP_GOAL, HOLIDAYS, weekendDays } from "@/lib/futsal-days";
import { freeSlab, playTotals, shiftNight } from "@/lib/prelim-play";
import { bestProposal, buildGroups, eveningKey, isClosedDay, maxFor, maxGirlsFor, PARALLEL_DAYS, type PlaceSetting, EVENING, placesOf, programFill, fieldNeeds, isPotential, isSemi, keysOf, loneSlabs, maybeSemi, PLACES_OF, programFor, propose, girlState, splitDays, SUN, SUNDAY, tierOf, totalsOf, viewSlab, type GirlState, type SeasonSchedules, type Slab, type SlabView } from "@/lib/prelim-schedule";
import type { PrelimBoard } from "@/lib/prelim-schedule-repo";

const STATES: { key: GirlState; label: string; color: string }[] = [
  { key: "libre", label: "Libres", color: "var(--adm-good)" },
  { key: "serre", label: "Même jour, autre heure", color: "var(--adm-warn)" },
  { key: "selon", label: "Conflit possible, à confirmer", color: "color-mix(in srgb, var(--adm-bad) 55%, var(--adm-warn))" },
  { key: "conflit", label: "En conflit avec le club", color: "var(--adm-bad)" },
  { key: "inconnu", label: "Soirs du club à noter", color: "var(--adm-text-3)" }
];
const POTENTIAL = [["ancienne", "Déjà venues"], ["essai", "Venues à l'essai"], ["contact", "Nous ont écrit, jamais venues"]] as const;
const s = (n: number) => (n > 1 ? "s" : "");
const span = (a: string, b: string) => `${timeLabel(a)} à ${timeLabel(b)}`;
const order = (l: Slab[]) => [...l].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start) || a.label.localeCompare(b.label, "fr"));

function Shield({ club, url }: { club: string; url?: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="ps-shield" src={url} alt={club} title={club} loading="lazy" />
  ) : (
    <span className="ps-shield" title={club} aria-label={club} role="img">{initials(club.replace(/^(FC|AS|CS)\s/, "")).slice(0, 2)}</span>
  );
}

/** L'horaire préliminaire : choisir une proposition, la modifier, voir les conflits et les terrains à trouver. */
export function PrelimScheduleBoard({ board, firstView = "notre", canApply = true }: { board: PrelimBoard; canApply?: boolean; firstView?: "notre" | "clubs" }) {
  const [view, setView] = useState(firstView);
  const [club, setClub] = useState<string | null>(null);
  const [weeks, setWeeks] = useState<Record<string, TeamWeek>>(board.weeks);
  const [schedules, setSchedules] = useState<SeasonSchedules>(board.schedules);
  const ref = useMemo(() => seasonRef(board.season), [board.season]);
  const PLACES = PLACES_OF[ref.kind];
  const summer = ref.kind === "ete";
  const [girls, setGirls] = useState<ClubGirl[]>(board.girls);
  const semi = girls.filter(isSemi).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  const inGroups = girls.filter((g) => !isSemi(g));
  const enrolled = inGroups.filter((g) => !g.link).length;
  const potential = inGroups.filter(isPotential);
  const counted = inGroups.length - potential.length;
  const groups = useMemo(() => buildGroups(girls, ref), [girls, ref]);
  const proposals = useMemo(() => propose(groups, weeks, ref), [groups, weeks, ref]);
  const least = useMemo(() => bestProposal(proposals, groups, weeks, ref)?.id, [proposals, groups, weeks, ref]);
  const [current, setCurrent] = useState<string>(board.schedules.chosen ?? board.schedules.versions[0]?.id ?? least ?? "semaine");
  /** Changements pas encore gardés ; null = la proposition ou la version telle quelle. */
  const [edited, setEdited] = useState<Slab[] | null>(null);
  /** Maximums essayés, soir par soir, pas encore gardés. */
  const [tried, setTried] = useState<Record<string, number>>({});
  const [playNote, setPlayNote] = useState("");
  const [name, setName] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [month, setMonth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const version = schedules.versions.find((v) => v.id === current) ?? null;
  const base = version ?? proposals.find((p) => p.id === current) ?? proposals[0];
  const slabs = order(edited ?? base.slabs);
  const views = slabs.map((x) => viewSlab(x, groups, weeks, ref));
  const total = totalsOf(views);
  const fields = fieldNeeds(views, ref);
  const split = splitDays(slabs);
  const lone = loneSlabs(slabs);
  const settings: Record<string, PlaceSetting> = { ...schedules.places, ...Object.fromEntries(Object.entries(tried).map(([k, max]) => [k, { want: null, max }])) };
  const places = placesOf(views, board.programs, settings, ref.kind);
  const fill = programFill(views, board.programs);
  const maxOf = (x: Slab) => maxFor(x, settings, ref.kind);
  const closedSlabs = slabs.filter((x) => isClosedDay(x.place, x.day));
  const plannedParallel = split.filter((d) => PARALLEL_DAYS.includes(d));
  const unplannedSplit = split.filter((d) => !PARALLEL_DAYS.includes(d));
  const kept = order(base.slabs).map((x) => viewSlab(x, groups, weeks, ref));
  const { clubs } = useMemo(() => groupByClub(girls, ref), [girls, ref]);
  const teams = useMemo(() => clubs.filter((c) => c.club !== NO_CLUB).flatMap((c) => c.teams.map((t) => ({ ...t, club: c.club }))).sort((a, b) => b.girls.length - a.girls.length), [clubs]);
  const known = teams.filter((t) => isKnown(weeks[t.key]));
  const knownGirls = known.reduce((n, t) => n + t.girls.length, 0);
  const knownCounted = known.reduce((n, t) => n + t.girls.filter((g) => !isPotential(g) && !isSemi(g)).length, 0);
  const placed = new Set(slabs.flatMap((x) => keysOf(x, groups)));
  const forgotten = groups.filter((g) => g.girls.length && !placed.has(g.key));

  const pick = (id: string) => {
    if ((edited || Object.keys(tried).length) && !window.confirm("Tes changements ne sont pas gardés. Les laisser tomber ?")) return;
    setCurrent(id);
    setEdited(null);
    setTried({});
    setPlayNote("");
    setOpen(null);
    setName("");
  };
  const patch = (id: string, p: Partial<Slab>) => setEdited(slabs.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const add = () => {
    const id = `p-${newId()}`;
    setEdited([...slabs, { id, group: "", label: "Nouvelle plage", day: 3, ...EVENING[0], place: PLACES[0].name }]);
    setOpen(id);
  };

  async function send(body: Record<string, unknown>, ok: string): Promise<any | null> {
    setBusy(true);
    const res = await safeFetch("/api/admin/horaire-preliminaire", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ season: board.season, ...body }) });
    const json = await res.json().catch(() => null);
    setBusy(false);
    setStatus(res.ok ? { ok: true, text: ok } : { ok: false, text: json?.error ?? "Pas enregistré. Réessaie." });
    if (res.ok && json?.schedules) setSchedules(json.schedules);
    return res.ok ? json : null;
  }
  async function keep(asNew: boolean) {
    const r = await send({ action: "save", id: asNew ? undefined : version?.id, name: name.trim() || (asNew ? `${base.name}${version ? " (copie)" : ""}` : version?.name), slabs }, "Horaire gardé.");
    if (!r) return;
    setCurrent(r.id);
    setEdited(null);
    setName("");
  }
  const free = (id: string) => {
    const gone = views.find((v) => v.slab.id === id)!;
    const r = freeSlab(id, views, settings, ref.kind);
    setEdited(r.slabs);
    if (open === id) setOpen(null);
    const at = (x: Slab) => `${DAYS[x.day].toLowerCase()} ${timeLabel(x.start)}`;
    setPlayNote(r.to ? `Plage du ${at(gone.slab)} libérée : ses ${r.moved} filles vont le ${at(r.to)}, à ${r.to.place}.` : r.moved ? `Plage du ${at(gone.slab)} libérée, mais aucune autre plage de ${gone.slab.place} n'a assez de place pour ses ${r.moved} filles. Monte un maximum, ou remets comme avant.` : `Plage du ${at(gone.slab)} libérée.`);
  };
  /** Garde les maximums, puis l'horaire s'il a changé. */
  async function keepPlay() {
    for (const [key, max] of Object.entries(tried)) {
      if (!(await send({ action: "place", place: key, setting: { want: null, max } }, "Places gardées."))) return;
    }
    setTried({});
    if (edited) await keep(!version);
    setPlayNote("");
  }
  async function saveWeek(key: string, week: TeamWeek) {
    const before = weeks[key];
    setWeeks((w) => ({ ...w, [key]: week }));
    const sent = queue.current.then(() => postJson("/api/admin/clubs-joueuses", { action: "semaine", key, week }));
    queue.current = sent.catch(() => null);
    try {
      await sent;
      setStatus({ ok: true, text: "Soirs du club enregistrés. Les propositions sont recalculées." });
    } catch (e) {
      setWeeks((w) => ({ ...w, [key]: before ?? EMPTY_WEEK }));
      setStatus({ ok: false, text: e instanceof Error ? e.message : "Pas enregistré." });
    }
  }
  async function move(g: ClubGirl, tier: Tier) {
    const before = girls;
    setGirls(girls.map((x) => (x.playerId === g.playerId ? { ...x, tier } : x)));
    if (!(await send({ action: "tier", playerId: g.playerId, tier }, `${g.name} : ${TIER_LABEL[tier]}. Tout est recalculé.`))) setGirls(before);
  }
  async function apply() {
    const chosen = schedules.versions.find((v) => v.id === schedules.chosen);
    if (!chosen) return;
    const names = [...new Set(chosen.slabs.flatMap((x) => board.programs.find((p) => p.id === programFor(x, board.programs))?.name.trim() ?? []))];
    if (!names.length) return setStatus({ ok: false, text: "Aucun programme du lancement ne correspond à ces plages." });
    if (!window.confirm(`Mettre les jours, les heures et le lieu de « ${chosen.name} » dans : ${names.join(", ")} ? Les prix et les coûts ne changent pas.`)) return;
    await send({ action: "apply" }, `C'est dans tes programmes : ${names.join(", ")}.`);
  }

  /** Attendues, puis à ramener, puis les places qui restent ; la barre s'allonge quand la plage déborde. */
  const bar = (v: SlabView) => {
    const [max, back] = [maxOf(v.slab), v.potential.length];
    const all = Math.max(max, v.count + back, 1);
    return (
      <span className="ps-bar ps-seats" role="img" aria-label={`${v.count} attendues, ${back} à ramener, ${max} places`}>
        <i style={{ width: `${(v.count / all) * 100}%`, background: "var(--adm-accent)" }} />
        <i className="ps-back" style={{ width: `${(back / all) * 100}%` }} />
      </span>
    );
  };
  const weekGrid = (week: number | null) => (
    <div className="ps-week" key={week ?? 0}>
      {DAYS.map((d, i) => {
        const mine = views.filter((v) => v.slab.day === i);
        const dayPlaces = [...new Set(mine.map((v) => v.slab.place))];
        const isParallel = dayPlaces.length > 1;
        return (
          <div key={d} className="ps-day" data-empty={mine.length ? undefined : ""}>
            <div className="ps-day-head">
              <h3>{week === null ? d : `${d}, sem. ${week}`}</h3>
              {isParallel ? <span className="mda-pill" data-tone={PARALLEL_DAYS.includes(i) ? "good" : "warn"}>{dayPlaces.length} lieux</span> : null}
            </div>
            {mine.map((v) => {
              const closedHere = isClosedDay(v.slab.place, v.slab.day);
              return (
              <button key={v.slab.id} type="button" className="ps-slab" data-elite={v.slab.group.startsWith("elite") ? "" : undefined} data-closed={closedHere ? "" : undefined} aria-expanded={open === v.slab.id} onClick={() => setOpen(open === v.slab.id ? null : v.slab.id)}>
                <b>{span(v.slab.start, v.slab.end)}</b>
                <span><strong>{v.slab.label}</strong></span>
                <span>{v.slab.place}</span>
                {closedHere ? <span style={{ color: "var(--adm-bad)", fontWeight: 600 }}>Lieu fermé ce jour-là</span> : null}
                {v.slab.alterne ? <span><strong>{week === null ? "Une semaine sur deux : pratique, puis match de futsal" : week % 2 ? "Pratique de plus" : "Match de futsal"}</strong></span> : null}
                {v.count ? <span><strong>{v.count}</strong> attendue{s(v.count)}</span> : null}
                {v.potential.length ? <span className="ps-return"><strong>+ {v.potential.length}</strong> à ramener</span> : null}
                {week === null && !v.slab.alterne ? bar(v) : null}
                <span className="ps-soft">{v.slab.alterne ? "Les mêmes filles que leur plage de semaine" : (() => { const left = maxOf(v.slab) - v.count - v.potential.length; return left > 0 ? `${left} place${s(left)} à remplir sur ${maxOf(v.slab)}` : left === 0 ? `Plein : ${maxOf(v.slab)} places` : `${-left} de trop si toutes reviennent`; })()}</span>
                {v.girls.conflit.length ? <span style={{ color: "var(--adm-bad)" }}>{v.girls.conflit.length} en conflit</span> : null}
              </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );

  /** Le calendrier des clubs, à part du nôtre (JP, 26 déc. 2026) : il aide à bâtir l'horaire, il n'en fait pas partie. */
  const shown = known.filter((t) => !club || t.club === club);
  const clubGrid = (
    <div className="ps-week">
      {DAYS.map((d, i) => {
        const list = shown.filter((t) => weeks[t.key].days[i]).sort((a, b) => (weeks[a.key].hours[i]?.start ?? "99").localeCompare(weeks[b.key].hours[i]?.start ?? "99") || b.girls.length - a.girls.length);
        const taken = list.reduce((n, t) => n + t.girls.length, 0);
        return (
          <div key={d} className="ps-day">
            <h3>{d}</h3>
            <p className="ps-soft">{taken ? `${list.some((t) => weeks[t.key].guess || weeks[t.key].days[i] === "partie") ? "Jusqu'à " : ""}${taken} fille${s(taken)} prise${s(taken)}` : "Libre"}</p>
            {list.map((t) => {
              const h = weeks[t.key].hours[i];
              const use = weeks[t.key].days[i]!;
              return (
                <div key={t.key} className="ps-club" data-use={use} style={weeks[t.key].guess ? { borderStyle: "dashed" } : undefined}>
                  <Shield club={t.club} url={board.shields[t.club]} />
                  <span><strong>{t.club} {t.category}</strong>{h ? span(h.start, h.end) : "Heure à confirmer"}<br />{weeks[t.key].guess ? "Hypothèse, " : ""}{weeks[t.key].guess ? USE_LABEL[use].toLowerCase() : USE_LABEL[use]}, {t.girls.length} fille{s(t.girls.length)}</span>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
  // Les autres clubs des Laurentides, sans fille à nous pour l'instant : on peut quand même noter leurs soirs.
  const others = LAURENTIDES.filter((c) => !teams.some((t) => t.club === c)).flatMap((c) => [2016, 2015].map((year) => ({ key: teamKey(c, year, ref), year, category: categoryOf(year, ref), girls: [] as ClubGirl[], club: c })));
  const missing = teams.filter((t) => !isKnown(weeks[t.key]));

  const off = [...teams, ...others].filter((t) => weeks[t.key]?.off);

  const sel = views.find((v) => v.slab.id === open) ?? null;
  return (
    <div className="ps">
      <header>
        <p className="mda-eyebrow">Lancement · {board.season}</p>
        <h1 className="mda-h1">{view === "clubs" ? `Calendrier des clubs, ${summer ? "l'été" : "l'hiver"}` : "Propositions d'horaire"}</h1>
        <p className="mda-lead">
          {view === "clubs"
            ? `Quand nos filles sont prises par leur club, ${summer ? "l'été" : "l'hiver"}. Il sert à bâtir notre horaire. Connu pour ${knownGirls} de nos ${girls.length} filles, inscrites ou déjà passées chez nous.`
            : `Nos plages seulement : une semaine type pour ${counted} filles : nos ${enrolled} inscrites${counted > enrolled ? ` et ${counted - enrolled} autre${s(counted - enrolled)} qui ${counted - enrolled > 1 ? "ont" : "a"} répondu` : ""}. ${potential.length} autres ont rempli un formulaire, sont venues à l'essai ou sont des anciennes : elles sont dans leur plage, marquées « à ramener ». Les conflits se calculent avec le calendrier des clubs, connu pour ${knownCounted} d'entre elles.`}
        </p>
        <nav className="ps-row ps-noprint" aria-label="Saison" style={{ marginTop: 12 }}>
          {yearSeasons(ref).map((x) => <Link key={x} className={x === board.season ? "admin-btn-primary" : "admin-btn-ghost"} aria-current={x === board.season ? "page" : undefined} href={`/admin/lancement/horaire?saison=${encodeURIComponent(x)}${view === "clubs" ? "&vue=clubs" : ""}`}>{x}</Link>)}
        </nav>
        <div className="ps-row ps-noprint" role="group" aria-label="Calendrier" style={{ marginTop: 8 }}>
          {([["notre", "Notre horaire"], ["clubs", "Calendrier des clubs"]] as const).map(([k, label]) => <button key={k} type="button" className="ps-chip" aria-pressed={view === k} onClick={() => setView(k)}>{label}</button>)}
        </div>
      </header>

      {view === "notre" ? <>
      <section aria-label="Propositions et horaires gardés" className="ps-cards ps-noprint">
        {[...proposals.map((p) => ({ ...p, kept: false })), ...schedules.versions.map((v) => ({ ...v, why: schedules.chosen === v.id ? "L'horaire choisi." : "Horaire gardé.", kept: true }))].map((p) => {
          const t = totalsOf(p.slabs.map((x) => viewSlab(x, groups, weeks, ref)));
          return (
            <button key={p.id} type="button" className="ps-card" aria-pressed={current === p.id} onClick={() => pick(p.id)}>
              <strong>{schedules.chosen === p.id ? <Check size={16} aria-label="Choisi" style={{ verticalAlign: "-3px", color: "var(--adm-good)" }} /> : null} {p.name}</strong>
              {p.id === least ? <span className="mda-pill" data-tone="good">Le moins de conflits</span> : null}
              <small>{p.why}</small>
              <small>{t.conflit ? `${t.conflit} en conflit` : "Aucun conflit connu"}{t.selon ? `, ${t.selon} possible${s(t.selon)}` : ""}{t.inconnu ? `, ${t.inconnu} à vérifier` : ""}{t.oui + t.non ? ` · parents : ${t.oui} oui, ${t.non} non` : ""}</small>
            </button>
          );
        })}
      </section>

      <section className="mda-card" style={{ display: "grid", gap: 12, gridTemplateColumns: "minmax(0, 1fr)" }}>
        <div className="ps-row" style={{ justifyContent: "space-between" }}>
          <h2 className="mda-h2">{edited ? `${base.name}, modifié` : base.name}</h2>
          <div className="ps-row ps-noprint">
            <button type="button" className="admin-btn-ghost" aria-pressed={month} onClick={() => setMonth(!month)}>{month ? "Voir la semaine" : "Voir un mois type"}</button>
            <button type="button" className="admin-btn-ghost" onClick={add}><Plus size={16} aria-hidden /> Plage</button>
          </div>
        </div>
        <div className="ps-row ps-soft" aria-hidden>
          <span><i className="ps-dot" style={{ background: "var(--adm-accent)" }} />Attendues : {total.girls}</span>
          <span><i className="ps-dot ps-back" />À ramener : {views.reduce((n, v) => n + (v.slab.alterne ? 0 : v.potential.length), 0)}</span>
        </div>
        <div className="ps-row ps-soft" aria-hidden>
          {STATES.filter((x) => total[x.key]).map((x) => <span key={x.key}><i className="ps-dot" style={{ background: x.color }} />{x.label} : {total[x.key]}</span>)}
        </div>
        <div>{month ? [1, 2, 3, 4].map((w) => weekGrid(w)) : weekGrid(null)}</div>
        <div className="ps-rules"><span><strong>Repères {ref.kind === "hiver" ? "hiver" : "été"} :</strong> plafond {maxGirlsFor(ref.kind)} joueuses max par {ref.kind === "hiver" ? "gymnase" : "plage"}</span><span>· Rosemère fermé le mercredi</span><span>· Lundi : 2 lieux en parallèle possibles</span></div>
        {closedSlabs.length ? <p role="alert" style={{ color: "var(--adm-bad)", fontWeight: 600 }}>Lieu fermé : {closedSlabs.map((x) => `${x.label} (${x.place}, ${DAYS[x.day].toLowerCase()})`).join(", ")}. À déplacer sur un autre jour ou un autre lieu.</p> : null}
        {plannedParallel.length ? <p className="ps-soft">{plannedParallel.map((d) => DAYS[d]).join(", ")} : deux lieux en parallèle (prévu — deux équipes d&apos;éducateurs).</p> : null}
        {unplannedSplit.length ? <p style={{ color: "var(--adm-warn)" }}>{unplannedSplit.map((d) => DAYS[d]).join(", ")} : deux lieux en même temps, il faut deux équipes de coachs.</p> : null}
        {lone.length ? <p style={{ color: "var(--adm-warn)" }}>{lone.map((x) => `${DAYS[x.day]} à ${x.place}`).join(", ")} : un seul bloc ce soir-là, donc un terrain et des coachs pour une plage. <a href="#jouer">Libérer la plage</a></p> : null}
        {forgotten.length ? <p style={{ color: "var(--adm-bad)" }}>Sans plage : {forgotten.map((g) => `${g.label} (${g.girls.length} filles)`).join(", ")}.</p> : null}
        {slabs.some((x) => x.day === SUN && x.start >= "17:00") ? <p style={{ color: "var(--adm-warn)" }}>Dimanche soir : possible, mais pas recommandé.</p> : null}

        {sel ? (
          <div key={sel.slab.id} style={{ display: "grid", gap: 14, borderTop: "1px solid var(--adm-line)", paddingTop: 14 }}>
            <h3 style={{ fontSize: "1rem", fontWeight: 600 }}>{sel.slab.label}, {DAYS[sel.slab.day].toLowerCase()} {span(sel.slab.start, sel.slab.end)}</h3>
            {sel.count ? <p className="ps-soft">{sel.count} fille{s(sel.count)} sur {maxOf(sel.slab)} places{sel.count > maxOf(sel.slab) ? " : trop pour ce terrain" : ""}{sel.km !== null ? `, à ${sel.km} km en moyenne à vol d'oiseau` : ""}{sel.votes.oui + sel.votes.non ? `. Dans le sondage, ${sel.votes.oui} ont choisi cette plage et ${sel.votes.non} non` : ""}.</p> : <p className="ps-soft">Aucune fille connue : une plage pour de nouvelles familles.</p>}
            <div className="ps-form ps-noprint">
              <label>Groupe
                <select className="admin-input" value={sel.slab.group} onChange={(e) => patch(sel.slab.id, { group: e.target.value, label: groups.find((g) => g.key === e.target.value)?.label ?? sel.slab.label })}>
                  <option value="">Nouvelles familles</option>
                  {groups.map((g) => <option key={g.key} value={g.key}>{g.label} ({g.girls.length})</option>)}
                </select>
              </label>
              <label>Nom de la plage<input className="admin-input" value={sel.slab.label} maxLength={80} onChange={(e) => patch(sel.slab.id, { label: e.target.value })} /></label>
              <label>Jour
                <select className="admin-input" value={sel.slab.day} onChange={(e) => patch(sel.slab.id, { day: Number(e.target.value) })}>{DAYS.map((d, i) => <option key={d} value={i}>{d}{isClosedDay(sel.slab.place, i) ? ` (fermé à ${sel.slab.place})` : ""}</option>)}</select>
              </label>
              <label>Bloc
                <select className="admin-input" value={[...EVENING, ...SUNDAY].some((b) => b.start === sel.slab.start && b.end === sel.slab.end) ? `${sel.slab.start}|${sel.slab.end}` : ""} onChange={(e) => { const [start, end] = e.target.value.split("|"); if (end) patch(sel.slab.id, { start, end }); }}>
                  <option value="">Autre heure</option>
                  {[...EVENING, ...SUNDAY].map((b) => <option key={b.start} value={`${b.start}|${b.end}`}>{span(b.start, b.end)}</option>)}
                </select>
              </label>
              <label>Début<input type="time" className="admin-input" value={sel.slab.start} onChange={(e) => e.target.value && patch(sel.slab.id, { start: e.target.value })} /></label>
              <label>Fin<input type="time" className="admin-input" value={sel.slab.end} onChange={(e) => e.target.value && patch(sel.slab.id, { end: e.target.value })} /></label>
              <label>Rythme
                <select className="admin-input" value={sel.slab.alterne ? "alterne" : ""} onChange={(e) => patch(sel.slab.id, { alterne: e.target.value ? true : undefined })}>
                  <option value="">Chaque semaine, une pratique</option>
                  <option value="alterne">Une semaine sur deux : pratique, puis match de futsal</option>
                </select>
              </label>
              <label>Ville du terrain<input className="admin-input" list="ps-places" value={sel.slab.place} maxLength={60} onChange={(e) => patch(sel.slab.id, { place: e.target.value })} /></label>
              <datalist id="ps-places">{[...PLACES.map((p) => p.name), "Montréal", "Laval", "Saint-Eustache", "Prévost", "Terrebonne"].map((p) => <option key={p} value={p} />)}</datalist>
            </div>
            {sel.slab.end <= sel.slab.start ? <p role="alert" style={{ color: "var(--adm-bad)" }}>La fin vient avant le début : cette plage ne sera pas gardée.</p> : null}
            <div className="ps-states">
              {STATES.map((x) => ({ ...x, sure: sel.girls[x.key], back: sel.potential.filter((g) => girlState(g, sel.slab, weeks, ref) === x.key) })).filter((x) => x.sure.length + x.back.length).map((x) => (
                <div key={x.key}>
                  <strong><i className="ps-dot" style={{ background: x.color }} />{x.label} ({x.sure.length}{x.back.length ? ` + ${x.back.length} à ramener` : ""})</strong>
                  <ul>{[...x.sure, ...x.back].sort((a, b) => Number(isPotential(a)) - Number(isPotential(b)) || a.name.localeCompare(b.name, "fr")).map((g) => (
                    <li key={g.playerId}>
                      {isPotential(g) ? <span className="ps-tag">À ramener</span> : null}{g.name} <span className="ps-soft">{g.club === NO_CLUB ? "aucun club" : `${g.club ?? "club à noter"} ${g.year ?? ""}`}{g.link ? `, ${LINK_LABEL[g.link]}` : ""}{g.link && g.p1 ? ", P1 à essayer" : ""}{maybeSemi(g) ? ", 2013 ou 2014 à vérifier" : ""}</span>
                      <select className="ps-move ps-noprint" aria-label={`Groupe de ${g.name}`} value={tierOf(g)} disabled={busy} onChange={(e) => move(g, e.target.value as Tier)}>{(Object.keys(TIER_LABEL) as Tier[]).map((k) => <option key={k} value={k}>{TIER_LABEL[k]}</option>)}</select>
                    </li>
                  ))}</ul>
                </div>
              ))}
            </div>
            <div className="ps-noprint"><button type="button" className="admin-btn-ghost" onClick={() => { setEdited(slabs.filter((x) => x.id !== sel.slab.id)); setOpen(null); }}>Enlever cette plage</button></div>
          </div>
        ) : <p className="ps-soft ps-noprint">Touche une plage pour voir ses filles, son heure et son lieu.</p>}
      </section>

      <PrelimPlay
        views={views} places={settings} seasonKind={ref.kind} before={playTotals(kept, board.programs, schedules.places, ref)} after={playTotals(views, board.programs, settings, ref)}
        forgotten={forgotten.reduce((n, g) => n + g.girls.filter((x) => !isPotential(x)).length, 0)} dirty={Boolean(edited) || Object.keys(tried).length > 0} busy={busy} note={playNote}
        onMax={(key, max) => setTried((t) => { const next = { ...t, [key]: max }; if (maxFor({ place: key.slice(0, key.lastIndexOf("|")), day: Number(key.slice(key.lastIndexOf("|") + 1)) }, schedules.places, ref.kind) === max) delete next[key]; return next; })}
        onStart={(key, start) => { const next = shiftNight(slabs, key, start); if (next !== slabs) setEdited(next); }}
        onFree={free} onReset={() => { setEdited(null); setTried({}); setPlayNote(""); setOpen(null); }} onKeep={keepPlay}
      />

      {fill.rows.length ? (
        <section className="mda-card" id="remplir">
          <h2 className="mda-h2">Les places à remplir</h2>
          <p style={{ margin: "4px 0" }}><b className="ps-num">{fill.seats}</b> filles peuvent entrer dans tes programmes.</p>
          <p className="ps-soft">{fill.enrolled} de nos inscrites d&apos;aujourd&apos;hui ont déjà une plage. Même si elles reviennent toutes, il reste <b>{fill.toFill} places à remplir</b>{!fill.pooled && fill.inSchedule.seats < fill.seats ? `, dont ${fill.inSchedule.toFill} dans cet horaire (${fill.inSchedule.seats} places) et ${fill.toFill - fill.inSchedule.toFill} dans des programmes qui n'ont pas encore de plage` : ""}.</p>
          <div className="ps-fill">
            {fill.rows.map((r) => (
              <div key={r.id}>
                <p><strong>{r.name}</strong> <span className="ps-soft">{r.seats} places</span></p>
                {fill.pooled ? null : <span className="ps-bar" style={{ height: 12 }} role="img" aria-label={`${r.enrolled} inscrites cette saison, ${r.known} autres filles connues, ${r.seats} places`}>
                  <i style={{ width: `${Math.min(100, (r.enrolled / r.seats) * 100)}%`, background: "var(--adm-accent)" }} />
                  <i style={{ width: `${Math.max(0, Math.min(100 - (r.enrolled / r.seats) * 100, (r.known / r.seats) * 100))}%`, background: "color-mix(in srgb, var(--adm-accent) 35%, var(--adm-surface-2))" }} />
                </span>}
                {fill.pooled ? null : <p className="ps-soft">{r.slabs ? <>{r.enrolled} inscrite{s(r.enrolled)} aujourd&apos;hui{r.known ? `, ${r.known} autre${s(r.known)} déjà passée${s(r.known)} chez nous` : ""}. </> : "Pas encore de plage dans cet horaire. "}<b>{r.toFill ? `${r.toFill} à trouver` : `Plein${r.enrolled > r.seats ? ` : ${r.enrolled - r.seats} de trop` : ""}`}</b></p>}
              </div>
            ))}
          </div>
          <p className="ps-soft">{fill.pooled ? "Ces programmes se donnent dans les mêmes plages : les filles sont comptées une fois pour l'ensemble." : "Le pâle : des filles déjà passées chez nous, surtout du Potentiel."} Les camps sont à part. <Link href="/admin/relances/prospects">Voir qui appeler</Link></p>
        </section>
      ) : null}

      {summer ? null : (() => {
        const eliteViews = views.filter((v) => v.slab.alterne);
        const elite = groups.filter((g) => g.elite).reverse();
        const day = eliteViews[0]?.slab.day;
        const days = day === 5 || day === 6 ? weekendDays(board.season, day) : [];
        const matches = days.filter((d) => d.kind === "match");
        const long = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
        return (
          <section className="mda-card" id="elite" style={{ scrollMarginTop: 80, display: "grid", gap: 14, gridTemplateColumns: "minmax(0, 1fr)" }}>
            <div>
              <h2 className="mda-h2">Le programme élite</h2>
              <p className="ps-soft">Chaque groupe a une pratique par semaine, une pratique de plus aux 2 semaines, et des matchs amicaux de futsal à 5 contre 5, à dates fixes.</p>
            </div>
            <div className="ps-places">
              {elite.map((g) => {
                const sure = g.girls.filter((x) => !isPotential(x)).length;
                return (
                  <div key={g.key}>
                    <h3>{g.label}</h3>
                    <p><b className="ps-num">{sure}</b> sur {GROUP_GOAL}</p>
                    <span className="ps-bar" style={{ height: 12 }} role="img" aria-label={`${sure} filles sur ${GROUP_GOAL}`}><i style={{ width: `${Math.min(100, (sure / GROUP_GOAL) * 100)}%`, background: "var(--adm-accent)" }} /></span>
                    <p className="ps-soft">{sure >= GROUP_GOAL ? "Plein." : `${GROUP_GOAL - sure} à trouver.`} Une fois plein : {futsalTeams(GROUP_GOAL)} équipes de futsal de {FUTSAL_TEAM}.</p>
                  </div>
                );
              })}
            </div>
            {matches.length ? <>
              <div>
                <h3 style={{ fontSize: "1rem", fontWeight: 600 }}>{matches.length} journées de match, {DAYS[day!].toLowerCase()} {span(eliteViews.map((v) => v.slab.start).sort()[0], eliteViews.map((v) => v.slab.end).sort().at(-1)!)}</h3>
                <p className="ps-soft">Les {days.length - matches.length} autres {DAYS[day!].toLowerCase()}s sont la pratique de plus. Sans {HOLIDAYS.map((h) => `le ${h.label}`).join(" ni ").replace("le relâche", "la relâche")}. Dates à confirmer avec le gymnase et les équipes invitées.</p>
              </div>
              <ol className="ps-dates">{matches.map((d) => <li key={d.date}>{long(d.date)}</li>)}</ol>
              <p className="ps-soft">Dans une plage de 1 h 25 : 4 matchs de 18 minutes. Nos deux équipes du groupe reçoivent une ou deux équipes invitées, donc chaque fille joue beaucoup, même si une équipe annule.</p>
            </> : <p style={{ color: "var(--adm-warn)" }}>Aucune plage en alternance la fin de semaine : les dates de match ne peuvent pas être proposées.</p>}
          </section>
        );
      })()}

      {semi.length ? (
        <section className="mda-card" id="semi-prive" style={{ scrollMarginTop: 80 }}>
          <h2 className="mda-h2">Semi-privé, 2011 à 2013</h2>
          <p style={{ margin: "4px 0" }}><b className="ps-num">{semi.length}</b> fille{s(semi.length)}, pas comptée{s(semi.length)} dans les groupes.</p>
          <p className="ps-soft">Leur programme à elles. Le jour et l&apos;heure restent à choisir : {semi.map((g) => `${g.name} (${g.year ?? "année à noter"}${g.club && g.club !== NO_CLUB ? `, ${g.club}` : ""})`).join(", ")}.</p>
        </section>
      ) : null}

      {potential.length ? (
        <section className="mda-card" id="potentiel" style={{ scrollMarginTop: 80 }}>
          <h2 className="mda-h2">Potentiel</h2>
          <p style={{ margin: "4px 0" }}><b className="ps-num">{potential.length}</b> filles qu&apos;on peut ramener.</p>
          <p className="ps-soft" style={{ marginBottom: 12 }}>Elles nous connaissent, mais personne n&apos;a dit qu&apos;elles seraient là. Chacune est montrée dans sa plage, à part des filles attendues. C&apos;est à elles que la promo parle en premier. <Link href="/admin/relances/carnet">Trouver leurs parents</Link></p>
          <div className="ps-states">
            {POTENTIAL.map(([link, label]) => {
              const mine = potential.filter((g) => g.link === link).sort((a, b) => a.name.localeCompare(b.name, "fr"));
              return mine.length ? (
                <details key={link} open={link !== "contact"}>
                  <summary><strong>{label} ({mine.length})</strong></summary>
                  <ul>{mine.map((g) => {
                    const v = views.find((x) => x.potential.includes(g));
                    return <li key={g.playerId}>{g.name} <span className="ps-soft">{g.year ?? (maybeSemi(g) ? "2013 ou 2014, à vérifier" : "année à noter")}{g.club && g.club !== NO_CLUB ? `, ${g.club}` : ""}{v ? ` (${DAYS[v.slab.day].toLowerCase()} ${timeLabel(v.slab.start)}, ${v.slab.place})` : ""}</span></li>;
                  })}</ul>
                </details>
              ) : null;
            })}
          </div>
        </section>
      ) : null}

      <section className="mda-card" id="places">
        <h2 className="mda-h2">Les places, lieu par lieu</h2>
        <p className="ps-soft" style={{ marginBottom: 8 }}>« Places voulues » : combien de filles tu veux à ce lieu, tous les soirs ensemble. « Maximum » : combien le terrain en accueille en même temps.</p>
        <div className="ps-places">
          {places.map((x) => (
            <div key={x.place}>
              <h3>{x.place}</h3>
              <p><b className="ps-num">{x.girls}</b> fille{s(x.girls)} placée{s(x.girls)}{x.want ? ` sur ${x.want} place${s(x.want)} voulue${s(x.want)}` : ""}</p>
              <span className="ps-bar" role="img" aria-label={`${x.girls} filles, ${x.want} places voulues, ${x.room} au maximum dans la semaine`} style={{ height: 12, position: "relative" }}>
                <i style={{ width: `${Math.min(100, (x.girls / Math.max(x.room, x.want, 1)) * 100)}%`, background: x.girls > x.room ? "var(--adm-bad)" : "var(--adm-accent)" }} />
                {x.want ? <i style={{ position: "absolute", left: `calc(${Math.min(100, (x.want / Math.max(x.room, x.want, 1)) * 100)}% - 2px)`, width: 3, background: "var(--adm-text)" }} /> : null}
              </span>
              <p className="ps-soft">Au plus {x.room} dans la semaine, en {x.slabs} plage{s(x.slabs)}{(() => { const own = [...new Map(views.filter((v) => v.slab.place === x.place && settings[eveningKey(v.slab)]?.max).map((v) => [v.slab.day, v.slab])).values()]; return own.length ? ` (${own.map((y) => `${DAYS[y.day].toLowerCase()} : ${maxOf(y)} par plage`).join(", ")})` : ""; })()}. Le trait noir : tes places voulues.</p>
              <div className="ps-form ps-noprint">
                {(["want", "max"] as const).map((k) => (
                  <label key={k}>{k === "want" ? "Places voulues" : "Maximum en même temps"}
                    <input key={`${x.want}|${x.max}`} type="number" min={1} max={1000} inputMode="numeric" className="admin-input" defaultValue={x[k] || ""} disabled={busy}
                      onBlur={(e) => { const n = e.target.value ? Math.round(Number(e.target.value)) : null; const old = schedules.places[x.place] ?? { want: null, max: null }; if (n !== (x[k] || null)) void send({ action: "place", place: x.place, setting: { ...old, [k]: n } }, `${x.place} : enregistré.`); }} />
                  </label>
                ))}
              </div>
              {x.wantGuessed || x.maxGuessed ? <p className="ps-soft">À confirmer : {[x.wantGuessed ? "les places viennent de tes programmes du lancement" : "", x.maxGuessed ? (ref.kind === "hiver" ? "le maximum est notre plafond de 12 joueuses par gymnase" : "le maximum est notre règle de 10 par côté (20), pas celle du terrain") : ""].filter(Boolean).join(" ; ")}.</p> : null}
              {x.moreSlabs ? <p style={{ color: "var(--adm-warn)" }}>Il manque {x.moreSlabs} plage{s(x.moreSlabs)} pour offrir {x.want} places.</p> : null}
              {x.full.length ? <p style={{ color: "var(--adm-bad)" }}>Trop de filles : {x.full.map((id) => views.find((v) => v.slab.id === id)!).map((v) => `${DAYS[v.slab.day].toLowerCase()} ${span(v.slab.start, v.slab.end)} (${v.count})`).join(", ")}.</p> : null}
            </div>
          ))}
        </div>
      </section>

      <section className="mda-card ps-noprint" style={{ display: "grid", gap: 10 }}>
        <h2 className="mda-h2">Garder cet horaire</h2>
        <div className="ps-form">
          <label>Son nom<input className="admin-input" value={name} placeholder={version?.name ?? base.name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
        </div>
        <div className="ps-row">
          {version ? <button type="button" className="admin-btn-primary" disabled={busy || (!edited && !name.trim())} onClick={() => keep(false)}>Enregistrer les changements</button> : null}
          <button type="button" className={version ? "admin-btn-ghost" : "admin-btn-primary"} disabled={busy} onClick={() => keep(true)}>{version ? "Garder une copie" : "Garder cet horaire"}</button>
          {version && !edited ? (schedules.chosen === version.id ? <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => send({ action: "choose", id: null }, "Plus aucun horaire choisi.")}>Ne plus le choisir</button> : <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => send({ action: "choose", id: version.id }, `« ${version.name} » est ton horaire.`)}>C&apos;est celui-là</button>) : null}
          {canApply && version && schedules.chosen === version.id && !edited ? <button type="button" className="admin-btn-ghost" disabled={busy} onClick={apply}>Mettre dans mes programmes</button> : null}
          {version ? <button type="button" className="admin-btn-ghost" disabled={busy} onClick={async () => { if (window.confirm(`Effacer « ${version.name} » ?`) && (await send({ action: "delete", id: version.id }, "Horaire effacé."))) { setCurrent("semaine"); setEdited(null); setOpen(null); } }}>Effacer</button> : null}
          <PrintButton label="Imprimer" />
        </div>
        <p role="status" aria-live="polite" style={{ minHeight: "1.4em", color: status?.ok === false ? "var(--adm-bad)" : "var(--adm-good)" }}>{status?.text}</p>
      </section>

      <section className="mda-card">
        <h2 className="mda-h2" style={{ marginBottom: 8 }}>{summer ? "Les terrains à trouver" : "Les gymnases à trouver"}</h2>
        <table className="ps-table">
          <thead><tr><th>Quand</th><th>Où</th><th>Terrain</th><th>Filles en même temps</th></tr></thead>
          <tbody>
            {fields.map((f) => (
              <tr key={f.key}>
                <td><strong>{DAYS[f.day]}</strong>, {span(f.start, f.end)} ({f.hours.toLocaleString("fr-CA", { maximumFractionDigits: 1 })} h)</td>
                <td>{f.place}</td>
                <td>{f.size}</td>
                <td>{f.peak ? `${f.peak} fille${s(f.peak)}` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      </> : <>
      <section className="mda-card" style={{ display: "grid", gap: 12, gridTemplateColumns: "minmax(0, 1fr)" }}>
        <div className="ps-row ps-noprint" role="group" aria-label="Choisir un club">
          <button type="button" className="ps-chip" aria-pressed={!club} onClick={() => setClub(null)}>Tous les clubs</button>
          {[...new Set(known.map((t) => t.club))].map((c) => <button key={c} type="button" className="ps-chip" aria-pressed={club === c} onClick={() => setClub(club === c ? null : c)}><Shield club={c} url={board.shields[c]} />{c}</button>)}
        </div>
        {clubGrid}
        <p className="ps-soft">« Selon le niveau » : une 2e ou 3e pratique du groupe élite. Elle compte comme obligatoire, parce que la plupart de nos filles jouent élite dans leur club. « Hypothèse » : pas confirmé par le club, compté comme un conflit possible.</p>
        {off.length ? <p className="ps-soft">Pas de programme cette saison : {off.map((t) => `${t.club} ${t.category}${weeks[t.key].guess ? " (hypothèse)" : ""}`).join(", ")}.</p> : null}
        {missing.length ? <p style={{ color: "var(--adm-warn)" }}>À trouver encore : {missing.map((t) => `${t.club} ${t.year ? t.category : "(année à compléter)"} (${t.girls.length})`).join(", ")}.</p> : null}
        <p role="status" aria-live="polite" style={{ color: status?.ok === false ? "var(--adm-bad)" : "var(--adm-good)" }}>{status?.text}</p>
      </section>

      <section className="mda-card ps-noprint" id="soirs">
        <h2 className="mda-h2">Changer ou ajouter les soirs d&apos;un club</h2>
        <p className="ps-soft" style={{ margin: "4px 0 10px" }}>Les équipes où on a le plus de filles d&apos;abord. Touche un jour : pratique, puis selon le niveau, puis match, puis libre. Une pratique sans heure prend toute la soirée ; un match sans heure compte comme un conflit possible dans la journée. Le soir, il ne gêne pas : dans la ligue des Laurentides, tous les matchs sont finis à 16 h. <Link href="/admin/saison">Changer le club d&apos;une fille</Link> : Saison en cours, Clubs des filles.</p>
        <div className="ps-teams">
          {[...teams, ...others].map((t) => {
            const w = weeks[t.key];
            const done = isKnown(w);
            return (
              <details key={t.key}>
                <summary>
                  <Shield club={t.club} url={board.shields[t.club]} />
                  <span><strong>{t.club} {t.year ? t.category : "(année à compléter)"}</strong> <span className="ps-soft">{t.year ? `nées en ${t.year}, ` : ""}{t.girls.length} fille{s(t.girls.length)}</span></span>
                  <span className="ps-soft" style={{ flex: "none" }}>{done ? `${w.guess ? "hypothèse : " : ""}` + (w.off ? "pas de programme" : w.days.flatMap((x, i) => (x ? [DAYS[i].slice(0, 3).toLowerCase()] : [])).join(", ")) : "à noter"}</span>
                </summary>
                <div style={{ padding: "4px 0 14px", display: "grid", gap: 8 }}>
                  <ClubWeekEditor label={`Soirs de ${t.club} ${t.category}`} week={w ?? EMPTY_WEEK} onSave={(week) => saveWeek(t.key, week)} />
                  {w?.note ? <p className="ps-soft">Source : {w.note}</p> : null}
                  <p className="ps-soft">{t.girls.map((g) => g.name).join(", ")}</p>
                </div>
              </details>
            );
          })}
        </div>
      </section>
      </>}
    </div>
  );
}
