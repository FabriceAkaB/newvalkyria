"use client";

import "./plan-maitre-ete-2027.css";
import "./plan-maitre-annee.css";

import Link from "next/link";
import { useState } from "react";

import { AgePyramid } from "@/components/age-pyramid";
import { FieldDensityGrid } from "@/components/field-density-card";
import { Badge, WeekGrid } from "@/components/plan-maitre-annee";
import { Kpi, Note, Tabs } from "@/components/plan-maitre-parts";
import type { AgeCounts } from "@/lib/age-pyramid";
import { prelimSummary, prelimWeek, type WeekKey } from "@/lib/calendrier-preliminaire";
import { clock, DAYS, summerPersoFields, TRAVEL_MIN } from "@/lib/plan-maitre-annee";
import { PLAN_ID, type PersoPlan } from "@/lib/perso-plan";
import { BASELINE_PROGRAMS, computeProgram, type FillKey } from "@/lib/plan-maitre-ete-2027";
import { MAX_COACHES, winterFields, winterRows, type Side } from "@/lib/plan-maitre-hiver-2027";
import { summerFields, type FieldGroup } from "@/lib/venue-dimensions";

const FILLS: { value: FillKey; label: string }[] = [{ value: "70", label: "70 %" }, { value: "85", label: "Objectif 85 %" }, { value: "100", label: "Complet 100 %" }];
const hours = (h: number) => `${h.toLocaleString("fr-CA", { maximumFractionDigits: 2 })} h`;

function fieldsAt(season: "ete" | "hiver", fill: number, off: string[] = []): FieldGroup[] {
  if (season === "ete") return [...summerFields(BASELINE_PROGRAMS.filter((p) => !off.includes(p.id)).map((p) => computeProgram(p, "18x1.25", fill, 0.3, false))), ...(off.includes("garcons-ete") ? [] : summerPersoFields(fill))];
  const rows = winterRows({ fill }).filter((r) => !off.includes(r.id));
  return winterFields(rows, fill).filter((g) => (g.id === "solo" ? rows.some((r) => ["prives", "semi-prive", "cliniques"].includes(r.id)) : rows.some((r) => r.id === g.id)));
}

/** Groupes & Terrains : la pyramide d'âges et l'occupation des terrains, au même remplissage. */
export function GroupsFields({ ages }: { ages: AgeCounts | null }) {
  const [season, setSeason] = useState<"ete" | "hiver">("ete");
  const [fillKey, setFillKey] = useState<FillKey>("85");
  const fill = Number(fillKey) / 100;
  return (
    <div className="pm">
      <header>
        <h1>Groupes et terrains</h1>
        <p>Combien de filles par âge, et la place réelle qu&apos;elles ont sur chaque terrain.</p>
      </header>
      <div className="pm-card pm-two">
        <Tabs label="Saison" value={season} onChange={setSeason} options={[{ value: "ete", label: "Été 2027" }, { value: "hiver", label: "Hiver 2027-2028" }]} />
        <Tabs label="Places remplies" value={fillKey} onChange={setFillKey} options={FILLS} />
      </div>
      <section id="pyramide"><h2>Effectifs et pyramide d&apos;âges</h2><AgePyramid now={ages} fill={fill} /></section>
      <section id="terrains"><h2>Terrains, dimensions et occupation</h2><FieldDensityGrid groups={fieldsAt(season, fill)} /></section>
    </div>
  );
}

