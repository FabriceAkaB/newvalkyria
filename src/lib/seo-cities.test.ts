import { describe, expect, it } from "vitest";

import { faqJsonLd } from "@/lib/organization-jsonld";
import { SEO_CITIES, cityBySlug, cityFaq } from "@/lib/seo-cities";

describe("pages soccer pour filles par ville", () => {
  it("chaque ville a un slug unique, un lieu réel et des villes voisines", () => {
    expect(new Set(SEO_CITIES.map((c) => c.slug)).size).toBe(SEO_CITIES.length);
    for (const c of SEO_CITIES) {
      expect(c.slug).toMatch(/^[a-z-]+$/);
      expect(c.address).toContain(c.name);
      expect(c.nearby.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("la foire aux questions de la ville nomme la ville et devient un FAQPage", () => {
    const city = cityBySlug("prevost")!;
    const faq = cityFaq(city);
    expect(faq.every((q) => q.question.includes("Prévost"))).toBe(true);
    const ld = faqJsonLd(faq);
    expect(ld["@type"]).toBe("FAQPage");
    expect(ld.mainEntity[0].acceptedAnswer.text).toContain("977, rue Marchand");
    expect(cityBySlug("montreal")).toBeNull();
  });
});
