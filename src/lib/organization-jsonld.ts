/** Les heures affichées partout : site, fiche Google, agent des courriels (JP, 21 déc. 2026 : 5 h à minuit). */
export const OPENING_LABEL = "tous les jours de 5 h à minuit";

/** Données structurées de l'académie (SEO) — injectées seulement sur les pages publiques du site principal. */
export const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "SportsOrganization",
  sport: "Soccer",
  name: "New Valkyria",
  alternateName: "École de soccer New Valkyria",
  description:
    "École de soccer 100 % filles pour joueuses de 8 à 14 ans dans les Laurentides et Lanaudière. Groupes semi-privés, suivi individuel, progression documentée.",
  url: "https://www.newvalkyria.com",
  logo: "https://www.newvalkyria.com/logo-carre.png",
  // 1re photo après le logo : toutes les filles de l'académie (JP, 9 déc. 2026).
  image: ["https://www.newvalkyria.com/equipe-new-valkyria.jpg", "https://www.newvalkyria.com/og-image.jpg"],
  email: "info@newvalkyria.com",
  // Même horaire et même date d'ouverture que la fiche Google (JP, 9 déc. 2026).
  foundingDate: "2026-04",
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
      opens: "05:00",
      closes: "23:59"
    }
  ],
  address: {
    "@type": "PostalAddress",
    addressRegion: "QC",
    addressCountry: "CA"
  },
  // Toutes les Laurentides et Lanaudière (JP, 9 déc. 2026), avec les villes où l'on joue.
  areaServed: [
    { "@type": "AdministrativeArea", name: "Laurentides, Québec" },
    { "@type": "AdministrativeArea", name: "Lanaudière, Québec" },
    ...["Terrebonne", "Mascouche", "Repentigny", "Saint-Jérôme", "Mirabel", "Blainville", "Boisbriand", "Sainte-Thérèse", "Rosemère", "Lorraine", "Bois-des-Filion", "Sainte-Anne-des-Plaines", "Saint-Eustache", "Deux-Montagnes", "Prévost", "Saint-Colomban", "Joliette", "L'Assomption", "Rawdon", "Saint-Lin-Laurentides", "Saint-Sauveur", "Sainte-Adèle", "Lachute"].map((name) => ({ "@type": "City", name }))
  ],
  founder: {
    "@type": "Person",
    name: "Jean-Paul Aka Boidi"
  },
  sameAs: [
    "https://www.instagram.com/new_valkyria",
    "https://www.facebook.com/profile.php?id=61578578825876",
    "https://www.tiktok.com/@newvalkyria",
    "https://www.youtube.com/@academie_newvalkyria"
  ]
};


/** Nom du site montré par Google au-dessus du résultat (« New Valkyria » plutôt que l'adresse). */
export const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "New Valkyria",
  alternateName: ["Académie New Valkyria", "newvalkyria.com"],
  url: "https://www.newvalkyria.com/"
};

/** Questions fréquentes lues par Google et par les IA (FAQPage) : toujours les mêmes textes que ceux affichés. */
export function faqJsonLd(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((q) => ({ "@type": "Question", name: q.question, acceptedAnswer: { "@type": "Answer", text: q.answer } }))
  };
}

/** Fil d'Ariane lu par Google (Accueil > Soccer pour filles > Ville). */
export function breadcrumbJsonLd(trail: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: `https://www.newvalkyria.com${t.path}` }))
  };
}