/** Calendrier préliminaire : le résultat du Lancement de saison. */
export function PrelimCalendar({ week: first, off, fill: firstFill, plan }: { plan: PersoPlan | null; week: WeekKey; off: string[]; fill: FillKey }) {
  const [week, setWeek] = useState<WeekKey>(first);
  const [fillKey, setFillKey] = useState<FillKey>(firstFill);
  const [who, setWho] = useState<"tout" | Side>("tout");
  const slots = prelimWeek(week, off, plan);
  const s = prelimSummary(slots);
  const shown = who === "tout" ? slots : slots.filter((x) => x.side === who);
  const gone = off.filter((x) => x !== PLAN_ID).length;
  const summer = week === "ete";
  const source = summer ? "/admin/lancement/plan-maitre/ete" : "/admin/lancement/plan-maitre/hiver";
  return (
    <div className="pm">
      <header>
        <h1>Semaine type 2027</h1>
        <p>Ce que donne ton Lancement de saison : <Badge side="nv" /> New Valkyria et <Badge side="perso" /> tes activités perso dans une seule semaine. Les heures en pointillé restent à figer.</p>
        <div><Link className="admin-btn-primary" href={source}>Ajuster dans Lancement de saison</Link></div>
      </header>
      {!plan ? <Note title="Plan 300K pas lu" tone="warn">Tes plages JP Coach manquent ici. Recharge la page.</Note> : null}
      {off.length ? <Note title="Selon tes réglages">{[gone ? `${gone} programme${gone > 1 ? "s" : ""} retiré${gone > 1 ? "s" : ""}` : "", off.includes(PLAN_ID) ? "plan JP Coach retiré" : ""].filter(Boolean).join(" et ")} dans le Lancement de saison. <Link href={`/admin/lancement/calendrier-preliminaire?semaine=${week}`}>Voir le plan complet</Link></Note> : null}
      <div className="pm-two"><Tabs label="Semaine type" value={week} onChange={setWeek} options={[{ value: "ete", label: "Été 2027" }, { value: "A", label: "Hiver 2027-2028 · semaine A" }, { value: "B", label: "Hiver 2027-2028 · semaine B" }]} /><Tabs label="Montrer" value={who} onChange={setWho} options={[{ value: "tout", label: "Tout" }, { value: "nv", label: "New Valkyria" }, { value: "perso", label: "Perso JP" }]} /></div>
      <div className="pm-kpis">
        <Kpi href="#conflits" value={String(s.clashes.length)} label="Conflits d'horaire" sub={s.clashes.length ? "À corriger" : "0 conflit"} tone={s.clashes.length ? "bad" : "good"} />
        <Kpi href="#deplacements" value={String(s.trips.length)} label="Déplacements entre sites" sub={`${TRAVEL_MIN} min de route au minimum`} />
        <Kpi href="#coachs" value={String(s.onSite?.maxCoaches ?? 0)} label="Max de coachs sur un terrain" sub={s.onSite?.place ?? "Aucun"} />
        <Kpi href="#lieux" value={String(s.places.length)} label="Terrains utilisés" sub={`${s.nv} plages NV · ${s.perso} plages Perso`} />
      </div>
      <section id="semaine">
        <h2>{summer ? "Été 2027" : `Hiver 2027-2028 · semaine ${week}`}</h2>
        <WeekGrid slots={shown} />
        {summer ? <p className="pm-soft">Lac-Saint-Louis et Montréal n&apos;ont pas encore de jour : ils s&apos;ouvrent seulement après les préventes.</p> : null}
      </section>
      {plan?.dated.length ? <section id="dates">
        <h2>Hors de la semaine type</h2>
        <div className="pm-table"><table>
          <thead><tr><th scope="col">Quand</th><th scope="col">Projet</th><th scope="col">À savoir</th></tr></thead>
          <tbody>{plan.dated.filter((d) => (who === "tout" || d.side === who) && (d.side === "nv" || !off.includes(PLAN_ID))).map((d) => <tr key={d.when + d.title}><th scope="row">{d.when}</th><td><Badge side={d.side} /> {d.title}</td><td>{d.note}</td></tr>)}</tbody>
        </table></div>
      </section> : null}
      <div className="pm-two">
        <section id="conflits" className="pm-card">
          <h3>Conflits d&apos;horaire</h3>
          {s.clashes.length ? <ul>{s.clashes.map((c) => <li key={c.a.id + c.b.id}>{DAYS[c.a.day]} : {c.a.title} et {c.b.title} ({c.why})</li>)}</ul> : <p data-tone="good">0 conflit. Tu n&apos;es jamais à deux endroits en même temps et aucun terrain n&apos;est pris deux fois.</p>}
        </section>
        <section id="deplacements" className="pm-card">
          <h3>Déplacements entre sites</h3>
          {s.trips.length ? <ul>{s.trips.map((t) => <li key={`${t.day}-${t.from}-${t.to}`}>{DAYS[t.day]} : {t.from} → {t.to}, {t.gap} min entre les deux</li>)}</ul> : <p>Aucun déplacement entre deux sites dans une même journée.</p>}
          <p className="pm-soft">Le calendrier exige au moins {TRAVEL_MIN} minutes de route entre deux sites.</p>
        </section>
      </div>
      <section id="lieux">
        <h2>Terrains utilisés</h2>
        <div className="pm-table"><table>
          <thead><tr><th scope="col">Terrain</th><th scope="col">Pour</th><th scope="col">Jours</th><th scope="col" className="num">Heures par semaine</th><th scope="col" className="num">Coachs au plus</th></tr></thead>
          <tbody>{s.places.map((p) => <tr key={p.place}><th scope="row">{p.place}</th><td>{p.sides.map((x) => <span key={x}><Badge side={x} /> </span>)}</td><td>{p.days.map((d) => DAYS[d]).join(", ")}</td><td className="num">{hours(p.hours)}</td><td className="num">{p.maxCoaches}</td></tr>)}</tbody>
        </table></div>
      </section>
      <section id="coachs">
        <h2>Maximum de coachs sur place</h2>
        <p>Tous terrains confondus, la pointe est de {s.peak.count} coachs en même temps, {DAYS[s.peak.day].toLowerCase()} à {clock(s.peak.at)}.</p>
        {!summer ? <div className="pm-table"><table>
          <thead><tr><th scope="col">Programme</th><th scope="col">Surface</th><th scope="col">Encadrement</th><th scope="col" className="num">Maximum</th></tr></thead>
          <tbody>{MAX_COACHES.map((c) => <tr key={c.program}><th scope="row"><Badge side={c.side} /> {c.program}</th><td>{c.surface}</td><td>{c.coaches}</td><td className="num">{c.max}</td></tr>)}</tbody>
        </table></div> : null}
      </section>
      <section id="occupation">
        <h2>Occupation des terrains</h2>
        <Tabs label="Places remplies" value={fillKey} onChange={setFillKey} options={FILLS} />
        <FieldDensityGrid groups={fieldsAt(summer ? "ete" : "hiver", Number(fillKey) / 100, off)} />
      </section>
    </div>
  );
}
