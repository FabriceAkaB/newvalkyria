"use client";

import Link from "next/link";
import { AlertTriangle, CalendarDays, CheckCircle2, MapPin } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { Pill } from "@/components/mandalart/ui";
import {
  DAY_NAMES,
  addDaysIso,
  dayLabel,
  fieldBookings,
  findConflicts,
  groupConflicts,
  hoursLabelOf,
  monthLabel,
  monthWeeks,
  monthsBetween,
  timeLabel,
  weekdayOf,
  weeklyHours,
  type Booking,
  type BusyItem,
  type ConflictGroup
} from "@/lib/launch-schedule";

/** Calendrier des projets (JP, 4 déc. 2026) : les séances des scénarios du calculateur sur l'année, l'horaire de
 *  l'académie en gris, les conflits, les heures de terrain par semaine et les plages à réserver. Lecture seule. */

export interface CalendarProject {
  id: string;
  name: string;
  season: string;
  /** « Lundis et mercredis, 18 h à 19 h 30, du 4 janv. au 29 mars 2027 · 24 séances » ; vide sans horaire. */
  label: string;
  /** Ce qui manque pour placer les séances. */
  issues: string[];
  complete: boolean;
  location: string;
  /** 1 à 8 = --adm-prog-N ; 0 = « Autres projets ». */
  color: number;
  items: BusyItem[];
  createdAt: string;
}

const NO_SEASON = "Sans période";
const ACADEMY = "academie";
const ACADEMY_COLOR = "color-mix(in srgb, var(--adm-text-3) 55%, transparent)";
const colorOf = (c: number) => (c > 0 ? `var(--adm-prog-${c})` : "var(--adm-text-2)");
const MONTH_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const cap = (x: string) => (x ? x[0].toUpperCase() + x.slice(1) : x);
const fullDay = (d: string) => `${DAY_NAMES[weekdayOf(d) - 1]} ${dayLabel(d)}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("fr-CA")} ${n > 1 ? many : one}`;
const seasonOf = (p: CalendarProject) => p.season || NO_SEASON;
const SOURCE_LABEL = { academie: "Académie", jp: "JP hors académie", projet: "Projet" } as const;

