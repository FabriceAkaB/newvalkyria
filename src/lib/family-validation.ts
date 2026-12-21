/** Validation de l'espace client page par page (JP, 1er déc. 2026), avant d'inviter les familles. Pur. */
export const FAMILY_PAGES = [
  { key: "connexion", label: "Connexion et création du compte", path: "/compte", what: "Se connecter, créer un compte, mot de passe oublié (à ouvrir en navigation privée)", own: true },
  { key: "espace", label: "Accueil", path: "/compte/espace", what: "À faire, points de chaque fille, prochaine pratique, championnes du jour" },
  { key: "horaire", label: "Horaire", path: "/compte/horaire", what: "Les pratiques des 14 prochains jours, avec l'adresse" },
  { key: "points", label: "Points", path: "/compte/points", what: "Son solde, les récompenses, comment en gagner" },
  { key: "championne", label: "Titres de championne", path: "/compte/championne", what: "Chaque fois qu'elle a gagné" },
  { key: "progression", label: "Progression", path: "/compte/progression", what: "Vidéos, passeport, parcours, bulletin" },
  { key: "matchs", label: "Matchs", path: "/compte/matchs", what: "Matchs joués et vidéos, à venir avec adversaire confirmé, jamais le score" },
  { key: "tournois", label: "Tournois", path: "/compte/tournois", what: "Intéressée ou disponible, puis payer la place" },
  { key: "galerie", label: "Galerie photo", path: "/compte/galerie", what: "Ses photos et ses affiches, verrouillées tant que JP ne les ouvre pas" },
  { key: "fiche", label: "Fiche joueuse", path: "/compte/fiche", what: "Ce que les éducatrices lisent avant la pratique" },
  { key: "lab", label: "Valkyria Lab", path: "/compte/lab", what: "La routine à la maison" },
  { key: "factures", label: "Programmes et factures", path: "/compte/factures", what: "Programmes, commandes, paiements, reçus, versements" },
  { key: "enfants", label: "Mes enfants", path: "/compte/enfants", what: "Les profils, relier une joueuse, réserver une séance privée" },
  { key: "reglages", label: "Mon compte", path: "/compte/reglages", what: "Nom, courriel, mot de passe, autorisation photo et vidéo" },
  { key: "recommandations", label: "Recommandations", path: "/compte/recommandations", what: "Son code et ses récompenses" },
  { key: "avis", label: "Votre avis", path: "/compte/avis", what: "Avis Google et Facebook, témoignage vidéo" },
  { key: "idees", label: "Boîte à suggestions", path: "/compte/idees", what: "Écrire une idée et lire la réponse" },
  { key: "aide", label: "Nous joindre", path: "/compte/aide", what: "Courriel, liens utiles, questions fréquentes" }
] as const;

export type ValidationState = "a-voir" | "valide" | "corriger";
export interface PageCheck {
  state: ValidationState;
  note: string;
  at: string | null;
}

export function readChecks(raw: unknown): Record<string, PageCheck> {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  return Object.fromEntries(
    FAMILY_PAGES.map((p) => {
      const v = o[p.key];
      const state: ValidationState = v?.state === "valide" || v?.state === "corriger" ? v.state : "a-voir";
      return [p.key, { state, note: typeof v?.note === "string" ? v.note.slice(0, 1000) : "", at: typeof v?.at === "string" ? v.at : null }];
    })
  );
}

/** Une page de l'espace famille, et rien d'autre (jamais une adresse extérieure). */
export const safeFamilyPath = (path: string | null | undefined): string => (path && FAMILY_PAGES.some((p) => p.path === path) ? path : "/compte");
