import { describe, expect, it } from "vitest";

import { ageOn, birthdayEmail, buildBirthdayMessage, isBirthday, nextBirthday, plausibleDob } from "@/lib/birthday-messages";

describe("anniversaires", () => {
  it("reconnaît le jour de la fête, 29 février compris", () => {
    expect(isBirthday("2016-12-17", "2026-12-17")).toBe(true);
    expect(isBirthday("2016-12-17", "2026-12-18")).toBe(false);
    expect(isBirthday("2016-02-29", "2027-02-28")).toBe(true);
    expect(isBirthday("2016-02-29", "2028-02-28")).toBe(false);
    expect(isBirthday("2016-02-29", "2028-02-29")).toBe(true);
  });

  it("calcule l'âge et la prochaine fête", () => {
    expect(ageOn("2016-12-17", "2026-12-17")).toBe(10);
    expect(ageOn("2016-12-18", "2026-12-17")).toBe(9);
    expect(nextBirthday("2016-12-17", "2026-12-17")).toBe("2026-12-17");
    expect(nextBirthday("2016-01-05", "2026-12-17")).toBe("2027-01-05");
    expect(plausibleDob("2026-08-26", "2026-12-17")).toBe(false);
    expect(plausibleDob("2015-03-02", "2026-12-17")).toBe(true);
  });

  it("personnalise le message d'une inscrite avec ce qu'on sait d'elle", () => {
    const m = buildBirthdayMessage("lea|tremblay", { firstName: "Léa", age: 10, relation: "membre", group: "Team Valkyria", practices: 14, championTitles: 2, seasons: 1 });
    expect(m.personalized).toBe(true);
    expect(m.subject).toBe("Joyeux anniversaire, Léa !");
    expect(m.body).toContain("championne du jour 2 fois");
    expect(m.body).toContain("14 séances");
    expect(m.body).toMatch(/meilleures|vraie Valkyrie|une Valkyrie/);
  });

  it("à une fille venue à l'essai : un mot chaleureux, jamais d'offre ni de prix", () => {
    const m = buildBirthdayMessage("jana|x", { firstName: "Jana", age: 11, relation: "essai", trialMonth: "en décembre" });
    expect(m.body).toContain("en décembre");
    expect(m.body).not.toMatch(/\$|prix|inscri|rabais|offre/i);
  });

  it("deux filles n'ont pas forcément le même texte, et le courriel n'a ni lien ni signature", () => {
    const texts = new Set(["a|b", "c|d", "e|f", "g|h", "i|j"].map((k) => buildBirthdayMessage(k, { firstName: "X", age: 9, relation: "membre" }).body));
    expect(texts.size).toBeGreaterThan(1);
    const mail = birthdayEmail({ parentName: "Marie Tremblay", firstName: "Léa", age: 10, body: "Joyeux anniversaire, Léa !\n\nPasse une belle journée !" });
    expect(mail.text).toContain("Bonjour Marie,");
    expect(mail.text).toContain("Léa fête ses 10 ans");
    expect(mail.html).not.toContain("href=");
  });
});
