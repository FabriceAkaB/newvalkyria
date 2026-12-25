import type { MetadataRoute } from "next";

import { BLOG_POSTS } from "@/lib/blog-posts";
import { SEO_CITIES } from "@/lib/seo-cities";
import { REGION_SLUGS } from "@/lib/seo-regions";

// Pages publiques que Google doit trouver (pas /confirmation : page de fin de paiement, sans intérêt pour la recherche).
const pages = [
  "",
  "/inscription/essai",
  "/trouver-son-groupe",
  "/soccer-filles",
  "/academie-soccer-rive-nord",
  "/camp-soccer-filles",
  "/avis-des-parents",
  ...SEO_CITIES.map((c) => `/soccer-filles/${c.slug}`),
  ...REGION_SLUGS.map((s) => `/soccer-filles/${s}`),
  "/blogue",
  ...BLOG_POSTS.map((p) => `/blogue/${p.slug}`),
  "/inscription",
  "/sport-etudes",
  "/programmes/intensif-garcons",
  "/programmes/privilege-valkyria",
  "/location-terrains",
  "/boutique",
  "/methode",
  "/equipe",
  "/contact",
  "/politique-confidentialite",
  "/mentions-legales"
];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://www.newvalkyria.com";

  return pages.map((path) => ({
    url: `${base}${path}`,
    lastModified: new Date(),
    changeFrequency: path === "" ? "weekly" : "monthly",
    priority: path === "" ? 1 : path === "/inscription/essai" || path.startsWith("/soccer-filles") ? 0.9 : 0.7
  }));
}
