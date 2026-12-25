import { describe, expect, it } from "vitest";

import { faqJsonLd } from "@/lib/organization-jsonld";
import { SEO_CITIES, cityBySlug, cityFaq } from "@/lib/seo-cities";
import { nearTownBySlug } from "@/lib/seo-regions";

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

  it("les titres et descriptions visés tiennent dans un résultat Google", () => {
    for (const c of SEO_CITIES) {
      if (c.seoTitle) expect(c.seoTitle.length, c.slug).toBeLessThanOrEqual(65);
      if (c.seoDescription) expect(c.seoDescription.length, c.slug).toBeLessThanOrEqual(170);
    }
    expect(cityBySlug("terrebonne")!.seoTitle).toMatch(/inscription/);
    expect(cityBySlug("blainville")!.seoTitle).toMatch(/hiver/);
    expect(nearTownBySlug("saint-jerome")!.title).toContain("Saint-Jérôme");
  });
});

import { BLOG_POSTS, postBySlug } from "@/lib/blog-posts";

describe("blogue", () => {
  it("chaque article a un slug unique, une description assez courte pour Google et du contenu", () => {
    expect(new Set(BLOG_POSTS.map((p) => p.slug)).size).toBe(BLOG_POSTS.length);
    for (const p of BLOG_POSTS) {
      expect(p.description.length).toBeLessThanOrEqual(170);
      expect(p.sections.length).toBeGreaterThanOrEqual(3);
      expect(postBySlug(p.slug)).toBe(p);
    }
  });
});
