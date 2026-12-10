import { describe, expect, it } from "vitest";

import { calendarWeeks, interviewsPerWeek, slotRemaining, weekQuotas, weekStart } from "@/lib/content-core";

describe("Création de contenu : règles", () => {
  it("la semaine commence le dimanche", () => {
    expect(weekStart("2026-11-13")).toBe("2026-11-08");
    expect(weekStart("2026-11-08")).toBe("2026-11-08");
    expect(weekStart("2026-11-14")).toBe("2026-11-08");
  });

  it("rythme des entrevues pour atteindre l'objectif avant la fin de la saison", () => {
    // 30 entrevues à faire du 21 nov. au 18 avr. (~22 semaines) : 2 par semaine.
    expect(interviewsPerWeek(0, "2026-11-13")).toBe(2);
    expect(interviewsPerWeek(30, "2026-12-01")).toBe(0);
    // En retard : il en reste 20 à 3 semaines de la fin.
    expect(interviewsPerWeek(10, "2027-03-28")).toBe(7);
  });

  it("une journée d'entrevues ne compte pas les familles qui ont décliné", () => {
    const slot = { id: "s1", day: "2026-11-21", start_time: "09:00", end_time: "11:00", place: "x", capacity: 3, note: null };
    expect(slotRemaining(slot, [{ slot_id: "s1", status: "confirmee" }, { slot_id: "s1", status: "decline" }, { slot_id: "s2", status: "confirmee" }])).toBe(2);
    expect(slotRemaining(slot, [{ slot_id: "s1", status: "confirmee" }, { slot_id: "s1", status: "filmee" }, { slot_id: "s1", status: "invitee" }, { slot_id: "s1", status: "confirmee" }])).toBe(0);
  });

  it("quotas de la semaine : photos à chaque match, 360° à chaque pratique en gymnase", () => {
    const q = weekQuotas({ published: 2, practices: 6, captured360: 4, matches: 3, matchPhotos: 1, veoPractices: 0, interviewsFilmed: 1, interviewsPerWeek: 2 });
    expect(q.find((x) => x.key === "ball360")).toMatchObject({ done: 4, target: 6 });
    expect(q.find((x) => x.key === "photos")).toMatchObject({ done: 1, target: 3 });
    expect(q.find((x) => x.key === "publications")?.target).toBe(3);
  });

  it("calendrier : 7 jours par semaine, chaque élément à sa date", () => {
    const w = calendarWeeks([{ date: "2026-11-17", kind: "prevu", title: "Reel ball mastery", postKind: "essai", angle: null, networks: [] }], "2026-11-13", 2);
    expect(w).toHaveLength(2);
    expect(w[0].start).toBe("2026-11-08");
    expect(w[1].days[2].date).toBe("2026-11-17");
    expect(w[1].days[2].items).toHaveLength(1);
  });
});

describe("entrevues cosy des journées solo", () => {
  it("deux plages après le dernier solo, vendredis et samedis au Club des Recrues seulement", async () => {
    const { soloInterviewSlots, COSY_GUIDE } = await import("@/lib/content-core");
    const s = soloInterviewSlots(
      [
        { day: "2027-01-08", lastEnd: "19:45", location: "Club des Recrues, Blainville" },
        { day: "2027-01-12", lastEnd: "19:45", location: "École Saint-Gabriel" },
        { day: "2027-03-05", lastEnd: "19:45", location: "Club des Recrues" }
      ],
      "2027-01-04",
      "2027-02-28"
    );
    expect(s).toHaveLength(2);
    expect(s[0]).toMatchObject({ day: "2027-01-08", startTime: "19:45", endTime: "20:10", capacity: 1 });
    expect(s[1].startTime).toBe("20:10");
    expect(COSY_GUIDE.map((g) => g.who)).toEqual(["Joueuse", "Parent"]);
  });
});

describe("entrevues cosy : jamais tard le soir", () => {
  it("avant le premier solo quand le dernier finit après 20 h", async () => {
    const { soloInterviewSlots } = await import("@/lib/content-core");
    const s = soloInterviewSlots([{ day: "2027-01-09", lastEnd: "20:45", firstStart: "17:00", location: "Club des Recrues" }], "2027-01-04", "2027-02-28");
    expect(s.map((x) => x.startTime)).toEqual(["16:10", "16:35"]);
  });
});
