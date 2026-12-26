/** Hôtel d'un tournoi (JP, 22 déc. 2026) : Christine fait le suivi avec l'hôtel. Règles pures, sans base ni réseau.
 *  L'hôtel vit dans `presentation.tournament.hotel` ; les chambres de chaque famille dans `tournament_responses.stay`.
 *  Chaque famille réserve et paie sa chambre : cet argent n'entre jamais dans les revenus de l'académie. */
import type { Lodging, OfferStatus, TournamentAnswer } from "./tournaments-core";

export interface BookingLink {
  label: string;
  url: string;
}

export const MAX_LINKS = 6;

export interface TournamentHotel {
  name: string;
  address: string;
  phone: string;
  /** Prix d'une chambre pour une nuit, taxes comprises. null = pas encore connu. */
  nightCents: number | null;
  /** Ce qui est inclus (ex. « Déjeuner inclus »). */
  included: string;
  /** Liens de réservation (ex. « 1 nuit », « 2 nuits »), ouverts d'un bouton par les familles. */
  links: BookingLink[];
  /** Code du tarif de groupe. */
  code: string;
  /** Date limite pour réserver (AAAA-MM-JJ). */
  bookBy: string | null;
  note: string;
  /** Montré aux familles qui viennent avec hôtel (il faut aussi le nom de l'hôtel). */
  visible: boolean;
  /** Chambres de l'académie : une seule, pour JP, aucun autre entraîneur (JP, 27 déc. 2026). 0 = comptée dans un autre tournoi. */
  staff: { label: string; rooms: number; nights: number; booked: boolean };
}

export interface Stay {
  rooms: number;
  nights: number;
  booked: boolean;
  /** Personnes de la famille qui viennent, la joueuse comprise ; null = pas encore demandé, jamais deviné. */
  people: number | null;
}
export const MAX_PEOPLE = 12;

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const between = (v: unknown, min: number, max: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d);

/** Un lien collé sans « https:// » est complété ; tout ce qui n'est pas une adresse web est refusé. */
export function cleanUrl(v: unknown): string {
  const raw = str(v, 1000);
  if (!raw) return "";
  const url = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  try {
    const u = new URL(url);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") ? u.toString() : "";
  } catch {
    return "";
  }
}

export function readHotel(raw: unknown): TournamentHotel {
  const h = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const by = str(h.bookBy, 10);
  return {
    name: str(h.name, 120),
    address: str(h.address),
    phone: str(h.phone, 40),
    nightCents: typeof h.nightCents === "number" && h.nightCents > 0 ? Math.round(h.nightCents) : null,
    included: str(h.included),
    links: (Array.isArray(h.links) ? h.links : [])
      .map((l) => ({ label: str((l as BookingLink)?.label, 60), url: cleanUrl((l as BookingLink)?.url) }))
      .filter((l) => l.url)
      .slice(0, MAX_LINKS),
    code: str(h.code, 60),
    bookBy: /^\d{4}-\d{2}-\d{2}$/.test(by) ? by : null,
    note: str(h.note, 600),
    visible: h.visible !== false,
    staff: readStaff(h.staff)
  };
}

function readStaff(raw: unknown): TournamentHotel["staff"] {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { label: str(s.label, 60) || "JP Coach", rooms: between(s.rooms, 0, 5, 1), nights: between(s.nights, 1, 7, 1), booked: s.booked === true };
}

/** Sans précision : une chambre, une nuit. */
export function readStay(raw: unknown): Stay {
  const s = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { rooms: between(s.rooms, 1, 5, 1), nights: between(s.nights, 1, 7, 1), booked: s.booked === true, people: typeof s.people === "number" && s.people >= 1 ? between(s.people, 1, MAX_PEOPLE, 1) : null };
}

export interface HotelRow {
  id: string | null;
  girl: string;
  parentName: string;
  parentEmail: string;
  answer: TournamentAnswer | null;
  lodging: Lodging | null;
  offerStatus: OfferStatus | null;
  stay: unknown;
}

export type Coming = "confirmee" | "a_payer" | "disponible" | "a_confirmer" | "non" | "sans_reponse";

/** Vient-elle ? Seule une place payée est une présence confirmée. */
export function comingOf(r: Pick<HotelRow, "answer" | "offerStatus">): Coming {
  if (r.offerStatus === "payee") return "confirmee";
  if (r.offerStatus === "retiree" || r.offerStatus === "expiree" || r.answer === "pas_cette_fois") return "non";
  if (r.offerStatus === "offerte") return "a_payer";
  if (r.answer === "disponible") return "disponible";
  if (r.answer === "interessee") return "a_confirmer";
  return "sans_reponse";
}

