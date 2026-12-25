import { describe, expect, it } from "vitest";

import { askText, nextAskOn, promisesFor, addMonths, codeBase, creditTerms, defaultMessageDay, guaranteeDue, heldSentence, messageLate, needsFollowUp, newPartner, normalizePartner, normalizeTerms, parsePartnerCode, partnerResults, pitchEmail, shareSentence, withStatus, type Partner, type PartnerRow } from "@/lib/club-partners";
import { clubsToFollowUp, mergeClubBook, toMapInput } from "@/lib/match-opponents";

const partner = (o: Partial<Partner> = {}): Partner => ({ ...newPartner(false), status: "accepte", ...o });
const row = (o: Partial<PartnerRow>): PartnerRow => ({ id: Math.random().toString(36), girl: "lea|roy", firstName: "Léa", lastName: "Roy", dob: null, partnerCode: null, createdAt: "2027-01-05T15:00:00Z", isTrial: false, status: "paid", program: "Team Valkyria", excluded: false, receipts: [], ...o });

describe("académies partenaires", () => {
  it("compte la part après 30 jours, et retire ce qui est déjà versé", () => {
    const rows = [row({ partnerCode: "PRIMO27", receipts: [{ cents: 60000, on: "2027-01-10" }] })];
    const early = partnerResults("PRIMO27", partner(), rows, "2027-02-08");
    expect(early).toMatchObject({ sent: 1, registered: 1, receivedCents: 60000, shareCents: 30000, dueCents: 0, waitingCents: 30000 });
    const late = partnerResults("PRIMO27", partner(), rows, "2027-02-09");
    expect(late).toMatchObject({ dueCents: 30000, waitingCents: 0, netCents: 60000 - 30000 - 1770 });
    const paid = partner({ payouts: [{ id: "1", on: "2027-02-10", cents: 30000, note: null, by: "JP" }] });
    expect(partnerResults("PRIMO27", paid, rows, "2027-02-11").dueCents).toBe(0);
  });

  it("suit la fille dans ses autres programmes pendant un an, pas après", () => {
    const rows = [
      row({ partnerCode: "PRIMO27", receipts: [{ cents: 40000, on: "2027-01-10" }] }),
      row({ createdAt: "2027-04-01", program: "Été", receipts: [{ cents: 50000, on: "2027-04-01" }] }),
      row({ createdAt: "2028-01-10", program: "Hiver", receipts: [{ cents: 90000, on: "2028-01-10" }] })
    ];
    const r = partnerResults("PRIMO27", partner({ terms: normalizeTerms({ rateFirst: 0.5, rateNext: 0.25 }) }), rows, "2028-06-01");
    expect(r.shareCents).toBe(20000 + 12500);
    expect(r.girls[0].programs).toEqual(["Team Valkyria", "Été"]);
  });

  it("applique le maximum par programme, même en versements", () => {
    const rows = [row({ partnerCode: "PRIMO27", receipts: [{ cents: 75000, on: "2027-01-10" }, { cents: 70495, on: "2027-02-10" }] })];
    expect(partnerResults("PRIMO27", partner(), rows, "2027-05-01")).toMatchObject({ shareCents: 47500, dueCents: 47500 });
  });

  it("donne un meilleur taux et un plafond plus haut en crédit", () => {
    const r = (cents: number) => partnerResults("PRIMO27", partner({ reward: "credit" }), [row({ partnerCode: "PRIMO27", receipts: [{ cents, on: "2027-01-10" }] })], "2027-05-01").shareCents;
    expect(r(50000)).toBe(30000);
    expect(r(145495)).toBe(57000);
  });

  it("ne compte pas une fille déjà connue, un essai, un tournoi ni un remboursement", () => {
    const known = [row({ createdAt: "2026-09-01", receipts: [{ cents: 50000, on: "2026-09-01" }] }), row({ partnerCode: "PRIMO27", receipts: [{ cents: 50000, on: "2027-01-10" }] })];
    expect(partnerResults("PRIMO27", partner(), known, "2027-05-01")).toMatchObject({ sent: 0, shareCents: 0 });
    expect(partnerResults("PRIMO27", partner(), [row({ partnerCode: "PRIMO27", isTrial: true, status: "pending" })], "2027-05-01")).toMatchObject({ sent: 1, registered: 0 });
    const others = [row({ partnerCode: "PRIMO27", status: "cancelled", receipts: [{ cents: 50000, on: "2027-01-10" }] }), row({ excluded: true, receipts: [{ cents: 7500, on: "2027-02-10" }] })];
    expect(partnerResults("PRIMO27", partner(), others, "2027-05-01")).toMatchObject({ sent: 1, registered: 0, shareCents: 0 });
  });

  it("donne la fille à la première académie, et sépare deux filles du même nom", () => {
    const two = [row({ partnerCode: "PRIMO27", isTrial: true, status: "pending" }), row({ partnerCode: "ESM12", createdAt: "2027-02-01", receipts: [{ cents: 50000, on: "2027-02-01" }] })];
    expect(partnerResults("PRIMO27", partner(), two, "2027-05-01").shareCents).toBe(25000);
    expect(partnerResults("ESM12", partner(), two, "2027-05-01").shareCents).toBe(0);
    const homonym = [row({ dob: "2015-03-01", createdAt: "2026-09-01", receipts: [{ cents: 50000, on: "2026-09-01" }] }), row({ dob: "2017-06-01", partnerCode: "PRIMO27", receipts: [{ cents: 40000, on: "2027-01-10" }] })];
    expect(partnerResults("PRIMO27", partner(), homonym, "2027-05-01")).toMatchObject({ sent: 1, receivedCents: 40000 });
  });

  it("fait un code lisible et refuse les mauvais", () => {
    expect(codeBase("Académie sportive Primo")).toBe("PRIMO");
    expect(codeBase("Académie E.S.M. Canada")).toBe("ESM");
    expect(codeBase("FC Laval")).toBe("LAVAL");
    expect(parsePartnerCode(" primo27 ")).toBe("PRIMO27");
    expect(parsePartnerCode("<script>")).toBeNull();
  });

  it("garde les dates de l'entente et relance après 4 jours", () => {
    const sent = withStatus(newPartner(true), "propose", "2027-01-05");
    expect(needsFollowUp(sent, "2027-01-08")).toBe(false);
    expect(needsFollowUp(sent, "2027-01-09")).toBe(true);
    const yes = withStatus(sent, "accepte", "2027-01-10");
    expect(yes).toMatchObject({ proposedOn: "2027-01-05", answeredOn: "2027-01-10" });
    expect(needsFollowUp(yes, "2027-02-01")).toBe(false);
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(normalizePartner(null)).toBeNull();
    expect(normalizeTerms({ rateFirst: 5, capCents: "" })).toMatchObject({ rateFirst: 0.6, capCents: 47500 });
  });

  it("dit la part clairement, et que l'académie est partenaire", () => {
    expect(shareSentence(normalizeTerms({}))).toBe("50 % de son premier programme, puis 20 % des suivants, pendant un an");
    expect(shareSentence(normalizeTerms({ rateNext: 0.5 }))).toBe("50 % de ses inscriptions pendant un an");
    // Une académie dont les filles viennent chez nous pour de bon ne promet jamais qu'elles restent ses joueuses.
    expect(promisesFor(true).join()).not.toMatch(/reste (une|votre) joueuse/);
    expect(normalizePartner({})!.transfer).toBe(false);
    expect(pitchEmail("Primo", "Marc Roy", normalizeTerms({}), "https://x", "2027-01-05").body).toContain("Bonjour Marc,");
  });

  it("en crédit, le reste de l'année monte dans la même proportion, pas à 60 %", () => {
    expect(creditTerms(normalizeTerms({}))).toMatchObject({ rateFirst: 0.6, rateNext: 0.24, capCents: 57000 });
    const rows = [row({ partnerCode: "PRIMO27", receipts: [{ cents: 50000, on: "2027-01-10" }] }), row({ createdAt: "2027-04-01", program: "Été", receipts: [{ cents: 50000, on: "2027-04-01" }] })];
    expect(partnerResults("PRIMO27", partner({ reward: "credit" }), rows, "2027-06-01").shareCents).toBe(30000 + 12000);
    expect(partnerResults("PRIMO27", partner(), rows, "2027-06-01").shareCents).toBe(25000 + 10000);
  });

  it("n'annonce les places gardées que jusqu'à leur date", () => {
    const t = normalizeTerms({});
    expect(heldSentence(t, "2027-02-15")).toBe("5 places de l'été 2027 sont gardées pour vos filles jusqu'au 15 février 2027.");
    expect(heldSentence(t, "2027-02-16")).toBeNull();
    expect(heldSentence({ ...t, heldPlaces: 0 }, "2027-01-05")).toBeNull();
    expect(pitchEmail("Primo", null, t, "https://x", "2027-03-01").body).not.toContain("gardées");
  });

  it("suit le message aux familles, puis la garantie de 60 jours", () => {
    expect(defaultMessageDay("2027-01-05")).toBe("2027-02-01");
    expect(defaultMessageDay("2027-02-10")).toBe("2027-02-11");
    const yes = partner({ answeredOn: "2027-01-10", messageOn: "2027-02-01" });
    expect(messageLate(yes, "2027-01-31")).toBe(false);
    expect(messageLate(yes, "2027-02-01")).toBe(true);
    expect(messageLate(partner({ answeredOn: "2027-01-10" }), "2027-01-13")).toBe(true);
    const sent = { ...yes, messageSentOn: "2027-02-01" };
    expect(messageLate(sent, "2027-03-01")).toBe(false);
    expect(guaranteeDue(sent, 0, "2027-04-01")).toBe(false);
    expect(guaranteeDue(sent, 0, "2027-04-02")).toBe(true);
    expect(guaranteeDue(sent, 1, "2027-04-02")).toBe(false);
  });

  it("ne propose pas de relancer pour un match une académie ajoutée seulement pour le partenariat", () => {
    const base = { org_name: "Primo", contact_name: null, contact_email: null, contact_phone: null, website: null, status: null, notes: [], created_at: "2027-01-01" };
    const clubs = mergeClubBook([], [{ ...base, org_key: "a", partner: { partnerOnly: true }, logo_url: "https://x/l.png" }, { ...base, org_key: "b" }]);
    expect(clubsToFollowUp(clubs, "2027-02-01").map((f) => f.club.key)).toEqual(["b"]);
    expect(clubs.find((c) => c.key === "a")?.logo).toBe("https://x/l.png");
    // Un club de la fédération noté pour la carte n'est pas en discussion non plus ; dès qu'on lui parle, oui.
    const fed = (status: "discussion" | null) => mergeClubBook([], [{ ...base, status, org_key: "f", kind: "federation" }]);
    expect([fed(null)[0].federationOnly, clubsToFollowUp(fed(null), "2027-02-01").length]).toEqual([true, 0]);
    expect([fed("discussion")[0].federationOnly, clubsToFollowUp(fed("discussion"), "2027-02-01").length]).toEqual([false, 1]);
  });

  it("noter ses catégories à la main n'en fait pas un adversaire, remplir la fiche de match oui ; sa place connue suit", () => {
    const base = { org_name: "Studio Soccer", contact_name: null, contact_email: null, contact_phone: null, website: null, status: null, notes: [], created_at: "2027-01-01", org_key: "studio", partner: { status: "propose", partnerOnly: true } };
    const opp = (source: string) => ({ key: "studio", name: "Studio Soccer", logo: null, archived: false, teams: [{ source, team_gender: "filles", team_birth_year: 2015, team_level: "AA" } as any], teamTotal: 1, contacts: [], matchesPaid: 0, paidCents: 0, lastMatch: null, nextMatch: null });
    const manual = mergeClubBook([opp("manuel")], [base])[0];
    expect(manual).toMatchObject({ partnerOnly: true, partnerStatus: "propose", city: "Pierrefonds" });
    expect(toMapInput(manual)).toMatchObject({ chips: ["Filles · 2015 AV"], teams: [{ gender: "filles", from: 2015, tier: "AV" }] });
    expect(mergeClubBook([opp("formulaire")], [base])[0].partnerOnly).toBe(false);
  });
  it("suit l'académie aux 2 semaines, et demande pourquoi une fille n'est pas venue", () => {
    const p = normalizePartner({ status: "accepte", answeredOn: "2026-12-24" })!;
    expect([nextAskOn(p), nextAskOn({ ...p, askedOn: "2027-01-07" }), nextAskOn({ ...p, status: "termine" })]).toEqual(["2027-01-07", "2027-01-21", null]);
    expect(askText("Alex Roy", "u", 4, 1)).toContain("ce qui retient les 3 autres");
    expect(askText(null, "u", 2, 2)).toContain("de nouvelles filles");
  });
  it("une fille recommandée avant l'entente ne compte pas ; la suivante donne une part", () => {
    const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
    const p = normalizePartner({ status: "accepte", before: [id(1), "pirate"] })!;
    const r = (n: number, girl: string): PartnerRow => ({ id: id(n), girl, firstName: girl, lastName: "X", dob: null, partnerCode: "VOISIN1", createdAt: "2026-10-01", isTrial: false, status: "paid", program: "TV", excluded: false, receipts: [{ cents: 80000, on: "2026-10-02" }] });
    const x = partnerResults("VOISIN1", p, [r(1, "a"), r(2, "b")], "2026-12-24");
    expect([p.before.length, x.sent, x.registered, x.receivedCents, x.shareCents]).toEqual([1, 1, 1, 80000, 40000]);
    expect(pitchEmail("Voisine", "Sam", p.terms, "u", "2027-03-01", 2).body).toContain("déjà envoyé 2 filles");
    expect(pitchEmail("Voisine", "Sam", p.terms, "u", "2027-03-01").body).not.toContain("déjà envoyé");
  });
  it("quand la fille quitte l'académie, aucun texte ne promet qu'elle reste", () => {
    const t = normalizeTerms({});
    expect(pitchEmail("Voisine", "Sam", t, "u", "2027-03-01", 0, true).body).not.toMatch(/restent vos|votre programme/);
    expect(pitchEmail("Voisine", "Sam", t, "u", "2027-03-01").body).toContain("restent vos joueuses");
  });
});
