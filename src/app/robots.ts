import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/admin/", "/api/", "/prive/", "/compte/", "/entraineur", "/borne/", "/contrat/", "/offre/", "/partenariat/", "/partenaire-club/", "/avec/", "/essai/", "/invitation/", "/entrevue/", "/tache/", "/lab/", "/sondage/", "/paiement/", "/remise/", "/arbitres/", "/confirmation"]
      }
    ],
    sitemap: "https://www.newvalkyria.com/sitemap.xml"
  };
}
