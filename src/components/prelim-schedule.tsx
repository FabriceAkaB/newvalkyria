"use client";

import "./prelim-schedule.css";

import { Check, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import { ClubWeekEditor } from "@/components/club-week-editor";
import { PrintButton } from "@/components/print-button";
import { postJson, safeFetch } from "@/lib/admin-post";
import { initials } from "@/lib/club-map-core";
import { timeLabel } from "@/lib/launch-schedule";
import { newId } from "@/lib/new-id";
import { DAYS, EMPTY_WEEK, groupByClub, NO_CLUB, type ClubGirl, type TeamWeek } from "@/lib/player-clubs";
import { buildGroups, EVENING, fieldNeeds, MAX_GIRLS, PLACES, programFor, propose, splitDays, SUN, SUNDAY, totalsOf, viewSlab, type GirlState, type SeasonSchedules, type Slab, type SlabView } from "@/lib/prelim-schedule";
import type { PrelimBoard } from "@/lib/prelim-schedule-repo";

const STATES: { key: GirlState; label: string; color: string }[] = [
  { key: "libre", label: "Libres", color: "var(--adm-good)" },
  { key: "serre", label: "Même jour, autre heure", color: "var(--adm-warn)" },
  { key: "conflit", label: "En conflit avec le club", color: "var(--adm-bad)" },
  { key: "inconnu", label: "Soirs du club à noter", color: "var(--adm-text-3)" }
];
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
export function PrelimScheduleBoard({ board }: { board: PrelimBoard }) {
  const [weeks, setWeeks] = useState<Record<string, TeamWeek>>(board.weeks);
  const [schedules, setSchedules] = useState<SeasonSchedules>(board.schedules);
  const groups = useMemo(() => buildGroups(board.girls), [board.girls]);
  const proposals = useMemo(() => propose(groups, weeks), [groups, weeks]);
  const [current, setCurrent] = useState<string>(board.schedules.chosen ?? board.schedules.versions[0]?.id ?? "semaine");
  /** Changements pas encore gardés ; null = la proposition ou la version telle quelle. */
  const [edited, setEdited] = useState<Slab[] | null>(null);
  const [name, setName] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [month, setMonth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const version = schedules.versions.find((v) => v.id === current) ?? null;
  const base = version ?? proposals.find((p) => p.id === current) ?? proposals[0];
  const slabs = order(edited ?? base.slabs);
  const views = slabs.map((x) => viewSlab(x, groups, weeks));
  const total = totalsOf(views);
  const fields = fieldNeeds(views);
  const split = splitDays(slabs);
  const { clubs } = useMemo(() => groupByClub(board.girls), [board.girls]);
  const teams = useMemo(() => clubs.filter((c) => c.club !== NO_CLUB).flatMap((c) => c.teams.map((t) => ({ ...t, club: c.club }))).sort((a, b) => b.girls.length - a.girls.length), [clubs]);
  const known = teams.filter((t) => weeks[t.key]?.days.some(Boolean));
  const knownGirls = known.reduce((n, t) => n + t.girls.length, 0);
  const placed = new Set(slabs.map((x) => x.group));
  const forgotten = groups.filter((g) => g.girls.length && !placed.has(g.key));

  const pick = (id: string) => {
    if (edited && !window.confirm("Tes changements ne sont pas gardés. Les laisser tomber ?")) return;
    setCurrent(id);
    setEdited(null);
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
  async function apply() {
    const chosen = schedules.versions.find((v) => v.id === schedules.chosen);
    if (!chosen) return;
    const names = [...new Set(chosen.slabs.flatMap((x) => board.programs.find((p) => p.id === programFor(x, board.programs))?.name.trim() ?? []))];
    if (!names.length) return setStatus({ ok: false, text: "Aucun programme du lancement ne correspond à ces plages." });
    if (!window.confirm(`Mettre les jours, les heures et le lieu de « ${chosen.name} » dans : ${names.join(", ")} ? Les prix et les coûts ne changent pas.`)) return;
    await send({ action: "apply" }, `C'est dans tes programmes : ${names.join(", ")}.`);
  }

  const bar = (v: SlabView) => (
    <span className="ps-bar" role="img" aria-label={STATES.map((x) => `${v.girls[x.key].length} ${x.label.toLowerCase()}`).join(", ")}>
      {STATES.map((x) => (v.girls[x.key].length ? <i key={x.key} style={{ width: `${(v.girls[x.key].length / v.count) * 100}%`, background: x.color }} /> : null))}
    </span>
  );
  const clubsOf = (girls: ClubGirl[]) => {
    const n = new Map<string, number>();
    for (const g of girls) if (g.club && g.club !== NO_CLUB) n.set(g.club, (n.get(g.club) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]);
  };
  const allOf = (v: SlabView) => STATES.flatMap((x) => v.girls[x.key]);

  const weekGrid = (week: number | null) => (
    <div className="ps-week" key={week ?? 0}>
      {DAYS.map((d, i) => {
        const mine = views.filter((v) => v.slab.day === i);
        const theirs = known.filter((t) => weeks[t.key].days[i]).sort((a, b) => (weeks[a.key].hours[i]?.start ?? "99").localeCompare(weeks[b.key].hours[i]?.start ?? "99"));
        return (
          <div key={d} className="ps-day" data-empty={!mine.length && !theirs.length ? "" : undefined}>
            <h3>{week === null ? d : `${d}, sem. ${week}`}</h3>
            {mine.map((v) => (
              <button key={v.slab.id} type="button" className="ps-slab" data-elite={v.slab.group.startsWith("elite") ? "" : undefined} aria-expanded={open === v.slab.id} onClick={() => setOpen(open === v.slab.id ? null : v.slab.id)}>
                <b>{span(v.slab.start, v.slab.end)}</b>
                <span><strong>{v.slab.label}</strong></span>
                <span>{v.slab.place}{v.count ? ` · ${v.count} fille${s(v.count)}` : ""}</span>
                {week === null && v.count ? (
                  <>
                    {bar(v)}
                    <span className="ps-shields">{clubsOf(allOf(v)).slice(0, 5).map(([c]) => <Shield key={c} club={c} url={board.shields[c]} />)}</span>
                  </>
                ) : null}
              </button>
            ))}
            {week === null ? theirs.map((t) => {
              const h = weeks[t.key].hours[i];
              return (
                <div key={t.key} className="ps-club">
                  <Shield club={t.club} url={board.shields[t.club]} />
                  <span><strong>{t.club} {t.year ?? ""}</strong>{weeks[t.key].days[i] === "match" ? "Match" : "Pratique"}{h ? `, ${span(h.start, h.end)}` : ""}</span>
                </div>
              );
            }) : null}
          </div>
        );
      })}
    </div>
  );

  const sel = views.find((v) => v.slab.id === open) ?? null;
  return (
    <div className="ps">
      <header>
        <p className="mda-eyebrow">Lancement · {board.season}</p>
        <h1 className="mda-h1">Horaire préliminaire</h1>
        <p className="mda-lead">
          Une semaine type, bâtie sur nos {board.girls.length} filles d&apos;aujourd&apos;hui. {knownGirls ? `Les soirs de club sont connus pour ${knownGirls} d'entre elles.` : "Les soirs des clubs ne sont pas encore notés : pour l'instant, les propositions suivent la distance et les votes des parents."}
        </p>
      </header>

      <section aria-label="Propositions et horaires gardés" className="ps-cards ps-noprint">
        {[...proposals.map((p) => ({ ...p, kept: false })), ...schedules.versions.map((v) => ({ ...v, why: schedules.chosen === v.id ? "L'horaire choisi." : "Horaire gardé.", kept: true }))].map((p) => {
          const t = totalsOf(p.slabs.map((x) => viewSlab(x, groups, weeks)));
          return (
            <button key={p.id} type="button" className="ps-card" aria-pressed={current === p.id} onClick={() => pick(p.id)}>
              <strong>{schedules.chosen === p.id ? <Check size={16} aria-label="Choisi" style={{ verticalAlign: "-3px", color: "var(--adm-good)" }} /> : null} {p.name}</strong>
              <small>{p.why}</small>
              <small>{t.conflit ? `${t.conflit} en conflit` : "Aucun conflit connu"}{t.inconnu ? `, ${t.inconnu} à vérifier` : ""}{t.oui + t.non ? ` · parents : ${t.oui} oui, ${t.non} non` : ""}</small>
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
          {STATES.filter((x) => total[x.key]).map((x) => <span key={x.key}><i className="ps-dot" style={{ background: x.color }} />{x.label} : {total[x.key]}</span>)}
        </div>
        <div>{month ? [1, 2, 3, 4].map((w) => weekGrid(w)) : weekGrid(null)}</div>
        {split.length ? <p style={{ color: "var(--adm-warn)" }}>{split.map((d) => DAYS[d]).join(", ")} : deux lieux en même temps, il faut deux équipes de coachs.</p> : null}
        {forgotten.length ? <p style={{ color: "var(--adm-bad)" }}>Sans plage : {forgotten.map((g) => `${g.label} (${g.girls.length} filles)`).join(", ")}.</p> : null}
        {slabs.some((x) => x.day === SUN && x.start >= "17:00") ? <p style={{ color: "var(--adm-warn)" }}>Dimanche soir : possible, mais pas recommandé.</p> : null}

        {sel ? (
          <div key={sel.slab.id} style={{ display: "grid", gap: 14, borderTop: "1px solid var(--adm-line)", paddingTop: 14 }}>
            <h3 style={{ fontSize: "1rem", fontWeight: 600 }}>{sel.slab.label}, {DAYS[sel.slab.day].toLowerCase()} {span(sel.slab.start, sel.slab.end)}</h3>
            {sel.count ? <p className="ps-soft">{sel.count} fille{s(sel.count)} sur {MAX_GIRLS} places{sel.tooMany ? " : trop pour 10 par côté" : ""}{sel.km !== null ? `, à ${sel.km} km en moyenne à vol d'oiseau` : ""}{sel.votes.oui + sel.votes.non ? `. Dans le sondage, ${sel.votes.oui} ont choisi cette plage et ${sel.votes.non} non` : ""}.</p> : <p className="ps-soft">Aucune fille connue : une plage pour de nouvelles familles.</p>}
            <div className="ps-form ps-noprint">
              <label>Groupe
                <select className="admin-input" value={sel.slab.group} onChange={(e) => patch(sel.slab.id, { group: e.target.value, label: groups.find((g) => g.key === e.target.value)?.label ?? sel.slab.label })}>
                  <option value="">Nouvelles familles</option>
                  {groups.map((g) => <option key={g.key} value={g.key}>{g.label} ({g.girls.length})</option>)}
                </select>
              </label>
              <label>Nom de la plage<input className="admin-input" value={sel.slab.label} maxLength={80} onChange={(e) => patch(sel.slab.id, { label: e.target.value })} /></label>
              <label>Jour
                <select className="admin-input" value={sel.slab.day} onChange={(e) => patch(sel.slab.id, { day: Number(e.target.value) })}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
              </label>
              <label>Bloc
                <select className="admin-input" value={[...EVENING, ...SUNDAY].some((b) => b.start === sel.slab.start && b.end === sel.slab.end) ? `${sel.slab.start}|${sel.slab.end}` : ""} onChange={(e) => { const [start, end] = e.target.value.split("|"); if (end) patch(sel.slab.id, { start, end }); }}>
                  <option value="">Autre heure</option>
                  {[...EVENING, ...SUNDAY].map((b) => <option key={b.start} value={`${b.start}|${b.end}`}>{span(b.start, b.end)}</option>)}
                </select>
              </label>
              <label>Début<input type="time" className="admin-input" value={sel.slab.start} onChange={(e) => e.target.value && patch(sel.slab.id, { start: e.target.value })} /></label>
              <label>Fin<input type="time" className="admin-input" value={sel.slab.end} onChange={(e) => e.target.value && patch(sel.slab.id, { end: e.target.value })} /></label>
              <label>Ville du terrain<input className="admin-input" list="ps-places" value={sel.slab.place} maxLength={60} onChange={(e) => patch(sel.slab.id, { place: e.target.value })} /></label>
              <datalist id="ps-places">{[...PLACES.map((p) => p.name), "Montréal", "Laval", "Saint-Eustache", "Prévost", "Terrebonne"].map((p) => <option key={p} value={p} />)}</datalist>
            </div>
            {sel.slab.end <= sel.slab.start ? <p role="alert" style={{ color: "var(--adm-bad)" }}>La fin vient avant le début : cette plage ne sera pas gardée.</p> : null}
            <div className="ps-states">
              {STATES.filter((x) => sel.girls[x.key].length).map((x) => (
                <div key={x.key}>
                  <strong><i className="ps-dot" style={{ background: x.color }} />{x.label} ({sel.girls[x.key].length})</strong>
                  <ul>{[...sel.girls[x.key]].sort((a, b) => a.name.localeCompare(b.name, "fr")).map((g) => <li key={g.playerId}>{g.name} <span className="ps-soft">{g.club === NO_CLUB ? "aucun club" : `${g.club ?? "club à noter"} ${g.year ?? ""}`}</span></li>)}</ul>
                </div>
              ))}
            </div>
            <div className="ps-noprint"><button type="button" className="admin-btn-ghost" onClick={() => { setEdited(slabs.filter((x) => x.id !== sel.slab.id)); setOpen(null); }}>Enlever cette plage</button></div>
          </div>
        ) : <p className="ps-soft ps-noprint">Touche une plage pour voir ses filles, son heure et son lieu.</p>}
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
          {version && schedules.chosen === version.id && !edited ? <button type="button" className="admin-btn-ghost" disabled={busy} onClick={apply}>Mettre dans mes programmes</button> : null}
          {version ? <button type="button" className="admin-btn-ghost" disabled={busy} onClick={async () => { if (window.confirm(`Effacer « ${version.name} » ?`) && (await send({ action: "delete", id: version.id }, "Horaire effacé."))) { setCurrent("semaine"); setEdited(null); setOpen(null); } }}>Effacer</button> : null}
          <PrintButton label="Imprimer" />
        </div>
        <p role="status" aria-live="polite" style={{ minHeight: "1.4em", color: status?.ok === false ? "var(--adm-bad)" : "var(--adm-good)" }}>{status?.text}</p>
      </section>

      <section className="mda-card">
        <h2 className="mda-h2" style={{ marginBottom: 8 }}>Les terrains à trouver</h2>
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

      <section className="mda-card ps-noprint" id="soirs">
        <h2 className="mda-h2">Les soirs des clubs, l&apos;été</h2>
        <p className="ps-soft" style={{ margin: "4px 0 10px" }}>Filles seulement, les équipes qui comptent le plus d&apos;abord. Touche un jour : pratique, puis match, puis libre. Sans heure, toute la soirée est prise. <Link href="/admin/saison">Changer le club d&apos;une fille</Link> : Saison en cours, Clubs des filles.</p>
        <div className="ps-teams">
          {teams.map((t) => {
            const w = weeks[t.key];
            const done = w?.days.some(Boolean);
            return (
              <details key={t.key}>
                <summary>
                  <Shield club={t.club} url={board.shields[t.club]} />
                  <span><strong>{t.club} {t.year ?? "(année à compléter)"}</strong> <span className="ps-soft">{t.girls.length} fille{s(t.girls.length)}</span></span>
                  <span className="ps-soft" style={{ flex: "none" }}>{done ? w!.days.flatMap((x, i) => (x ? [DAYS[i].slice(0, 3).toLowerCase()] : [])).join(", ") : "à noter"}</span>
                </summary>
                <div style={{ padding: "4px 0 14px", display: "grid", gap: 8 }}>
                  <ClubWeekEditor label={`Soirs de ${t.club} ${t.year ?? ""}`} week={w ?? EMPTY_WEEK} onSave={(week) => saveWeek(t.key, week)} />
                  <p className="ps-soft">{t.girls.map((g) => g.name).join(", ")}</p>
                </div>
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
}
