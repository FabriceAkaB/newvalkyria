import { describe, expect, it } from "vitest";

import { clientValue, compare, type Paid } from "@/lib/client-value";

const p = (over: Partial<Paid>): Paid => ({ date: "2026-05-01", cents: 55000, what: "ete-2026", email: "a@a.ca", parent: "Marie Roy", child: "Léa Roy", birthYear: 2016, ...over });

describe("la valeur à vie", () => {
  it("additionne tout ce qu'une famille a payé, et reconnaît l'enfant sous deux courriels", () => {
    const v = clientValue([p({}), p({ date: "2026-09-01", cents: 90000, what: "ah-2026", email: "papa@a.ca", parent: "Paul Roy", child: "LEA ROY" }), p({ date: "2026-10-01", cents: 5000, what: "boutique", child: "" })]);
    expect(v.families.map((f) => [f.email, f.cents, f.buys])).toEqual([["papa@a.ca", 90000, 1], ["a@a.ca", 60000, 2]]);
    expect(v.ages).toEqual([{ age: 10, girls: 1, avgCents: 145000, againPct: 100 }]);
    expect([v.avgCents, v.againPct, v.since]).toEqual([75000, 100, "2026-05-01"]);
  });
  it("plusieurs versements d'un même programme ne font pas une cliente qui revient", () => {
    const v = clientValue([p({}), p({ date: "2026-06-01" }), p({ child: "Zoé Côté", email: "z@z.ca", birthYear: null })]);
    expect([v.againPct, v.unknownAge, v.medianCents]).toEqual([0, 1, 82500]);
  });
  it("vide = rien, jamais zéro", () => {
    expect(clientValue([])).toMatchObject({ avgCents: null, againPct: null, ages: [], since: null });
  });
});
describe("comparer deux périodes", () => {
  it("dit l'écart, et ne compare pas quand on ne sait pas", () => {
    expect(compare([1, 1, 2, 2], 2)).toEqual({ now: [2, 2], before: [1, 1], total: 4, previous: 2, pct: 100 });
    expect(compare([null, 1, 2, 2], 2)).toMatchObject({ before: null, previous: null, pct: null, total: 4 });
    expect(compare([0, 0, 3, 0], 2)).toMatchObject({ previous: 0, pct: null });
  });
});
