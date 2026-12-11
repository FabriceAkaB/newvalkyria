import { describe, expect, it } from "vitest";

import { activeEarlyPrice, currentProgramPriceCents, datesFromOf, formatDeadline } from "@/lib/private-program-pricing";

const program = { price_cents: 34900, presentation: { earlyPrice: { cents: 29900, until: "2026-12-12T12:00:00-05:00" } } };

describe("prix de lancement d'un programme privé", () => {
  it("299 $ jusqu'au samedi midi, puis 349 $", () => {
    expect(currentProgramPriceCents(program, new Date("2026-12-12T11:59:00-05:00").getTime())).toBe(29900);
    expect(currentProgramPriceCents(program, new Date("2026-12-12T12:00:00-05:00").getTime())).toBe(34900);
  });

  it("ignore un prix de lancement absent, invalide ou plus cher", () => {
    expect(currentProgramPriceCents({ price_cents: 37500, presentation: {} })).toBe(37500);
    expect(currentProgramPriceCents({ price_cents: 37500, presentation: { earlyPrice: { cents: "x", until: "2099-01-01" } } })).toBe(37500);
    expect(activeEarlyPrice({ price_cents: 20000, presentation: { earlyPrice: { cents: 29900, until: "2099-01-01T00:00:00Z" } } })).toBeNull();
  });

  it("écrit la date limite en français", () => {
    expect(formatDeadline("2026-12-12T12:00:00-05:00")).toBe("samedi 12 décembre à midi");
  });

  it("lit la première date du calendrier", () => {
    expect(datesFromOf({ datesFrom: "2027-01-12" })).toBe("2027-01-12");
    expect(datesFromOf({})).toBeNull();
  });
});
