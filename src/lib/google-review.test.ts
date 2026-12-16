import { describe, expect, it } from "vitest";
import { reviewEmail, shouldAskReview } from "@/lib/google-review";

describe("avis Google", () => {
  const url = "https://g.page/r/abc/review";
  it("à chaque famille, quelle que soit sa note, avec un lien, une seule fois", () => {
    expect(shouldAskReview(10, url, false)).toBe(true);
    expect(shouldAskReview(9, url, false)).toBe(true);
    expect(shouldAskReview(4, url, false)).toBe(true);
    expect(shouldAskReview(10, null, false)).toBe(false);
    expect(shouldAskReview(10, url, true)).toBe(false);
    expect(shouldAskReview(null, url, false)).toBe(true);
  });
  it("le courriel salue le parent et contient le lien", () => {
    const m = reviewEmail("Julie Thibeault", "Aliss Bouchard", url);
    expect(m.text).toContain("Bonjour Julie");
    expect(m.html).toContain(url);
    expect(m.text).toContain("avec Aliss");
  });
});

describe("avis Google et Facebook dans le même courriel", () => {
  it("les deux liens quand les deux sont enregistrés", () => {
    const m = reviewEmail("Julie", null, "https://g.page/r/abc/review", "https://www.facebook.com/profile.php?id=1&sk=reviews");
    expect(m.text).toContain("sur Google et sur Facebook");
    expect(m.html).toContain("Laisser un avis Facebook");
    expect(reviewEmail("Julie", null, null, "https://www.facebook.com/x").text).toContain("sur Facebook");
  });
});