export const COMING_LABEL: Record<Coming, string> = {
  confirmee: "Place payée",
  a_payer: "Place offerte, pas encore payée",
  disponible: "Disponible, pas encore de place payée",
  a_confirmer: "Intéressée, à confirmer",
  non: "Ne vient pas",
  sans_reponse: "Pas de réponse"
};

export interface HotelFamily {
  key: string;
  /** Réponses de la famille : deux sœurs partagent la même chambre au départ. */
  ids: string[];
  girls: string[];
  parentName: string;
  parentEmail: string;
  confirmed: boolean;
  coming: Coming;
  stay: Stay;
  totalCents: number | null;
}

export interface HotelBoard {
  families: HotelFamily[];
  /** Chambres des places payées seulement : ce qu'on peut dire à l'hôtel sans se tromper. */
  confirmedRooms: number;
  /** Toutes les chambres, places pas encore payées comprises. */
  rooms: number;
  roomNights: number;
  booked: number;
  totalCents: number | null;
  /** Viennent, mais sans chambre. */
  noHotel: HotelRow[];
  /** Pas encore sûr : intéressée, sans réponse, place pas payée sans choix d'hôtel. */
  unsure: HotelRow[];
  notComing: HotelRow[];
}

export function stayCents(nightCents: number | null, stay: Stay): number | null {
  return nightCents == null ? null : nightCents * stay.rooms * stay.nights;
}

export function hotelBoard(rows: HotelRow[], nightCents: number | null): HotelBoard {
  const families = new Map<string, HotelFamily>();
  const noHotel: HotelRow[] = [];
  const unsure: HotelRow[] = [];
  const notComing: HotelRow[] = [];
  for (const r of rows) {
    const c = comingOf(r);
    if (c === "non") notComing.push(r);
    else if (c === "sans_reponse" || c === "a_confirmer" || !r.lodging || !r.id) unsure.push(r);
    else if (r.lodging === "sans_hotel") noHotel.push(r);
    else {
      const key = r.parentEmail.trim().toLowerCase() || r.id;
      const f = families.get(key);
      if (f) {
        f.ids.push(r.id);
        f.girls.push(r.girl);
        if (c === "confirmee") {
          f.confirmed = true;
          f.coming = c;
        }
      } else {
        const stay = readStay(r.stay);
        families.set(key, { key, ids: [r.id], girls: [r.girl], parentName: r.parentName, parentEmail: r.parentEmail, confirmed: c === "confirmee", coming: c, stay, totalCents: stayCents(nightCents, stay) });
      }
    }
  }
  const list = [...families.values()].sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || a.girls[0].localeCompare(b.girls[0], "fr"));
  const sum = (f: (x: HotelFamily) => number) => list.reduce((s, x) => s + f(x), 0);
  return {
    families: list,
    confirmedRooms: sum((f) => (f.confirmed ? f.stay.rooms : 0)),
    rooms: sum((f) => f.stay.rooms),
    roomNights: sum((f) => f.stay.rooms * f.stay.nights),
    booked: list.filter((f) => f.stay.booked).length,
    totalCents: nightCents == null ? null : sum((f) => f.totalCents ?? 0),
    noHotel,
    unsure,
    notComing
  };
}

const n = (x: number, w: string) => `${x} ${w}${x > 1 ? "s" : ""}`;

/** Liste à copier pour l'hôtel : noms des parents, chambres et nuits. Jamais le nom d'une enfant ni un courriel. */
export function hotelListText(board: HotelBoard, staff: TournamentHotel["staff"] | null = null): string {
  return [
    ...board.families.filter((f) => f.confirmed).map((f) => `${f.parentName || "Nom à confirmer"} : ${n(f.stay.rooms, "chambre")}, ${n(f.stay.nights, "nuit")}`),
    ...(staff?.rooms ? [`${staff.label} (académie) : ${n(staff.rooms, "chambre")}, ${n(staff.nights, "nuit")}`] : [])
  ].join("\n");
}

