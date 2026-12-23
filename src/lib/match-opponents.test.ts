import { describe, expect, it } from "vitest";

import { awayMatches, categoryLabel, gameLabel, groupOpponents, type OpponentTeamRow } from "@/lib/match-opponents";

const team = (o: Partial<OpponentTeamRow>): OpponentTeamRow => ({
  id: Math.random().toString(36).slice(2),
  org_name: "Dollard SC",
  org_key: "dollard",
  team_label: "F2016",
  team_gender: "filles",
  team_birth_year: 2016,
  team_birth_year_to: 2016,
  team_level: "AA",
  team_players: 12,
  team_count: 1,
  contact_name: "Marie",
  contact_email: "marie@dollard.ca",
  contact_phone: "514",
  notes: null,
  created_at: "2026-11-01",
  ...o
});

describe("adversaires", () => {
  it("regroupe les équipes et les matchs payés par club", () => {
    const list = groupOpponents(
      [team({}), team({ team_label: "F2015", team_birth_year: 2015, team_birth_year_to: 2015, team_count: 2 }), team({ org_name: "JF Prépa", org_key: "jfprepa", contact_email: "a@jf.ca" })],
      [
        { org_key: "dollard", org_name: "Dollard SC", status: "paid", price_cents: 15000, slot_date: "2026-11-07" },
        { org_key: "dollard", org_name: "Dollard SC", status: "paid", price_cents: 15000, slot_date: "2026-12-20" },
        { org_key: "dollard", org_name: "Dollard SC", status: "cancelled", price_cents: 15000, slot_date: "2026-11-30" }
      ],
      "2026-11-27"
    );
    const d = list.find((o) => o.key === "dollard")!;
    expect(d.teams).toHaveLength(2);
    expect(d.teamTotal).toBe(3);
    expect(d.contacts).toHaveLength(1);
    expect(d).toMatchObject({ matchesPaid: 2, paidCents: 30000, lastMatch: "2026-11-07", nextMatch: "2026-12-20", archived: false });
    expect(list[0].key).toBe("dollard");
  });

  it("un club est archivé quand toutes ses équipes le sont", () => {
    const [o] = groupOpponents([team({ archived_at: "2026-11-27" }), team({ archived_at: "2026-11-27" })], [], "2026-11-27");
    expect(o.archived).toBe(true);
    const [p] = groupOpponents([team({ archived_at: "2026-11-27" }), team({})], [], "2026-11-27");
    expect(p.archived).toBe(false);
  });

  it("écrit la catégorie", () => {
    expect(categoryLabel(team({ team_gender: "garcons", team_birth_year: 2015, team_birth_year_to: 2014, team_level: "Compétitif" }))).toBe("Garçons · 2014-2015 · Compétitif");
  });

  it("trouve les matchs qui ne sont sur aucune de nos plages", () => {
    const games = [
      { date: "2026-12-12", start: "16:30", end: "18:00", team: "Équipe 2015 INT", title: "Hors-concours Équipe 2015 INT c. JF Prépa", location: "Laval", type: "Match" },
      { date: "2026-12-13", start: "16:30", end: "18:30", team: "Équipe 2016-2017 AV", title: "Pre-season Équipe 2016-2017 AV vs. À déterminer", location: "Terrebonne", type: "Match" },
      { date: "2026-12-14", start: "18:00", end: "19:30", team: "Lundi", title: "Pratique", location: null, type: "Pratique" },
      { date: "2026-12-19", start: "10:00", end: "11:00", team: "Équipe 2015 AV", title: "ANNULÉE : match", location: null, type: "Match" },
      { date: "2026-11-20", start: "10:00", end: "11:00", team: "Équipe 2015 AV", title: "passé", location: null, type: "Match" }
    ];
    const away = awayMatches(games, [{ slot_date: "2026-12-13", start_time: "16:30" }], "2026-11-27");
    expect(away.map((g) => g.date)).toEqual(["2026-12-12"]);
    expect(gameLabel(away[0].title)).toBe("Équipe 2015 INT c. JF Prépa");
  });
});

