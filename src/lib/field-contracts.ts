import { cityIn, ORDER, type Level } from "@/lib/project-credibility";
import type { FieldNeed } from "@/lib/prelim-schedule";
import { plain } from "@/lib/season-launch";

/** Contrats de terrain à aller chercher pour que la saison puisse ouvrir (JP, 26 déc. 2026). Les besoins viennent des fiches du lancement
 *  et de l'horaire préliminaire, jamais recopiés ; les contrats de l'an passé servent de repère. Ici on note seulement où on en est avec
 *  chacun. Pur, testé. */

export type Status = "a-trouver" | "contacte" | "prix-recu" | "reserve" | "signe" | "laisse";
export const STATUSES: { id: Status; label: string }[] = [
  { id: "a-trouver", label: "À aller chercher" }, { id: "contacte", label: "Contacté" }, { id: "prix-recu", label: "Prix reçu" },
  { id: "reserve", label: "Réservé, rien payé" }, { id: "signe", label: "Signé" }, { id: "laisse", label: "Pas besoin" }
];
export interface ContractRecord {
  status: Status;
  venue: string;
  contact: string;
  quoteCents: number | null;
  /** Date limite pour répondre ou signer. */
  by: string | null;
  notes: { on: string; text: string }[];
}
export const EMPTY_RECORD: ContractRecord = { status: "a-trouver", venue: "", contact: "", quoteCents: null, by: null, notes: [] };
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const isDay = (v: unknown): v is string => typeof v === "string" && /^20\d{2}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
export function cleanRecord(raw: any): ContractRecord {
  return {
    status: STATUSES.some((s) => s.id === raw?.status) ? raw.status : "a-trouver",
    venue: text(raw?.venue, 120),
    contact: text(raw?.contact, 160),
    quoteCents: Number.isInteger(raw?.quoteCents) && raw.quoteCents >= 0 && raw.quoteCents <= 100_000_000 ? raw.quoteCents : null,
    by: isDay(raw?.by) ? raw.by : null,
    notes: (Array.isArray(raw?.notes) ? raw.notes : []).flatMap((n: any) => (isDay(n?.on) && text(n?.text, 500) ? [{ on: n.on, text: text(n.text, 500) }] : [])).slice(-60)
  };
}
export function readRecords(raw: unknown): Record<string, ContractRecord> {
  let v: any = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      v = null;
    }
  }
  return Object.fromEntries(Object.entries((v && typeof v === "object" ? v : {}) as Record<string, unknown>).map(([k, r]) => [k, cleanRecord(r)]));
}

export interface FieldProgram {
  id: string;
  name: string;
  location: string;
  camp: boolean;
  level: Level;
  when: string;
  capacity: number;
  hours: number;
  cents: number;
}
export interface PastRental {
  id: string;
  venue: string;
  address: string;
  space: string;
  schedule: string;
  hours: number;
  totalCents: number;
  taxIncluded: boolean;
}
export interface Need {
  key: string;
  place: string;
  level: Level;
  programs: FieldProgram[];
  slots: FieldNeed[];
  past: PastRental[];
  /** Terrain prévu dans les fiches des programmes ; null = pas encore chiffré. */
  budgetCents: number | null;
  /** Un contrat de l'an passé que rien ne réclame encore : à renouveler ou pas. */
  renew: boolean;
}
/** Ces programmes-là partagent les plages de l'horaire préliminaire : pas de terrain à part. */
const SHARED = /^(academie|team valkyria|solo valkyria|new valkyria|privilege valkyria)\b/;

export function buildNeeds(programs: FieldProgram[], slots: FieldNeed[], rentals: PastRental[]): { needs: Need[]; shared: FieldProgram[] } {
  const by = new Map<string, Need>();
  const open = (key: string, place: string) => by.get(key) ?? (by.set(key, { key, place, level: "solide", programs: [], slots: [], past: [], budgetCents: null, renew: false }), by.get(key)!);
  const shared: FieldProgram[] = [];
  for (const p of programs) {
    const city = cityIn(`${p.name} ${p.location}`);
    if (!city && slots.length && !p.camp && SHARED.test(plain(p.name))) {
      shared.push(p);
      continue;
    }
    open(city && !p.camp ? plain(city) : `p:${p.id}`, city && !p.camp ? city : `Terrain pour ${p.name}`).programs.push(p);
  }
  for (const s of slots) open(plain(s.place), s.place).slots.push(s);
  for (const r of rentals) {
    const city = cityIn(`${r.venue} ${r.address}`);
    const need = city ? by.get(plain(city)) : undefined;
    if (need) need.past.push(r);
    else by.set(`past:${r.id}`, { key: `past:${r.id}`, place: r.venue, level: "confirmer", programs: [], slots: [], past: [r], budgetCents: null, renew: true });
  }
  const week = (n: Need) => n.slots.reduce((t, s) => t + s.hours, 0);
  const needs = [...by.values()].map((n) => {
    const cents = n.programs.reduce((t, p) => t + p.cents, 0);
    return { ...n, budgetCents: cents || null, level: n.programs.length ? ORDER[Math.min(...n.programs.map((p) => ORDER.indexOf(p.level)))] : n.level };
  });
  needs.sort((a, b) => Number(a.renew) - Number(b.renew) || ORDER.indexOf(a.level) - ORDER.indexOf(b.level) || week(b) - week(a) || a.place.localeCompare(b.place, "fr"));
  return { needs, shared };
}

/** Quoi faire avec ce terrain, selon la solidité de ce qui en dépend : jamais d'argent avancé sur un pari. */
export const ADVICE: Record<Level, string> = {
  solide: "Va le chercher en premier.",
  confirmer: "Demande une réservation sans payer. Signe quand tu as assez d'inscriptions.",
  pari: "Ne signe rien. Demande seulement le prix et les dates libres."
};
export const isHeld = (r: ContractRecord) => r.status === "reserve" || r.status === "signe";
export function progress(needs: Need[], records: Record<string, ContractRecord>) {
  const live = needs.filter((n) => !n.renew && (records[n.key]?.status ?? "a-trouver") !== "laisse");
  const held = live.filter((n) => records[n.key] && isHeld(records[n.key]));
  return { total: live.length, held: held.length, signed: held.filter((n) => records[n.key].status === "signe").length, toRenew: needs.filter((n) => n.renew && !records[n.key]).length, budgetCents: live.reduce((t, n) => t + (n.budgetCents ?? 0), 0), quotedCents: live.reduce((t, n) => t + (records[n.key]?.quoteCents ?? 0), 0) };
}
