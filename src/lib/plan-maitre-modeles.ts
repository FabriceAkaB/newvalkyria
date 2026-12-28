import { EMPTY_INPUTS } from "@/lib/launch-calculator";
import { BASELINE_PROGRAMS, computeProgram, EMPLOYER_TAX, type ProgramDef } from "@/lib/plan-maitre-ete-2027";
import { summerBoys } from "@/lib/plan-maitre-annee";
import { winterRows, type Side } from "@/lib/plan-maitre-hiver-2027";
import { EMPTY_ITEM, formOf, type SimForm } from "@/lib/project-simulator";

/** Les programmes du Plan maître prêts à remplir le simulateur (JP, 27 déc. 2026). Rien n'est enregistré tant que JP ne garde pas la fiche. */

export interface PlanTemplate { id: string; season: string; side: Side; name: string; form: SimForm }
const c = (n: number) => Math.round(n * 100);
const blank = (season: string): SimForm => ({ ...formOf("", { ...EMPTY_INPUTS, season }), items: [EMPTY_ITEM], coaches: [] });
const kit = (n: number) => (n > 0 ? [{ ...EMPTY_ITEM, costCents: c(n) }] : [EMPTY_ITEM]);

const SUMMER_AT: Record<string, [number[], string, string, string]> = {
  rosemere: [[1], "18:00", "20:45", "CMR Rosemère · Terrain 2"],
  "st-jerome": [[2], "18:00", "20:45", "Complexe Claude-Beaulieu"],
  academie: [[6], "17:00", "19:55", "Rosemère"],
  vendredi: [[5], "18:00", "19:30", "Parc Rosemère · 5v5 extérieur"],
  "garcons-ete": [[4], "18:00", "20:30", "7v7 intérieur à confirmer"]
};

function summer(p: ProgramDef): PlanTemplate {
  const season = "Été 2027";
  const r = computeProgram(p, "18x1.25", 1, 0, false);
  const at = SUMMER_AT[p.id];
  const camp = p.kind === "camp";
  const sessions = p.kind === "clinic" ? (p.fixedSessions ?? 8) : 18;
  const dur = p.kind === "clinic" ? (p.fixedDurH ?? 1.25) : (p.sessionDurH ?? 1.25);
  return {
    id: p.id, season, side: "nv", name: p.name,
    form: {
      ...blank(season), name: p.name, format: camp ? "camp" : "program", priceCents: c(p.price), players: p.cap,
      sessions, hours: camp ? (p.campSoccerH ?? 3) : dur * p.blocks, weeks: p.campWeeks ?? 0, perWeek: camp ? p.cap / (p.campWeeks ?? 1) : 0, daysPerWeek: p.campDaysPerWeek ?? 5,
      fieldHourlyCents: c(p.fieldRate), fieldHours: r.hours,
      coaches: p.coachRates.map((h, i) => ({ name: `Éducateur ${i + 1}`, hourlyCents: c(h), hours: r.hours })),
      items: kit(p.kit), marketingCents: c(p.fixedOther + p.extraFixed), otherCents: c(r.coachCost - r.coachCost / EMPLOYER_TAX),
      days: at?.[0] ?? [], startTime: at?.[1] ?? null, endTime: at?.[2] ?? null, location: at?.[3] ?? ""
    }
  };
}

/** Prix, séances, durée, tarif du lieu, jour, heures et lieu de chaque programme d'hiver. */
const WINTER: Record<string, { price: number; months: number; sessions: number; hours: number; rate: number; day: number; from: string; to: string; place: string; kit: number; camp?: boolean }> = {
  elite: { price: 175, months: 6, sessions: 38, hours: 1.5, rate: 215, day: 7, from: "16:30", to: "18:00", place: "Terrebonne · Terrain 4", kit: 55 },
  "pre-f1": { price: 110, months: 6, sessions: 22, hours: 1.5, rate: 35, day: 3, from: "18:00", to: "19:30", place: "Gymnase Voltige", kit: 45 },
  "pre-f2": { price: 155, months: 6, sessions: 31, hours: 1.5, rate: 202, day: 6, from: "08:15", to: "09:45", place: "CMR Rosemère · Terrain 2", kit: 45 },
  terrebonne: { price: 210, months: 0, sessions: 21, hours: 1, rate: 215, day: 7, from: "18:00", to: "19:00", place: "Terrebonne · Terrain 4", kit: 0 },
  "camp-mars": { price: 289, months: 0, sessions: 5, hours: 3, rate: 35, day: 1, from: "09:00", to: "12:00", place: "Gymnases du camp de mars", kit: 0, camp: true },
  garcons: { price: 110, months: 6, sessions: 22, hours: 1.5, rate: 35, day: 2, from: "18:00", to: "21:00", place: "Gymnase Voltige", kit: 45 },
  prives: { price: 125, months: 0, sessions: 32, hours: 1, rate: 75, day: 6, from: "20:00", to: "21:00", place: "Club des Recrues · Local 108", kit: 0 },
  "semi-prive": { price: 235, months: 6, sessions: 22, hours: 1, rate: 75, day: 6, from: "17:00", to: "19:00", place: "Club des Recrues · Local 108", kit: 45 },
  cliniques: { price: 324, months: 0, sessions: 6, hours: 1, rate: 75, day: 6, from: "19:00", to: "20:00", place: "Club des Recrues · Local 108", kit: 0 }
};

function winter(): PlanTemplate[] {
  const season = "Hiver 2027-2028";
  return winterRows({ fill: 1 }).map((r) => {
    const w = WINTER[r.id];
    const name = r.side === "perso" ? `Perso · ${r.name}` : r.name;
    // Les revenus des visiteurs sont répartis sur le prix, pour que la fiche garde le même total.
    const extra = r.cap ? r.visitors / r.cap : 0;
    const price = w.price + extra / (w.months || 1);
    const perMonth = w.months ? Math.round((w.sessions / w.months) * 100) / 100 : 0;
    const coach = r.coach / EMPLOYER_TAX;
    return {
      id: r.id, season, side: r.side, name,
      form: {
        ...blank(season), name, format: w.camp ? "camp" : w.months ? "mensuel" : "program", priceCents: c(price), players: r.cap,
        months: w.months, perMonth, sessions: w.sessions, hours: w.hours, weeks: w.camp ? 1 : 0, perWeek: w.camp ? r.cap : 0, daysPerWeek: 5,
        fieldHourlyCents: c(w.rate), fieldHours: Math.round((r.venue / w.rate) * 100) / 100,
        coaches: [{ name: "Éducateurs", hourlyCents: 3000, hours: Math.round((coach / 30) * 100) / 100 }],
        items: kit(w.kit), otherCents: c(Math.max(0, r.other - r.enrolled * w.kit) + (r.coach - coach)),
        days: w.camp ? [1, 2, 3, 4, 5] : [w.day], startTime: w.from, endTime: w.to, location: w.place
      }
    };
  });
}

function boys(): PlanTemplate {
  const t = summer(summerBoys());
  const name = `Perso · ${t.name}`;
  return { ...t, side: "perso", name, form: { ...t.form, name } };
}

export const planTemplates = (): PlanTemplate[] => [...BASELINE_PROGRAMS.map(summer), boys(), ...winter()];