export function ProjectYearCalendar({
  today,
  from,
  to,
  projects,
  academy,
  loadError,
  academyError,
  canOpen = true
}: {
  /** La fiche d'un projet montre des montants : JP seulement. */
  canOpen?: boolean;
  today: string;
  from: string;
  to: string;
  projects: CalendarProject[];
  academy: BusyItem[];
  /** Les scénarios n'ont pas pu être lus. */
  loadError: string | null;
  /** L'horaire de l'académie n'a pas pu être lu : les conflits avec l'académie ne sont pas vérifiés (jamais un « aucun conflit »). */
  academyError: string | null;
}) {
  const unchecked = !!academyError;
  const scheduled = useMemo(() => projects.filter((p) => p.complete), [projects]);
  const unscheduled = useMemo(() => projects.filter((p) => !p.complete), [projects]);
  const seasons = useMemo(() => {
    const first = new Map<string, string>();
    for (const p of scheduled) {
      const s = seasonOf(p);
      const d = p.items[0]?.date ?? "9999";
      if (!first.has(s) || d < first.get(s)!) first.set(s, d);
    }
    return [...first.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([s]) => s);
  }, [scheduled]);

  const [season, setSeason] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [academyOn, setAcademyOn] = useState(true);

  const inSeason = useMemo(() => scheduled.filter((p) => season === null || seasonOf(p) === season), [scheduled, season]);
  const active = useMemo(() => inSeason.filter((p) => !hidden.has(p.id)), [inSeason, hidden]);
  const byId = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const projectItems = useMemo(() => active.flatMap((p) => p.items), [active]);
  // Ce qui reste à réserver et à régler : seulement les séances à venir, dans la période affichée.
  const upcoming = useMemo(() => projectItems.filter((i) => i.date >= today && i.date <= to), [projectItems, today, to]);

  // Période montrée : toute la fenêtre, ou seulement les mois des projets de la période choisie.
  const range = useMemo(() => {
    if (season === null || !projectItems.length) return { from, to };
    const dates = projectItems.map((i) => i.date).sort();
    // Jamais en dehors de la fenêtre où l'horaire de l'académie a été lu.
    const lo = `${dates[0].slice(0, 7)}-01` < from ? from : `${dates[0].slice(0, 7)}-01`;
    const hi = dates[dates.length - 1] > to ? to : dates[dates.length - 1];
    return hi < lo ? { from, to } : { from: lo, to: hi };
  }, [season, projectItems, from, to]);
  const months = useMemo(() => monthsBetween(range.from, range.to, 18), [range]);

  // Les conflits comptent toujours l'horaire de l'académie, même quand ses marques grises sont cachées.
  const conflicts = useMemo(() => findConflicts([...upcoming, ...academy]), [upcoming, academy]);
  const groups = useMemo(() => groupConflicts(conflicts), [conflicts]);
  const conflictByDate = useMemo(() => {
    const m = new Map<string, "same" | "time">();
    for (const c of conflicts) if (c.sameLocation || !m.has(c.date)) m.set(c.date, c.sameLocation ? "same" : "time");
    return m;
  }, [conflicts]);

  const byDate = useMemo(() => {
    const m = new Map<string, BusyItem[]>();
    for (const it of [...projectItems, ...(academyOn ? academy : [])]) {
      const list = m.get(it.date) ?? [];
      list.push(it);
      m.set(it.date, list);
    }
    for (const list of m.values()) list.sort((a, b) => String(a.start).localeCompare(String(b.start)));
    return m;
  }, [projectItems, academy, academyOn]);

  const bookings = useMemo(() => fieldBookings(upcoming), [upcoming]);
  const bookingHours = Math.round(bookings.reduce((s, b) => s + b.hours, 0) * 100) / 100;
  const missingPlaces = bookings.filter((b) => !b.hasLocation).length;

  const [selected, setSelected] = useState<string | null>(() => {
    const all = scheduled.flatMap((p) => p.items).map((i) => i.date).filter((d) => d >= today).sort();
    const c = findConflicts([...scheduled.flatMap((p) => p.items), ...academy]).map((x) => x.date).filter((d) => d >= today).sort();
    return c[0] ?? all[0] ?? null;
  });
  const detailRef = useRef<HTMLElement>(null);
  function pick(d: string) {
    setSelected(d);
    if (typeof window !== "undefined" && window.innerWidth < 960) detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function toggle(id: string) {
    setHidden((h) => {
      const next = new Set(h);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const conflictDays = new Set(conflicts.map((c) => c.date)).size;
  const sameDays = new Set(conflicts.filter((c) => c.sameLocation).map((c) => c.date)).size;
  const headTone = conflictDays ? (sameDays ? "bad" : "warn") : scheduled.length ? (unchecked ? "warn" : "good") : null;

  return (
    <div className="lyc">
      <style>{CSS}</style>

      <header>
        <p className="mda-eyebrow">Calendrier des projets · {season ?? "toutes les périodes"}</p>
        <h1 className="mda-h1" style={headTone ? { color: `var(--adm-${headTone})` } : undefined}>
          {!scheduled.length
            ? "Aucun projet n’a encore d’horaire"
            : conflictDays
              ? `${plural(conflictDays, "journée")} en conflit d’horaire`
              : unchecked
                ? "Conflits avec l’académie non vérifiés"
                : "Aucun conflit d’horaire"}
        </h1>
        <p className="mda-lead">
          {!scheduled.length
            ? "Dans le calculateur, remplissez « Horaire et lieu » d’un scénario (jours, heures, dates, lieu) puis enregistrez : ses séances apparaissent ici, à côté de l’horaire de l’académie."
            : conflictDays
              ? sameDays
                ? `Dont ${plural(sameDays, "journée")} où le même terrain serait pris deux fois à la même heure. Le détail est plus bas.`
                : "Une autre activité a lieu à la même heure, ailleurs : les éducateurs, JP et les familles ne peuvent pas être aux deux."
              : unchecked
                ? "Les projets ne se chevauchent pas entre eux, mais l’horaire de l’académie n’a pas pu être lu : rechargez la page avant de réserver."
                : "Les séances des projets ne chevauchent ni l’horaire de l’académie ni les autres projets."}
        </p>
      </header>

      {loadError ? (
        <p className="mda-card" role="alert" style={{ margin: 0, color: "var(--adm-bad)" }}>
          Les scénarios du calculateur n’ont pas pu être chargés ({loadError}). Réessayez dans un moment.
        </p>
      ) : null}
      {academyError ? (
        <p className="mda-card" role="alert" style={{ margin: 0, color: "var(--adm-bad)" }}>
          L’horaire de l’académie n’a pas pu être lu ({academyError}) : les conflits avec l’académie ne sont pas vérifiés et ses heures ne sont pas comptées. Rechargez la page dans un moment.
        </p>
      ) : null}

      <div className="lyc-kpis">
        <Kpi label="Projets avec horaire" value={`${active.length}`} detail={`sur ${plural(projects.length, "scénario")} du calculateur`} />
        <Kpi label="Heures de terrain à réserver" value={hoursLabelOf(bookingHours)} detail={`${plural(bookings.length, "plage")} par semaine à réserver`} />
        <Kpi label="Journées en conflit" value={String(conflictDays)} detail={unchecked ? "académie non vérifiée" : sameDays ? `dont ${sameDays} au même endroit` : "même heure, autre lieu"} tone={conflictDays ? (sameDays ? "bad" : "warn") : unchecked ? "warn" : undefined} />
        <Kpi label="Lieux à choisir" value={String(missingPlaces)} detail={missingPlaces ? "plages sans lieu : impossible de réserver" : "chaque plage a son lieu"} tone={missingPlaces ? "warn" : undefined} />
      </div>

      {scheduled.length ? (
        <section className="mda-card lyc-filters" aria-label="Filtres">
          {seasons.length > 1 ? (
            <div className="lyc-filter">
              <span className="lyc-filter-label">Période</span>
              <div className="lyc-chips" role="group" aria-label="Période">
                <button type="button" className="lyc-chip" aria-pressed={season === null} onClick={() => setSeason(null)}>
                  Toutes
                </button>
                {seasons.map((s) => (
                  <button key={s} type="button" className="lyc-chip" aria-pressed={season === s} onClick={() => setSeason(season === s ? null : s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="lyc-filter">
            <span className="lyc-filter-label">Afficher</span>
            <div className="lyc-chips" role="group" aria-label="Projets affichés">
              {inSeason.map((p) => (
                <button key={p.id} type="button" className="lyc-chip lyc-legend" aria-pressed={!hidden.has(p.id)} onClick={() => toggle(p.id)}>
                  <span className="lyc-sw" style={{ background: colorOf(p.color) }} aria-hidden="true" />
                  {p.name}
                  {p.color === 0 ? " (autres projets)" : ""}
                </button>
              ))}
              <button type="button" className="lyc-chip lyc-legend" aria-pressed={academyOn} onClick={() => setAcademyOn((x) => !x)}>
                <span className="lyc-sw" style={{ background: ACADEMY_COLOR }} aria-hidden="true" />
                Horaire de l’académie
              </button>
            </div>
          </div>
        </section>
      ) : (
        canOpen ? <p style={{ margin: 0 }}>
          <Link href="/admin/lancement/projet#lc-horaire" className="admin-btn-primary" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 18px" }}>
            Ouvrir le calculateur
          </Link>
        </p> : null
      )}

      <div className="lyc-layout">
        <section className="mda-card-flush" aria-label="L'année">
          <div className="mda-card-head">
            <div>
              <h2 className="mda-h2">L’année, jour par jour</h2>
              <p className="mda-sub" style={{ margin: 0 }}>
                {monthLabel(months[0] ?? range.from.slice(0, 7))} à {monthLabel(months[months.length - 1] ?? range.to.slice(0, 7))}. Touchez une journée pour voir ce qui s’y passe.
              </p>
            </div>
          </div>
          <div className="lyc-months">
            {months.map((m) => (
              <div key={m} className="lyc-month">
                <h3 className="lyc-month-title">{cap(monthLabel(m))}</h3>
                <div className="lyc-week lyc-week-head" aria-hidden="true">
                  {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
                    <span key={i}>{d}</span>
                  ))}
                </div>
                {monthWeeks(m).map((week, wi) => (
                  <div key={wi} className="lyc-week">
                    {week.map((d, di) => {
                      if (!d) return <span key={di} className="lyc-day" data-empty="" />;
                      const its = byDate.get(d) ?? [];
                      const conflict = conflictByDate.get(d);
                      const num = Number(d.slice(8, 10));
                      if (!its.length && !conflict) {
                        return (
                          <span key={d} className="lyc-day" data-today={d === today ? "" : undefined} data-past={d < today ? "" : undefined}>
                            <span className="lyc-num">{num}</span>
                          </span>
                        );
                      }
                      const projIds = [...new Set(its.filter((i) => i.source === "projet").map((i) => i.groupId))];
                      const others = its.filter((i) => i.source !== "projet").length;
                      const label = [
                        fullDay(d),
                        ...projIds.map((id) => byId.get(id)?.name ?? "Projet"),
                        others ? plural(others, "activité de l’académie", "activités de l’académie") : null,
                        conflict ? (conflict === "same" ? "conflit : même lieu" : "conflit : même heure") : null
                      ]
                        .filter(Boolean)
                        .join(", ");
                      return (
                        <button
                          key={d}
                          type="button"
                          className="lyc-day"
                          data-today={d === today ? "" : undefined}
                          data-past={d < today ? "" : undefined}
                          data-selected={selected === d ? "" : undefined}
                          data-conflict={conflict}
                          aria-label={label}
                          aria-pressed={selected === d}
                          onClick={() => pick(d)}
                        >
                          <span className="lyc-num">{num}</span>
                          {conflict ? <AlertTriangle className="lyc-alert" size={11} aria-hidden="true" /> : null}
                          <span className="lyc-marks" aria-hidden="true">
                            {projIds.slice(0, 3).map((id) => (
                              <span key={id} className="lyc-bar" style={{ background: colorOf(byId.get(id)?.color ?? 0) }} />
                            ))}
                            {others ? <span className="lyc-bar" data-academy="" style={{ background: ACADEMY_COLOR }} /> : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>

        <aside className="lyc-aside" ref={detailRef} aria-live="polite">
          <DayDetail date={selected} items={selected ? (byDate.get(selected) ?? []) : []} conflicts={selected ? conflicts.filter((c) => c.date === selected) : []} byId={byId} academyOn={academyOn} unchecked={unchecked} />
        </aside>
      </div>

      {scheduled.length ? (
        <WeeklyChart
          from={range.from}
          to={range.to}
          items={[...projectItems, ...(academyOn ? academy.filter((i) => i.source === "academie") : [])]}
          series={[...(academyOn ? [{ key: ACADEMY, label: "Académie (déjà réservé)", color: ACADEMY_COLOR }] : []), ...active.map((p) => ({ key: p.id, label: p.name, color: colorOf(p.color) }))]}
        />
      ) : null}

      {bookings.length ? <Bookings bookings={bookings} /> : null}

      {groups.length ? <Conflicts groups={groups} byId={byId} /> : null}

      <section className="mda-card-flush">
        <div className="mda-card-head">
          <div>
            <h2 className="mda-h2">Les projets du calculateur · {projects.length}</h2>
            <p className="mda-sub" style={{ margin: 0 }}>
              {unscheduled.length ? `${plural(unscheduled.length, "projet")} sans horaire complet : ouvrez-le pour remplir « Horaire et lieu ».` : "Chaque projet a son horaire."}
            </p>
          </div>
        </div>
        {projects.length ? (
          <div className="mda-scroll">
            <table className="mda-table" style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th>Projet</th>
                  <th>Période</th>
                  <th>Horaire</th>
                  <th aria-label="Ouvrir" />
                </tr>
              </thead>
              <tbody>
                {[...scheduled, ...unscheduled].map((p) => (
                  <tr key={p.id}>
                    <td style={{ minWidth: 180 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                        {p.complete ? <span className="lyc-sw" style={{ background: colorOf(p.color) }} aria-hidden="true" /> : null}
                        {p.name}
                      </span>
                    </td>
                    <td>{p.season || <span className="mda-muted">—</span>}</td>
                    <td style={{ minWidth: 260 }}>
                      {p.complete ? (
                        <>
                          {p.label}
                          {p.location ? (
                            <span className="mda-muted" style={{ display: "block", fontSize: "0.78rem" }}>
                              <MapPin size={12} aria-hidden="true" style={{ verticalAlign: "-1px" }} /> {p.location}
                            </span>
                          ) : (
                            <span style={{ display: "block", fontSize: "0.78rem", color: "var(--adm-warn)" }}>Lieu à choisir</span>
                          )}
                        </>
                      ) : (
                        <span style={{ color: "var(--adm-text-2)" }}>{p.issues.join(" ")}</span>
                      )}
                    </td>
                    <td className="r">
                      {canOpen ? <Link className="admin-btn-ghost" style={{ display: "inline-flex", alignItems: "center", minHeight: 36, padding: "0 12px" }} href={`/admin/lancement/projet?scenario=${p.id}#lc-horaire`}>
                        Ouvrir
                      </Link> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mda-sub" style={{ padding: "0 20px 20px", margin: 0 }}>
            Aucun scénario enregistré. Le calculateur de lancement crée le premier.
          </p>
        )}
      </section>
    </div>
  );
}

function Kpi({ label, value, detail, tone }: { label: string; value: string; detail: string; tone?: "good" | "warn" | "bad" }) {
  return (
    <div className="lyc-kpi">
      <p className="mda-label" style={{ margin: 0 }}>{label}</p>
      <p className="mda-num lyc-kpi-num" style={{ color: tone ? `var(--adm-${tone})` : undefined }}>
        {tone === "warn" || tone === "bad" ? <AlertTriangle size={18} aria-hidden="true" /> : null}
        <span>{value}</span>
      </p>
      <p className="lyc-hint" style={{ margin: 0 }}>{detail}</p>
    </div>
  );
}

function DayDetail({
  date,
  items,
  conflicts,
  byId,
  academyOn,
  unchecked
}: {
  date: string | null;
  items: BusyItem[];
  conflicts: ReturnType<typeof findConflicts>;
  byId: Map<string, CalendarProject>;
  academyOn: boolean;
  unchecked: boolean;
}) {
  if (!date) {
    return (
      <div className="mda-card">
        <p className="lyc-detail-title" style={{ marginTop: 0 }}>
          <CalendarDays size={16} aria-hidden="true" /> Une journée
        </p>
        <p className="lyc-hint" style={{ margin: 0 }}>Touchez une journée marquée pour voir les séances, les heures et les lieux.</p>
      </div>
    );
  }
  // Une activité de l'académie cachée par le filtre reste nommée quand elle est en conflit.
  const shown = [...items];
  for (const c of conflicts) if (!shown.some((x) => x.id === c.b.id)) shown.push(c.b);
  shown.sort((a, b) => String(a.start).localeCompare(String(b.start)));
  return (
    <div className="mda-card">
      <p className="lyc-detail-title" style={{ marginTop: 0 }}>
        <CalendarDays size={16} aria-hidden="true" /> {cap(fullDay(date))}
      </p>
      {conflicts.length ? (
        <ul className="lyc-detail-conflicts">
          {conflicts.map((c, i) => (
            <li key={i}>
              <Pill tone={c.sameLocation ? "bad" : "warn"}>
                <AlertTriangle size={12} aria-hidden="true" style={{ verticalAlign: "-1px" }} /> {c.sameLocation ? "Même lieu" : "Même heure"}
              </Pill>
              <span>
                {c.a.title} et {c.b.title} : {plural(c.overlap, "minute")} en même temps
              </span>
            </li>
          ))}
        </ul>
      ) : shown.length && unchecked ? (
        <p className="lyc-ok" style={{ color: "var(--adm-warn)" }}>
          <AlertTriangle size={14} aria-hidden="true" /> Académie non vérifiée ce jour-là.
        </p>
      ) : shown.length ? (
        <p className="lyc-ok">
          <CheckCircle2 size={14} aria-hidden="true" /> Aucun conflit ce jour-là.
        </p>
      ) : null}
      {shown.length ? (
        <ul className="lyc-detail-list">
          {shown.map((it) => {
            const p = it.source === "projet" ? byId.get(it.groupId) : undefined;
            return (
              <li key={it.id}>
                <span className="lyc-sw" style={{ background: p ? colorOf(p.color) : ACADEMY_COLOR }} aria-hidden="true" />
                <div style={{ minWidth: 0 }}>
                  <p className="lyc-item-title">{it.title}</p>
                  <p className="lyc-hint" style={{ margin: 0 }}>
                    {it.start ? `${timeLabel(it.start)} à ${timeLabel(it.end)}` : "Heure à préciser"}
                    {it.location ? ` · ${it.location}` : it.source === "projet" ? " · lieu à choisir" : ""}
                  </p>
                  <p className="lyc-hint" style={{ margin: 0 }}>{SOURCE_LABEL[it.source]}</p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="lyc-hint" style={{ margin: 0 }}>{academyOn ? "Rien de prévu." : "Aucune séance de projet (l’horaire de l’académie est caché)."}</p>
      )}
    </div>
  );
}

// ── Graphique : heures de terrain par semaine ───────────────────

interface Series {
  key: string;
  label: string;
  color: string;
}

function niceMax(v: number): { top: number; step: number } {
  if (v <= 0) return { top: 4, step: 1 };
  const raw = v / 4;
  const steps = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200];
  const step = steps.find((s) => s >= raw) ?? Math.ceil(raw / 100) * 100;
  return { top: Math.ceil(v / step) * step, step };
}

function WeeklyChart({ from, to, items, series }: { from: string; to: string; items: BusyItem[]; series: Series[] }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const [hover, setHover] = useState<number | null>(null);
  const weeks = useMemo(() => weeklyHours(items, from, to), [items, from, to]);
  const present = series.filter((s) => weeks.some((w) => (w.byGroup[s.key] ?? 0) > 0));
  const totalOf = (w: (typeof weeks)[number]) => present.reduce((t, s) => t + (w.byGroup[s.key] ?? 0), 0);
  const peak = weeks.reduce((m, w) => Math.max(m, totalOf(w)), 0);
  const { top, step } = niceMax(peak);
  const projectKeys = new Set(series.filter((s) => s.key !== ACADEMY).map((s) => s.key));
  const projectPeak = weeks.reduce((m, w) => Math.max(m, [...projectKeys].reduce((t, k) => t + (w.byGroup[k] ?? 0), 0)), 0);

  const W = 760;
  const H = 240;
  const padL = 40;
  const padR = 8;
  const padT = 12;
  const padB = 36;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const n = Math.max(1, weeks.length);
  const slot = plotW / n;
  const barW = Math.max(2, Math.min(18, slot - 2));
  const y = (v: number) => padT + plotH - (v / top) * plotH;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => Math.round(i * step * 100) / 100);
  const weekLabel = (w: string) => `Semaine du ${dayLabel(w, false)}`;
  // Un mois s'écrit sous la semaine qui contient son 1er (jamais deux étiquettes collées).
  const monthStarts = new Map<number, string>();
  weeks.forEach((w, i) => {
    for (let k = 0; k < 7; k++) {
      const d = addDaysIso(w.week, k);
      if (d.endsWith("-01") && d >= from && d <= to) monthStarts.set(i, d);
    }
  });
  if (!monthStarts.size && weeks.length) monthStarts.set(0, weeks[0].week);
  const firstLabel = Math.min(...monthStarts.keys());

  return (
    <section className="mda-card-flush">
      <div className="mda-card-head" style={{ flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 className="mda-h2">Heures de terrain par semaine</h2>
          <p className="mda-sub" style={{ margin: 0 }}>
            {projectPeak
              ? `Au plus fort, les projets demandent ${hoursLabelOf(projectPeak)} de terrain dans la même semaine : à réserver d’avance.`
              : "Aucune heure de projet sur cette période."}
          </p>
        </div>
        <div className="lyc-seg" role="group" aria-label="Affichage">
          <button type="button" aria-pressed={view === "chart"} onClick={() => setView("chart")}>
            Graphique
          </button>
          <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>
            Tableau
          </button>
        </div>
      </div>
      {present.length > 1 ? (
        <ul className="lyc-key" aria-label="Légende">
          {present.map((s) => (
            <li key={s.key}>
              <span className="lyc-sw" style={{ background: s.color }} aria-hidden="true" />
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}
      {view === "chart" ? (
        <div className="mda-scroll">
          <div className="lyc-chart" onMouseLeave={() => setHover(null)}>
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Heures de terrain par semaine, du ${dayLabel(from)} au ${dayLabel(to)}. Le tableau donne les chiffres.`}>
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="var(--adm-line)" strokeWidth={1} />
                  <text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--adm-text-3)">
                    {t.toLocaleString("fr-CA")} h
                  </text>
                </g>
              ))}
              {hover !== null ? <rect x={padL + slot * hover} y={padT} width={slot} height={plotH} fill="var(--adm-hover)" /> : null}
              {weeks.map((w, i) => {
                const x = padL + slot * i + (slot - barW) / 2;
                let cum = 0;
                const segs = present.filter((s) => (w.byGroup[s.key] ?? 0) > 0);
                return (
                  <g key={w.week}>
                    {segs.map((s, si) => {
                      const v = w.byGroup[s.key] ?? 0;
                      const y1 = y(cum);
                      const y0 = y(cum + v);
                      cum += v;
                      const gap = si > 0 ? 2 : 0;
                      const h = Math.max(0, y1 - y0 - gap);
                      if (h <= 0) return null;
                      const isTop = si === segs.length - 1;
                      const r = isTop ? Math.min(4, barW / 2, h) : 0;
                      const top0 = y0;
                      const bottom = top0 + h;
                      const d = r
                        ? `M${x},${bottom} L${x},${top0 + r} Q${x},${top0} ${x + r},${top0} L${x + barW - r},${top0} Q${x + barW},${top0} ${x + barW},${top0 + r} L${x + barW},${bottom} Z`
                        : `M${x},${bottom} L${x},${top0} L${x + barW},${top0} L${x + barW},${bottom} Z`;
                      return <path key={s.key} d={d} fill={s.color} />;
                    })}
                    {monthStarts.has(i) ? (
                      <text x={padL + slot * i} y={H - 16} fontSize={11} fill="var(--adm-text-3)">
                        {MONTH_SHORT[Number(monthStarts.get(i)!.slice(5, 7)) - 1]}
                        {i === firstLabel || monthStarts.get(i)!.slice(5, 7) === "01" ? (
                          <tspan x={padL + slot * i} dy={13}>
                            {monthStarts.get(i)!.slice(0, 4)}
                          </tspan>
                        ) : null}
                      </text>
                    ) : null}
                    <rect
                      x={padL + slot * i}
                      y={padT}
                      width={slot}
                      height={plotH}
                      fill="transparent"
                      tabIndex={0}
                      aria-label={`${weekLabel(w.week)} : ${hoursLabelOf(totalOf(w))}`}
                      onMouseEnter={() => setHover(i)}
                      onFocus={() => setHover(i)}
                      onBlur={() => setHover(null)}
                    />
                  </g>
                );
              })}
              <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} stroke="var(--adm-border)" strokeWidth={1} />
            </svg>
            {hover !== null && weeks[hover] ? (
              <div className="lyc-tip" style={{ left: `${((padL + slot * (hover + 0.5)) / W) * 100}%`, transform: hover > n / 2 ? "translateX(calc(-100% - 12px))" : "translateX(12px)" }}>
                <p className="lyc-tip-title">{weekLabel(weeks[hover].week)}</p>
                {present
                  .filter((s) => (weeks[hover].byGroup[s.key] ?? 0) > 0)
                  .map((s) => (
                    <p key={s.key} className="lyc-tip-row">
                      <span className="lyc-sw" style={{ background: s.color }} aria-hidden="true" />
                      <span>{s.label}</span>
                      <strong>{hoursLabelOf(weeks[hover].byGroup[s.key] ?? 0)}</strong>
                    </p>
                  ))}
                <p className="lyc-tip-row" data-total="">
                  <span />
                  <span>Total</span>
                  <strong>{hoursLabelOf(totalOf(weeks[hover]))}</strong>
                </p>
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="mda-scroll">
          <table className="mda-table" style={{ minWidth: 480 }}>
            <thead>
              <tr>
                <th>Semaine</th>
                {present.map((s) => (
                  <th key={s.key} className="r">
                    {s.label}
                  </th>
                ))}
                <th className="r">Total</th>
              </tr>
            </thead>
            <tbody>
              {weeks
                .filter((w) => totalOf(w) > 0)
                .map((w) => (
                  <tr key={w.week}>
                    <td>{weekLabel(w.week)}</td>
                    {present.map((s) => (
                      <td key={s.key} className="r">
                        {w.byGroup[s.key] ? hoursLabelOf(w.byGroup[s.key]) : "—"}
                      </td>
                    ))}
                    <td className="r" style={{ fontWeight: 600 }}>{hoursLabelOf(totalOf(w))}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ── Réservations à faire ────────────────────────────────────────

function Bookings({ bookings }: { bookings: Booking[] }) {
  const places = useMemo(() => {
    const m = new Map<string, Booking[]>();
    for (const b of bookings) {
      const key = b.hasLocation ? b.location : "";
      m.set(key, [...(m.get(key) ?? []), b]);
    }
    return [...m.entries()];
  }, [bookings]);
  return (
    <section className="mda-card-flush">
      <div className="mda-card-head">
        <div>
          <h2 className="mda-h2">Réservations de terrain à faire</h2>
          <p className="mda-sub" style={{ margin: 0 }}>Chaque plage hebdomadaire des projets, lieu par lieu, avec la première et la dernière date : la liste à envoyer aux villes et aux écoles.</p>
        </div>
      </div>
      <div className="mda-scroll">
        <table className="mda-table" style={{ minWidth: 720 }}>
          <thead>
            <tr>
              <th>Jour et heure</th>
              <th>Période</th>
              <th className="r">Séances</th>
              <th className="r">Heures</th>
              <th>Projets</th>
            </tr>
          </thead>
          <tbody>
            {places.map(([place, list]) => (
              <BookingGroup key={place || "?"} place={place} list={list} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function BookingGroup({ place, list }: { place: string; list: Booking[] }) {
  const hours = Math.round(list.reduce((s, b) => s + b.hours, 0) * 100) / 100;
  return (
    <>
      <tr className="lyc-group-row">
        <td colSpan={5}>
          {place ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <MapPin size={14} aria-hidden="true" /> {place}
            </span>
          ) : (
            <Pill tone="warn">
              <AlertTriangle size={12} aria-hidden="true" style={{ verticalAlign: "-1px" }} /> Lieu à choisir
            </Pill>
          )}
          <span className="lyc-hint" style={{ marginLeft: 8 }}>{hoursLabelOf(hours)} en tout</span>
        </td>
      </tr>
      {list.map((b) => (
        <tr key={`${b.groupId}-${b.weekday}-${b.start}-${b.end}-${b.from}`}>
          <td>
            {DAY_NAMES[b.weekday - 1]}, {timeLabel(b.start)} à {timeLabel(b.end)}
          </td>
          <td>
            {dayLabel(b.from, b.from.slice(0, 4) !== b.to.slice(0, 4))} au {dayLabel(b.to)}
          </td>
          <td className="r">{b.dates.length}</td>
          <td className="r">{hoursLabelOf(b.hours)}</td>
          <td>{b.programs.join(", ")}</td>
        </tr>
      ))}
    </>
  );
}

// ── Conflits ────────────────────────────────────────────────────

function Conflicts({ groups, byId }: { groups: ConflictGroup[]; byId: Map<string, CalendarProject> }) {
  const [all, setAll] = useState(false);
  const shown = all ? groups : groups.slice(0, 8);
  return (
    <section className="mda-card-flush" style={{ boxShadow: `inset 3px 0 0 var(--adm-${groups.some((g) => g.sameLocation) ? "bad" : "warn"})` }}>
      <div className="mda-card-head">
        <div>
          <h2 className="mda-h2">Conflits d’horaire · {groups.length}</h2>
          <p className="mda-sub" style={{ margin: 0 }}>Même lieu = le terrain serait pris deux fois. Même heure = deux activités en même temps, ailleurs.</p>
        </div>
      </div>
      <ul className="lyc-conflicts">
        {shown.map((g) => {
          const p = byId.get(g.a.groupId);
          return (
            <li key={g.key}>
              <Pill tone={g.sameLocation ? "bad" : "warn"}>{g.sameLocation ? "Même lieu" : "Même heure"}</Pill>
              <div style={{ minWidth: 0 }}>
                <p className="lyc-item-title">
                  {p ? <span className="lyc-sw" style={{ background: colorOf(p.color), marginRight: 6 }} aria-hidden="true" /> : null}
                  {g.a.title} et {g.b.title}
                </p>
                <p className="lyc-hint" style={{ margin: 0 }}>
                  {timeLabel(g.a.start)} à {timeLabel(g.a.end)} contre {timeLabel(g.b.start)} à {timeLabel(g.b.end)}
                  {g.b.location ? ` · ${g.b.location}` : ""} · {SOURCE_LABEL[g.b.source]}
                </p>
                <p className="lyc-hint" style={{ margin: 0 }}>
                  {plural(g.dates.length, "date")} : {g.dates.slice(0, 6).map((d) => dayLabel(d, false)).join(", ")}
                  {g.dates.length > 6 ? "…" : ""}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      {groups.length > shown.length ? (
        <p style={{ padding: "0 20px 20px", margin: 0 }}>
          <button type="button" className="admin-btn-ghost" style={{ minHeight: 40, padding: "0 14px" }} onClick={() => setAll(true)}>
            Voir les {groups.length} conflits
          </button>
        </p>
      ) : null}
    </section>
  );
}

// ── Mise en page (couleurs : jetons --adm-* ; projets : --adm-prog-1 à 8) ──

const CSS = `
.admin-shell .lyc { display: flex; flex-direction: column; gap: 24px; }
.admin-shell .lyc-hint { font-size: 0.75rem; line-height: 1.4; color: var(--adm-text-3); }
.admin-shell .lyc-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.admin-shell .lyc-kpi { min-width: 0; padding: 16px; border-radius: var(--adm-radius); background: var(--adm-surface); border: 1px solid var(--adm-line); }
.admin-shell .lyc-kpi .mda-num { font-size: 1.4rem; }
.admin-shell .lyc-kpi-num { display: flex; align-items: center; gap: 6px; margin: 6px 0 2px; }
.admin-shell .lyc-kpi-num svg { flex: none; }
.admin-shell .lyc-filters { display: flex; flex-direction: column; gap: 16px; }
.admin-shell .lyc-filter { display: flex; flex-direction: column; gap: 8px; }
.admin-shell .lyc-filter-label { font-size: 0.8rem; font-weight: 500; color: var(--adm-text-2); }
.admin-shell .lyc-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.admin-shell .lyc-chip { display: inline-flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--adm-border); background: transparent; color: var(--adm-text-2); font-size: 0.8rem; cursor: pointer; }
.admin-shell .lyc-chip[aria-pressed="true"] { border-color: transparent; background: var(--adm-accent-soft); color: var(--adm-text); }
.admin-shell .lyc-legend[aria-pressed="false"] { color: var(--adm-text-3); text-decoration: line-through; }
.admin-shell .lyc-legend[aria-pressed="false"] .lyc-sw { opacity: 0.35; }
.admin-shell .lyc-sw { flex: none; display: inline-block; width: 10px; height: 10px; border-radius: 3px; }
.admin-shell .lyc-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 320px); gap: 24px; align-items: start; }
.admin-shell .lyc-aside { position: sticky; top: 16px; scroll-margin-top: 16px; }
.admin-shell .lyc-months { display: grid; grid-template-columns: repeat(auto-fill, minmax(232px, 1fr)); gap: 24px 20px; padding: 0 20px 20px; }
.admin-shell .lyc-month-title { margin: 0 0 8px; font-size: 0.88rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .lyc-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; margin-bottom: 2px; }
.admin-shell .lyc-week-head span { font-size: 0.68rem; color: var(--adm-text-3); text-align: center; padding-bottom: 2px; }
.admin-shell .lyc-day { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: space-between; height: 38px; padding: 4px 2px 5px; border: 1px solid transparent; border-radius: 6px; background: transparent; color: var(--adm-text-2); font: inherit; }
.admin-shell button.lyc-day { cursor: pointer; background: var(--adm-surface-2); color: var(--adm-text); }
.admin-shell button.lyc-day:hover { border-color: var(--adm-border); }
.admin-shell .lyc-day[data-past] { opacity: 0.55; }
.admin-shell .lyc-day[data-today] .lyc-num { color: var(--adm-accent); font-weight: 700; }
.admin-shell .lyc-day[data-today] { box-shadow: inset 0 0 0 1px var(--adm-accent); }
.admin-shell .lyc-day[data-selected] { border-color: var(--adm-text); }
.admin-shell .lyc-day[data-conflict="time"] { background: var(--adm-warn-soft); }
.admin-shell .lyc-day[data-conflict="same"] { background: var(--adm-bad-soft); }
.admin-shell .lyc-num { font-size: 0.72rem; line-height: 1; font-variant-numeric: tabular-nums; }
.admin-shell .lyc-alert { position: absolute; top: 2px; right: 2px; }
.admin-shell .lyc-day[data-conflict="time"] .lyc-alert { color: var(--adm-warn); }
.admin-shell .lyc-day[data-conflict="same"] .lyc-alert { color: var(--adm-bad); }
.admin-shell .lyc-marks { display: flex; gap: 2px; width: 100%; padding: 0 3px; }
.admin-shell .lyc-bar { flex: 1; height: 4px; border-radius: 2px; }
.admin-shell .lyc-bar[data-academy] { flex: 0 0 6px; }
.admin-shell .lyc-detail-title { display: flex; align-items: center; gap: 8px; margin: 0 0 12px; font-size: 0.95rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .lyc-detail-conflicts { list-style: none; margin: 0 0 12px; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.admin-shell .lyc-detail-conflicts li { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; font-size: 0.82rem; color: var(--adm-text); }
.admin-shell .lyc-ok { display: flex; align-items: center; gap: 6px; margin: 0 0 12px; font-size: 0.82rem; color: var(--adm-good); }
.admin-shell .lyc-detail-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.admin-shell .lyc-detail-list li { display: grid; grid-template-columns: 10px minmax(0, 1fr); gap: 10px; align-items: start; padding: 10px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .lyc-detail-list .lyc-sw { margin-top: 5px; }
.admin-shell .lyc-item-title { margin: 0 0 2px; font-size: 0.88rem; font-weight: 500; color: var(--adm-text); overflow-wrap: anywhere; }
.admin-shell .lyc-seg { display: inline-flex; gap: 2px; padding: 3px; border-radius: var(--adm-radius-sm); background: var(--adm-surface-2); border: 1px solid var(--adm-border); }
.admin-shell .lyc-seg button { min-height: 36px; padding: 0 14px; border: 0; border-radius: 6px; background: transparent; color: var(--adm-text-2); font-size: 0.85rem; cursor: pointer; }
.admin-shell .lyc-seg button[aria-pressed="true"] { background: var(--adm-surface-3); color: var(--adm-text); font-weight: 600; }
.admin-shell .lyc-key { list-style: none; display: flex; flex-wrap: wrap; gap: 8px 16px; margin: 0; padding: 0 20px 12px; font-size: 0.8rem; color: var(--adm-text-2); }
.admin-shell .lyc-key li { display: inline-flex; align-items: center; gap: 6px; }
.admin-shell .lyc-chart { position: relative; min-width: 640px; padding: 0 12px 16px; }
.admin-shell .lyc-chart svg { display: block; width: 100%; height: auto; }
.admin-shell .lyc-chart rect[tabindex]:focus { outline: none; }
.admin-shell .lyc-tip { position: absolute; top: 8px; z-index: 2; min-width: 200px; max-width: 280px; padding: 10px 12px; border-radius: var(--adm-radius-sm); background: var(--adm-surface); border: 1px solid var(--adm-border); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12); pointer-events: none; }
.admin-shell .lyc-tip-title { margin: 0 0 6px; font-size: 0.8rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .lyc-tip-row { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto; gap: 8px; align-items: center; margin: 0; padding: 2px 0; font-size: 0.78rem; color: var(--adm-text-2); }
.admin-shell .lyc-tip-row strong { font-weight: 600; color: var(--adm-text); font-variant-numeric: tabular-nums; }
.admin-shell .lyc-tip-row[data-total] { margin-top: 4px; padding-top: 6px; border-top: 1px solid var(--adm-line); }
.admin-shell .lyc .mda-table td, .admin-shell .lyc .mda-table th { font-variant-numeric: tabular-nums; }
.admin-shell .lyc-group-row td { background: var(--adm-surface-2); font-weight: 600; color: var(--adm-text); }
.admin-shell .lyc-conflicts { list-style: none; margin: 0; padding: 0 20px 12px; }
.admin-shell .lyc-conflicts li { display: grid; grid-template-columns: 104px minmax(0, 1fr); gap: 12px; align-items: start; padding: 12px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .lyc-conflicts li .mda-pill { justify-self: start; }
@media (max-width: 960px) {
  .admin-shell .lyc-layout { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .lyc-aside { position: static; order: -1; }
  .admin-shell .lyc-kpis { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 560px) {
  .admin-shell .lyc-months { padding: 0 16px 16px; }
  .admin-shell .lyc-day { height: 44px; }
  .admin-shell .lyc-kpi { padding: 12px; }
  .admin-shell .lyc-conflicts { padding: 0 16px 12px; }
  .admin-shell .lyc-conflicts li { grid-template-columns: minmax(0, 1fr); gap: 6px; }
}
`;