describe("catégories d'un club en un coup d'œil (JP, 8 déc. 2026)", () => {
  it("ramène le calibre à AV / INT", async () => {
    const { tierOf } = await import("@/lib/match-opponents");
    expect([tierOf("Compétitif"), tierOf("D1"), tierOf("AA"), tierOf("Élite"), tierOf("Intermédiaire"), tierOf("D2"), tierOf("À préciser"), tierOf("Récréatif")]).toEqual(["AV", "AV", "AV", "AV", "INT", "INT", null, "REC"]);
  });
  it("une pastille par catégorie, doublons fusionnés, filles d'abord puis par année", async () => {
    const { categoryChips } = await import("@/lib/match-opponents");
    const t = (g: string | null, y: number | null, lvl: string, to: number | null = null, n = 1) => ({ team_gender: g, team_birth_year: y, team_birth_year_to: to, team_level: lvl, team_count: n });
    const chips = categoryChips([t("garcons", 2015, "Compétitif"), t("filles", 2016, "Intermédiaire"), t("filles", 2015, "D1", 2015), t("filles", 2015, "Compétitif", null, 2), t("filles", 2014, "AA", 2015), t(null, null, "À préciser")]);
    expect(chips.map((c) => [c.gender, c.label, c.count])).toEqual([
      ["filles", "2014-2015 AV", 1],
      ["filles", "2015 AV", 3],
      ["filles", "2016 INT", 1],
      ["garcons", "2015 AV", 1],
      [null, "À préciser", 1]
    ]);
  });
});

