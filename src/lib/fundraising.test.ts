import { expect, it } from "vitest";

import { campaignCalendar, computePot, fundProject, ideaPotential, normalizeCampaign, normalizeIdeas, raisedTotal, sortIdeas } from "@/lib/fundraising";

const ideas = normalizeIdeas([
  { id: "a", title: "Tirage", perGirlCents: 20_000, girls: 32, status: "oui", project: "V", gifts: [{ cents: 600, on: "2027-01-05" }, { cents: 400, on: "hier" }, { cents: -50 }] },
  { id: "b", title: "Refusée", perGirlCents: 90_000, girls: 32, status: "non", project: "V" },
  { id: "c", title: "Pas chiffrée", status: "bizarre" },
  { id: "d", title: "Vente", perGirlCents: 30_000, girls: 32, costCents: 100_000 },
  { title: "" }
]);

it("ce qu'une idée peut rapporter, sans cacher un coût inconnu", () => {
  expect(ideas).toHaveLength(4);
  expect(ideaPotential(ideas[0])).toEqual({ cents: 640_000, atMost: true });
  expect(ideaPotential(ideas[3])).toEqual({ cents: 860_000, atMost: false });
  expect(ideaPotential(ideas[2])).toBeNull();
  expect(ideas[2].status).toBe("idee");
});
it("les plus payantes d'abord, les refusées à la fin ; seul l'argent ramassé compte dans le total", () => {
  expect(sortIdeas(ideas).map((x) => x.id)).toEqual(["d", "a", "c", "b"]);
  expect(raisedTotal(ideas)).toBe(1_000);
});
it("le projet : objectif sans les idées refusées, et ce que chaque famille paie déjà en moins", () => {
  const p = fundProject("V", ideas, 32);
  expect(p).toMatchObject({ goalCents: 640_000, raisedCents: 1_000, offPerGirlCents: 31, pct: 0 });
  expect(ideas[0].gifts.map((g) => g.on)).toEqual(["2027-01-05", ""]);
  expect(fundProject("X", ideas, 0)).toMatchObject({ goalCents: 0, raisedCents: 0, offPerGirlCents: 0, pct: 0 });
});

const pot = (cents: number, on = "2027-02-01") => normalizeIdeas([{ id: "a", title: "A", status: "oui", on: "2027-06-05", gifts: [{ cents, on }] }]);
it("la cagnotte se partage également, et les sous qui restent ne disparaissent pas", () => {
  const c = normalizeCampaign({ girls: [{ name: "Léa B." }, { name: "Mia C." }, { name: "Zoé D." }] });
  expect(computePot(pot(100_000), c, 32, 400_000)).toMatchObject({ sharing: 3, planned: false, shareCents: 33_333, restCents: 1, leftCents: 366_667 });
  // Personne de confirmé : on montre pour le nombre prévu.
  expect(computePot(pot(64_000), normalizeCampaign(null), 32, 400_000)).toMatchObject({ sharing: 32, planned: true, shareCents: 2_000 });
});
it("une joueuse qui ne continue pas : sa part va également aux autres, jamais l'argent ramassé après son départ", () => {
  const c = normalizeCampaign({ girls: [{ name: "Léa B." }, { name: "Mia C.", leftOn: "2027-03-01" }, { name: "Zoé D." }] });
  const p = computePot([...pot(90_000), ...pot(10_000, "2027-04-01")], c, 32, 400_000);
  expect(p.departures).toMatchObject([{ shareCents: 30_000, others: 2, eachCents: 15_000 }]);
  // 30 000 chacune avant, 45 000 après son départ, puis la moitié des 10 000 suivants.
  expect(p.shareCents).toBe(50_000);
  const none = computePot(pot(5_000), normalizeCampaign({ girls: [{ name: "Mia C.", leftOn: "2027-03-01" }] }), 32, 1);
  expect(none).toMatchObject({ sharing: 0, shareCents: 0, restCents: 5_000 });
});
it("le calendrier : activités retenues et réunions dans l'ordre, sans date à la fin", () => {
  const xs = normalizeIdeas([{ id: "1", title: "Sans date", status: "oui" }, { id: "2", title: "Juin", status: "oui", on: "2027-06-05" }, { id: "3", title: "Idée", on: "2027-01-01" }]);
  const cal = campaignCalendar(xs, normalizeCampaign({ meetings: [{ on: "2027-01-20", time: "19:00", topic: "Départ" }, { topic: "sans date" }] }).meetings);
  expect(cal.map((x) => (x.kind === "reunion" ? x.meeting.topic : x.idea.title))).toEqual(["Départ", "Juin", "Sans date"]);
});