export interface StaySummary {
  /** Filles dont la place est payée, puis celles qui sont disponibles sans avoir payé. */
  girls: number;
  maybeGirls: number;
  /** Familles sûres qui prennent une chambre, et filles sûres qui viennent sans. */
  withRoom: number;
  withoutRoom: number;
  /** Chambres des familles sûres, puis avec celle de l'académie. */
  familyRooms: number;
  staffRooms: number;
  rooms: number;
  /** Personnes des familles sûres qui ont répondu, et familles à qui il faut encore le demander. */
  people: number;
  peopleToAsk: number;
}
/** Tout ce qu'il faut pour s'organiser, d'un coup d'œil (JP, 27 déc. 2026 : « combien de personnes, qui prend une chambre, qui n'en prend pas »). */
export function staySummary(board: HotelBoard, staff: TournamentHotel["staff"]): StaySummary {
  const sure = board.families.filter((f) => f.confirmed);
  const alone = board.noHotel.filter((r) => comingOf(r) === "confirmee");
  const people = [...sure.map((f) => f.stay.people), ...alone.map((r) => readStay(r.stay).people)];
  return {
    girls: sure.reduce((t, f) => t + f.girls.length, 0) + alone.length,
    maybeGirls: board.families.filter((f) => !f.confirmed).reduce((t, f) => t + f.girls.length, 0) + board.noHotel.length - alone.length,
    withRoom: sure.length, withoutRoom: alone.length,
    familyRooms: board.confirmedRooms, staffRooms: staff.rooms, rooms: board.confirmedRooms + staff.rooms,
    people: people.reduce((t: number, x) => t + (x ?? 0), 0), peopleToAsk: people.filter((x) => x === null).length
  };
}

/** Le résumé à coller dans un message à Christine : pour l'équipe seulement, il nomme les filles. */
export function summaryText(title: string, when: string, board: HotelBoard, staff: TournamentHotel["staff"]): string {
  const s = staySummary(board, staff);
  const line = (f: HotelFamily) => `- ${f.girls.join(" et ")} (${f.parentName || "parent à noter"}) : ${n(f.stay.rooms, "chambre")}, ${n(f.stay.nights, "nuit")}, ${f.stay.people ? n(f.stay.people, "personne") : "nombre de personnes à demander"}${f.stay.booked ? ", réservée" : ""}`;
  const block = (label: string, lines: string[]) => (lines.length ? ["", `${label} (${lines.length})`, ...lines] : []);
  return [
    `${title}${when ? `, ${when}` : ""}`,
    `Joueuses, place payée : ${s.girls}`,
    `Chambres à prévoir : ${s.rooms}${s.staffRooms ? `, dont ${s.staffRooms} pour ${staff.label} (aucun autre entraîneur)` : ""}`,
    `Personnes : ${s.people ? `${s.people} connues` : "pas encore demandé"}${s.peopleToAsk ? `, ${n(s.peopleToAsk, "famille")} à demander` : ""}`,
    ...block("Prennent une chambre", board.families.filter((f) => f.confirmed).map(line)),
    ...block("Viennent sans chambre", board.noHotel.filter((r) => comingOf(r) === "confirmee").map((r) => `- ${r.girl}`)),
    ...block("Disponibles, place pas encore payée", [...board.families.filter((f) => !f.confirmed).map(line), ...board.noHotel.filter((r) => comingOf(r) !== "confirmee").map((r) => `- ${r.girl} : sans chambre`)]),
    ...block("Pas encore sûr", board.unsure.map((r) => `- ${r.girl} : ${COMING_LABEL[comingOf(r)].toLowerCase()}`))
  ].join("\n");
}

export interface FamilyHotel {
  name: string;
  address: string;
  phone: string;
  nightCents: number | null;
  included: string;
  links: BookingLink[];
  code: string;
  bookBy: string | null;
  note: string;
  stay: Stay;
  totalCents: number | null;
}

/** Ce que voit une famille : seulement si elle a pris l'hôtel, qu'elle vient, et que l'hôtel est prêt à montrer. */
export function familyHotel(hotel: TournamentHotel, r: { response: TournamentAnswer | null; lodging: Lodging | null; offerStatus: OfferStatus | null; stay?: unknown } | null): FamilyHotel | null {
  if (!r || r.lodging !== "hotel" || !hotel.visible || !hotel.name) return null;
  const c = comingOf({ answer: r.response, offerStatus: r.offerStatus });
  if (c !== "confirmee" && c !== "a_payer" && c !== "disponible") return null;
  const stay = readStay(r.stay);
  return { name: hotel.name, address: hotel.address, phone: hotel.phone, nightCents: hotel.nightCents, included: hotel.included, links: hotel.links, code: hotel.code, bookBy: hotel.bookBy, note: hotel.note, stay, totalCents: stayCents(hotel.nightCents, stay) };
}