describe("carnet des clubs (Christine, 16 déc. 2026)", () => {
  it("un club noté au carnet sans fiche apparaît ; avec une fiche, un seul club et le contact du carnet passe d'abord", async () => {
    const { mergeClubBook } = await import("@/lib/match-opponents");
    const opps = groupOpponents([team({ source: "formulaire" })], [], "2026-12-16");
    const book = [
      { org_key: "dollard", org_name: "Dollard", contact_name: "Paul", contact_email: "", contact_phone: null, website: "https://dollard.ca", status: null, notes: [], created_at: "2026-12-01" },
      { org_key: "esm", org_name: "ESM", contact_name: "Lise", contact_email: "lise@esm.ca", contact_phone: "450", website: null, status: "discussion" as const, notes: [], created_at: "2026-12-01" }
    ];
    const clubs = mergeClubBook(opps, book);
    expect(clubs.map((c) => c.key).sort()).toEqual(["dollard", "esm"]);
    const d = clubs.find((c) => c.key === "dollard")!;
    expect(d.contact).toEqual({ name: "Paul", email: "marie@dollard.ca", phone: "514", website: "https://dollard.ca" });
    expect(d.filledForm).toBe(true);
    const e = clubs.find((c) => c.key === "esm")!;
    expect(e.inBook && !e.filledForm && e.teams.length === 0).toBe(true);
    expect(e.contacts[0].email).toBe("lise@esm.ca");
  });

  it("la fiche remplie plus tard complète seulement les champs vides", async () => {
    const { completeFromForm } = await import("@/lib/match-opponents");
    expect(completeFromForm({ contact_name: "Lise", contact_email: "", contact_phone: null }, { name: "Autre", email: "x@esm.ca", phone: "514" })).toEqual({ contact_email: "x@esm.ca", contact_phone: "514" });
    expect(completeFromForm({ contact_name: "Lise", contact_email: "lise@esm.ca", contact_phone: "450" }, { name: "Autre", email: "x@esm.ca", phone: "514" })).toEqual({});
  });

  it("statut : ne plus inviter l'emporte, un club qui a joué « a déjà joué »", async () => {
    const { clubStatus } = await import("@/lib/match-opponents");
    expect(clubStatus("ne-plus-inviter", true)).toBe("ne-plus-inviter");
    expect(clubStatus(null, true)).toBe("a-joue");
    expect(clubStatus("discussion", true)).toBe("a-joue");
    expect(clubStatus(null, false)).toBe("discussion");
    expect(clubStatus("a-joue", false)).toBe("a-joue");
  });

  it("clubs à relancer : en discussion, sans match à venir, sans échange depuis 7 jours", async () => {
    const { mergeClubBook, clubsToFollowUp } = await import("@/lib/match-opponents");
    const note = (on: string) => ({ id: on, on, by: "Christine", withWho: null, text: "appel", at: `${on}T10:00:00Z` });
    const row = (key: string, notes: ReturnType<typeof note>[], status: "discussion" | "ne-plus-inviter" | null = null) => ({ org_key: key, org_name: key.toUpperCase(), contact_name: null, contact_email: null, contact_phone: null, website: null, status, notes, created_at: "2026-12-01" });
    const clubs = mergeClubBook([], [row("recent", [note("2026-12-14")]), row("vieux", [note("2026-12-01")]), row("jamais", []), row("non", [], "ne-plus-inviter")]);
    const list = clubsToFollowUp(clubs, "2026-12-16");
    expect(list.map((f) => f.club.key)).toEqual(["jamais", "vieux"]);
    expect(list[1].reason).toBe("Dernier échange il y a 15 jours");
  });

  it("en attente d'un retour : à relancer d'abord, ceux notés aujourd'hui à la fin", async () => {
    const { mergeClubBook, awaitingReply, appendNote } = await import("@/lib/match-opponents");
    const note = (on: string) => ({ id: on, on, by: "Christine", withWho: null, text: "appel", at: `${on}T10:00:00Z` });
    const row = (key: string, notes: ReturnType<typeof note>[], status: "a-joue" | null = null) => ({ org_key: key, org_name: key.toUpperCase(), contact_name: null, contact_email: null, contact_phone: null, website: null, status, notes, created_at: "2026-12-01" });
    const list = awaitingReply(mergeClubBook([], [row("fait", [note("2026-12-23")]), row("hier", [note("2026-12-22")]), row("vieux", [note("2026-12-01")]), row("jamais", []), row("joue", [], "a-joue")]), "2026-12-23");
    expect(list.map((w) => [w.club.key, w.doneToday])).toEqual([["jamais", false], ["vieux", false], ["hier", false], ["fait", true]]);
    expect(list[2].reason).toBe("Dernier échange hier");
    // Le même envoi reçu deux fois n'ajoute la note qu'une fois.
    expect(appendNote(appendNote(null, note("a")), note("a"))).toHaveLength(1);
  });

  it("clubs déjà au carnet pendant qu'on tape", async () => {
    const { lookAlikes } = await import("@/lib/match-opponents");
    const clubs = [{ key: "footstar", name: "Foot Star" }, { key: "atleticoottawajuniors", name: "Atletico Ottawa Juniors" }, { key: "esmcanada", name: "Académie E.S.M. Canada" }];
    expect(lookAlikes("footstar", clubs).same?.name).toBe("Foot Star");
    expect(lookAlikes("ESM", clubs).same?.name).toBe("Académie E.S.M. Canada");
    expect(lookAlikes("ottawa", clubs).same?.name).toBe("Atletico Ottawa Juniors");
    expect(lookAlikes("fo", clubs)).toEqual({ same: null, others: [] });
    expect(lookAlikes("Dollard", clubs)).toEqual({ same: null, others: [] });
  });

  it("note propre et site nettoyé", async () => {
    const { normalizeNote, cleanWebsite } = await import("@/lib/match-opponents");
    expect(normalizeNote({ text: "  " }, "2026-12-16", "a", "t")).toBeNull();
    expect(normalizeNote({ text: "Rappel lundi", on: "2027-01-01", by: "" }, "2026-12-16", "a", "t")).toEqual({ id: "a", on: "2026-12-16", by: "Nous", withWho: null, text: "Rappel lundi", at: "t" });
    expect(cleanWebsite("esmcanada.ca")).toBe("https://esmcanada.ca");
    expect(cleanWebsite("pas un site")).toBe("");
  });
});
