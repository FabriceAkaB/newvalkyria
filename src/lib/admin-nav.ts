/** Organisation de l'espace admin : des sections (menu de gauche) qui
 *  regroupent des « hubs », chacun avec ses onglets. Le menu montre un lien
 *  par hub ; l'en-tête de page affiche le titre du hub et ses onglets. Une
 *  seule source pour les deux, pour qu'ils ne divergent jamais.
 *
 *  `{saison}` dans un lien = la saison de la page affichée, sinon la saison
 *  active (via la redirection /admin/saison?vue=…). */

export type AdminNavIcon =
  | "home" | "list" | "users" | "gauge" | "grid" | "flask" | "shield" | "tag" | "bag" | "calendar" | "chart" | "user" | "sun" | "chevron" | "mail" | "archive";

export interface AdminTab {
  href: string;
  label: string;
  /** Réservé au rôle "admin" (finances, RH) — la page le vérifie aussi côté serveur. */
  adminOnly?: boolean;
  /** Vues d'un même sujet (JP, 22 déc. 2026 : regrouper et simplifier) : un seul onglet, un petit sélecteur en dessous.
   *  La première est celle qui s'ouvre ; chaque page garde son adresse. Pas plus de 6 onglets par rubrique (testé). */
  views?: Omit<AdminTab, "views">[];
}

export interface AdminHub {
  key: string;
  label: string;
  icon: AdminNavIcon;
  /** Une phrase affichée sous le titre, quand le hub a plusieurs onglets. */
  description: string;
  tabs: AdminTab[];
}

export interface AdminNavSection {
  key: string;
  label: string;
  dotColor: string;
  hubs: AdminHub[];
  /** Section repliée par défaut (dépliée d'office quand on y est). */
  collapsible?: boolean;
  /** Espace de l'admin : « academie » (le business, par défaut), « coaching » (seulement le foot), « contenu » (marketing et création de contenu) ou « jp » (JP comme ressource). */
  space?: AdminSpace;
}

export type AdminSpace = "academie" | "coaching" | "contenu" | "jp";

/** Page d'entrée de chaque espace (le sélecteur en haut du menu y mène). */
/** Nom de chaque espace (sélecteur en haut du menu). */
export const SPACE_LABEL: Record<AdminSpace, string> = { academie: "Académie", coaching: "Coaching", contenu: "Marketing et création de contenu", jp: "Espace JP" };
export const SPACE_HINT: Record<AdminSpace, string> = {
  academie: "Familles, programmes, finances, équipe",
  coaching: "Le terrain : pratiques, exercices, joueuses",
  contenu: "Réseaux, tournages, entrevues, acquisition",
  jp: "Ma journée, ma marque, ma gym, mon calendrier"
};

export const SPACE_HOME: Record<AdminSpace, string> = { academie: "/admin/aujourdhui", coaching: "/admin/coaching", contenu: "/admin/contenu/machine", jp: "/admin/moi" };

export const TODAY_HUB: AdminHub = {
  key: "aujourdhui",
  label: "Aujourd'hui",
  icon: "sun",
  description: "Ce qui demande une action aujourd'hui.",
  tabs: [
    { href: "/admin/aujourdhui", label: "Aujourd'hui" },
    { href: "/admin/suivis", label: "Suivis de Christine" }
  ]
};

export const ADMIN_NAV: AdminNavSection[] = [
  {
    // Le plan 300K de JP dans l'espace Académie (JP, 1er janv. 2027 : « tout doit être dans l'espace de l'académie, même les habitudes
    // et les plans »). JP seulement. Les montants sont dans Lancement de saison ; les adresses n'ont pas changé.
    key: "plan-300k",
    label: "Plan 300K",
    dotColor: "#ff9f6e",
    hubs: [
      {
        // Son plan d’année, jour par jour (JP, 1er janv. 2027 : « je ne dois pas trop réfléchir »).
        key: "suivi-300k",
        label: "Suivi et défis",
        icon: "list",
        description: "Tes 3 priorités du jour, le défi de la semaine, les 3 choses du mois, ton bloc coaching du vendredi et tes chiffres.",
        tabs: [
          { href: "/admin/moi/suivi", label: "Aujourd'hui", adminOnly: true },
          { href: "/admin/moi/suivi/semaine", label: "Défi de la semaine", adminOnly: true },
          { href: "/admin/moi/suivi/mois", label: "Les 3 du mois", adminOnly: true },
          { href: "/admin/moi/suivi/coaching", label: "Bloc coaching", adminOnly: true },
          { href: "/admin/moi/suivi/chiffres", label: "Mes chiffres", adminOnly: true }
        ]
      },
      {
        key: "feu-vert-2027",
        label: "Feu vert été 2027",
        icon: "gauge",
        description: "Ce qui doit être prêt avant d'ouvrir les ventes le 1er février, puis les portes d'avril.",
        tabs: [
          { href: "/admin/moi/lancement", label: "Feu vert", adminOnly: true },
          { href: "/admin/moi/lancement/terrains", label: "Terrains d'été", adminOnly: true },
          { href: "/admin/moi/lancement/portes", label: "Portes et cibles", adminOnly: true }
        ]
      },
      {
        key: "mes-habitudes",
        label: "Mes habitudes et mon plan",
        icon: "chart",
        description: "Ce que tu tiens chaque jour pour que le plan avance, et ton plan vers 2028 en mots simples.",
        tabs: [
          { href: "/admin/moi/habitudes", label: "Mes habitudes", adminOnly: true },
          { href: "/admin/moi/plan", label: "Mon plan 2028", adminOnly: true }
        ]
      }
    ]
  },
  {
    key: "plan",
    label: "Plan 1,5 M$",
    dotColor: "#b49bf2",
    hubs: [
      {
        key: "mandalart",
        label: "Mandalart 2028",
        icon: "gauge",
        description: "1 500 000 $ encaissés en 2028 : ce qu'il faut faire ce mois-ci, les 8 piliers, les niveaux, les chiffres et les agents.",
        tabs: [
          {
            href: "/admin/mandalart",
            label: "Ce mois-ci",
            views: [
              { href: "/admin/mandalart", label: "Ce mois-ci" },
              { href: "/admin/mandalart/semaine", label: "Bilan de la semaine" }
            ]
          },
          {
            href: "/admin/mandalart/piliers",
            label: "Le plan",
            views: [
              { href: "/admin/mandalart/piliers", label: "Les 8 piliers" },
              { href: "/admin/mandalart/arbre", label: "L'arbre" },
              { href: "/admin/mandalart/niveaux", label: "Niveaux" }
            ]
          },
          {
            href: "/admin/mandalart/trajectoire",
            label: "Les chiffres",
            views: [
              { href: "/admin/mandalart/trajectoire", label: "Trajectoire $" },
              { href: "/admin/mandalart/indicateurs", label: "Indicateurs" }
            ]
          },
          { href: "/admin/mandalart/agents", label: "Agents IA" },
          { href: "/admin/mandalart/journal", label: "Journal" }
        ]
      }
    ]
  },
  {
    key: "familles",
    label: "Familles & inscriptions",
    dotColor: "#f0c878",
    hubs: [
      {
        key: "saison",
        label: "Saison en cours",
        icon: "home",
        description: "Inscriptions, horaire des groupes et places disponibles de la saison en cours.",
        tabs: [
          { href: "/admin/saison/{saison}", label: "Vue d'ensemble" },
          { href: "/admin/saison/{saison}/inscriptions", label: "Inscriptions" },
          {
            href: "/admin/saison/{saison}/horaire",
            label: "Horaire et places",
            views: [
              { href: "/admin/saison/{saison}/horaire", label: "Horaire" },
              { href: "/admin/saison/{saison}/capacite", label: "Places" },
              { href: "/admin/saison/{saison}/solo", label: "Groupes solo" },
              { href: "/admin/saison/{saison}/clubs", label: "Clubs des filles" }
            ]
          },
          { href: "/admin/promesses", label: "Promesses tenues" }
        ]
      },
      {
        key: "essais",
        label: "Essais",
        icon: "flask",
        description: "Toutes les filles pas encore inscrites (liste des prospects, date d'essai envoyée à la famille et confirmée), qui appeler ou relancer aujourd'hui (entonnoir des essais : contact en 24 h, offre, relances jour 3, 7, 14, et les filles à suivre hors plateforme), les joueuses inscrites à un essai, les dates offertes et le calendrier.",
        tabs: [
          {
            href: "/admin/relances/prospects",
            label: "Prospects",
            views: [
              { href: "/admin/relances/prospects", label: "Liste des prospects" },
              { href: "/admin/relances/lettres", label: "Quiz et lettres" }
            ]
          },
          { href: "/admin/relances/essais", label: "Entonnoir des essais" },
          { href: "/admin/relances/contacts", label: "Contacts du jour" },
          {
            href: "/admin/saison/{saison}/essais",
            label: "Horaire des essais",
            views: [
              { href: "/admin/saison/{saison}/essais", label: "Inscriptions aux essais" },
              { href: "/admin/essais-dates", label: "Dates d'essai" },
              { href: "/admin/essais-calendrier", label: "Calendrier des essais" }
            ]
          },
          { href: "/admin/relances/amene-ton-amie", label: "Amène ton amie" }
        ]
      },
      {
        key: "parcours-client",
        label: "Expériences client",
        icon: "list",
        description: "Ce que vit chaque personne qui touche à l'académie (parent, enfant, coach, partenaire, commanditaire, adversaire, terrain, arbitre, ancienne famille), étape par étape, et les points à améliorer chaque saison.",
        tabs: [{ href: "/admin/parcours-client", label: "Expériences client" }]
      },
      {
        key: "uniformes",
        label: "Uniformes & boutique",
        icon: "bag",
        description: "Commandes à préparer et à remettre, problèmes à régler et produits en vente.",
        tabs: [
          { href: "/admin/uniformes", label: "Tableau de bord" },
          {
            href: "/admin/uniformes/a-remettre",
            label: "Remises",
            views: [
              { href: "/admin/uniformes/a-remettre", label: "À remettre" },
              { href: "/admin/uniformes/aujourdhui", label: "Distribution du jour" },
              { href: "/admin/uniformes/problemes", label: "Problèmes" }
            ]
          },
          {
            href: "/admin/uniformes/kit-inscription",
            label: "Trousse et boîtes",
            views: [
              { href: "/admin/uniformes/kit-inscription", label: "Kit d'inscription" },
              { href: "/admin/uniformes/boites", label: "Boîtes à livrer" }
            ]
          },
          {
            href: "/admin/boutique/commandes",
            label: "Boutique",
            views: [
              { href: "/admin/boutique/commandes", label: "Commandes boutique" },
              { href: "/admin/boutique", label: "Produits" }
            ]
          }
        ]
      }
    ]
  },
  {
    key: "programmes",
    label: "Programmes & horaires",
    dotColor: "#78a8f0",
    hubs: [
      {
        key: "garcons",
        label: "Garçons & Sport-Études",
        icon: "users",
        description: "Inscriptions, places et liens d'inscription de chaque programme garçons et du Sport-Études.",
        tabs: [
          { href: "/admin/inscriptions-garcons", label: "Toutes les inscriptions" },
          {
            href: "/admin/programme/intensif-garcons",
            label: "Groupes garçons",
            views: [
              { href: "/admin/programme/intensif-garcons", label: "Intensif 2015" },
              { href: "/admin/programme/garcons-2014", label: "Intensif 2014" },
              { href: "/admin/programme/garcons-2018", label: "Garçons 2018" },
              { href: "/admin/garcons-prives", label: "Programmes privés" }
            ]
          },
          { href: "/admin/sport-etudes", label: "Sport-Études" }
        ]
      },
      {
        key: "lieux",
        label: "Calendrier & terrains",
        icon: "calendar",
        description: "Toutes les activités au calendrier, les terrains, leur location et les séances privées.",
        tabs: [
          { href: "/admin/calendrier", label: "Calendrier global" },
          { href: "/admin/terrains", label: "Terrains" },
          { href: "/admin/location-terrains", label: "Location de terrains" },
          { href: "/admin/seances-privees", label: "Séances privées" }
        ]
      },
      {
        key: "camps",
        label: "Camps de jour",
        icon: "sun",
        description: "Camps de jour de la relâche, des Fêtes et de l'été : chaque semaine de camp est un programme à dates fixes, avec ses inscriptions, ses paiements et sa satisfaction.",
        tabs: [{ href: "/admin/camps", label: "Camps de jour" }]
      },
      {
        key: "parascolaire",
        label: "Parascolaire",
        icon: "sun",
        description: "Programmes parascolaires dans les écoles : chaque école et chaque groupe est un programme à dates fixes, avec ses inscriptions et sa satisfaction.",
        tabs: [{ href: "/admin/parascolaire", label: "Parascolaire" }]
      },
      {
        key: "monclubsportif",
        label: "MonClubSportif",
        icon: "calendar",
        description: "Le robot qui tient MonClubSportif à jour tout seul : inscriptions, photos, calendrier, adversaires, présences et rappels.",
        tabs: [
          { href: "/admin/monclubsportif/robot", label: "Robot et règles" },
          { href: "/admin/monclubsportif/equipes", label: "Équipes et calendriers" },
          { href: "/admin/monclubsportif", label: "À faire dans MonClubSportif" }
        ]
      }
    ]
  },
  {
    // Annie (JP, 21 déc. 2026) : sa propre section, pour surveiller et piloter les réponses aux courriels d'info@.
    key: "annie",
    label: "Annie",
    dotColor: "#8fd6c8",
    hubs: [
      {
        key: "annie",
        label: "Annie · courriels",
        icon: "mail",
        description: "Les courriels d'info@ : les urgences à décider, les réponses à approuver, tout ce qui est parti, et la boîte de contexte qui dit ce qu'Annie sait et a le droit de dire.",
        tabs: [
          { href: "/admin/communications/courriels", label: "Pilotage" },
          { href: "/admin/communications/courriels/contexte", label: "Boîte de contexte" },
          { href: "/admin/communications/courriels/decisions", label: "Mes décisions", adminOnly: true }
        ]
      }
    ]
  },
  {
    // Investir sur moi (JP, 22 déc. 2026) : « il doit y avoir sa propre section dans l'académie ».
    key: "investissement",
    label: "Investir sur moi",
    dotColor: "#e0b45c",
    hubs: [
      {
        key: "investissement",
        label: "Investir sur moi",
        icon: "chart",
        description: "Les formations, les livres et les bons professionnels autour de toi : un budget par domaine, compté dans les dépenses de la saison.",
        tabs: [{ href: "/admin/investissement", label: "Formations et budget", adminOnly: true }]
      }
    ]
  },
  {
    key: "communications",
    label: "Communications",
    dotColor: "#c3a6ff",
    hubs: [
      {
        key: "communications",
        label: "Messages aux familles",
        icon: "mail",
        description: "Envoi de messages, suivi des relances et campagne de références.",
        tabs: [
          { href: "/admin/communications", label: "Envoyer un message" },
          { href: "/admin/relances", label: "Relances et suivi" },
          { href: "/admin/relances/carnet", label: "Carnet des familles" },
          {
            href: "/admin/communications/programmes",
            label: "Envois automatiques",
            views: [
              { href: "/admin/communications/programmes", label: "Messages et tâches programmés" },
              { href: "/admin/communications/message-hebdo", label: "Message de la semaine" },
              { href: "/admin/communications/accueil-30-jours", label: "Accueil des nouvelles familles" },
              { href: "/admin/communications/anniversaires", label: "Anniversaires" },
              { href: "/admin/communications/collaborateurs", label: "Collaborateurs et vœux" }
            ]
          },
          { href: "/admin/references", label: "Références & crédits" }
        ]
      },
      {
        key: "voix",
        label: "Voix des familles",
        icon: "chart",
        description: "Sondages avec un lien par famille (qui a répondu quoi, satisfaction, familles à rappeler) et la boîte à idées du site et des espaces parents.",
        tabs: [
          {
            href: "/admin/sondages",
            label: "Sondages",
            views: [
              { href: "/admin/sondages", label: "Sondages" },
              { href: "/admin/sondages/bulletins", label: "Avis sur les bulletins" },
              { href: "/admin/sondages/programmes", label: "Satisfaction par programme" }
            ]
          },
          { href: "/admin/sondages/intentions", label: "Qui veut quoi" },
          {
            href: "/admin/avis",
            label: "Avis des parents",
            views: [
              { href: "/admin/avis", label: "Avis des parents" },
              { href: "/admin/avis/solutions", label: "Problèmes des parents" }
            ]
          },
          { href: "/admin/idees", label: "Boîte à idées" }
        ]
      }
    ]
  },
  {
    key: "finances",
    label: "Finances",
    dotColor: "#ff9999",
    hubs: [
      {
        // La boussole (JP, 25 déc. 2026 : « je veux que ce document financier soit béton »).
        key: "dossier-financier",
        label: "Dossier financier",
        icon: "shield",
        description: "Ta boussole : ce qui est solide dans tes finances, ce qui manque, l'argent vraiment là, et ce qui arrive si ça va mal.",
        tabs: [{ href: "/admin/revenus/dossier", label: "Dossier financier", adminOnly: true }]
      },
      {
        // Sa propre entrée (JP, 25 déc. 2026 : « le dossier de ma paye est super important »).
        key: "ma-paie",
        label: "Ma paie",
        icon: "user",
        description: "Ce que tu te paies, brut et net, ce que l'académie peut payer, tes impôts et ta capacité pour une maison.",
        tabs: [{ href: "/admin/lancement/salaire", label: "Ma paie", adminOnly: true }]
      },
      {
        key: "revenus",
        label: "Revenus & paiements",
        icon: "chart",
        description: "Revenus par saison, paiements échelonnés, trésorerie et budget.",
        tabs: [
          {
            href: "/admin/revenus",
            label: "Revenus",
            views: [
              { href: "/admin/revenus", label: "Vue d'ensemble", adminOnly: true },
              { href: "/admin/revenus/annuel", label: "Vue annuelle", adminOnly: true },
              { href: "/admin/revenus/budget", label: "Budget annuel", adminOnly: true },
              { href: "/admin/revenus/valeur", label: "Valeur à vie", adminOnly: true }
            ]
          },
          { href: "/admin/revenus/responsable", label: "Responsable financier", adminOnly: true },
          {
            href: "/admin/revenus/paiements",
            label: "Paiements",
            views: [
              { href: "/admin/revenus/paiements", label: "Paiements échelonnés", adminOnly: true },
              { href: "/admin/revenus/rapprochement", label: "Rapprochement Stripe", adminOnly: true }
            ]
          },
          {
            href: "/admin/revenus/tresorerie",
            label: "Trésorerie et dettes",
            views: [
              { href: "/admin/revenus/tresorerie", label: "Trésorerie", adminOnly: true },
              { href: "/admin/revenus/dettes", label: "Dettes et charges", adminOnly: true }
            ]
          },
          {
            href: "/admin/inventaire",
            label: "Matériel et contrats",
            views: [
              { href: "/admin/inventaire", label: "Inventaire du matériel", adminOnly: true },
              { href: "/admin/registre-contrats", label: "Échéances des contrats", adminOnly: true }
            ]
          }
        ]
      }
    ]
  },
  {
    // Lancer un projet (JP, 4 déc. 2026). Refondu le 27 déc. 2026 : une seule section « Lancement de saison », puis le
    // « Calendrier préliminaire » qui en est le résultat. Les anciennes adresses restent et s'ouvrent dans ces onglets.
    key: "lancement",
    label: "Lancer un projet",
    dotColor: "#c9a7ff",
    hubs: [
      {
        key: "lancement",
        label: "Lancement de saison",
        icon: "home",
        description: "Tout pour préparer la saison : tes budgets, l'été, l'hiver, les simulations, les groupes, les terrains et le voyage.",
        tabs: [
          {
            href: "/admin/lancement/plan-maitre",
            label: "Vue d'ensemble & Budgets",
            adminOnly: true,
            views: [
              { href: "/admin/lancement/plan-maitre", label: "Budgets 2027", adminOnly: true },
              { href: "/admin/lancement/annee", label: "Année par année", adminOnly: true }
            ]
          },
          { href: "/admin/lancement/plan-maitre/ete", label: "Été 2027", adminOnly: true },
          { href: "/admin/lancement/plan-maitre/hiver", label: "Hiver 2027-2028", adminOnly: true },
          {
            href: "/admin/lancement/simulation",
            label: "Simulations",
            adminOnly: true,
            views: [
              { href: "/admin/lancement/simulation", label: "Simulateur", adminOnly: true },
              { href: "/admin/lancement", label: "Mes projets", adminOnly: true }
            ]
          },
          {
            href: "/admin/lancement/groupes-terrains",
            label: "Groupes & Terrains",
            views: [
              { href: "/admin/lancement/groupes-terrains", label: "Âges et occupation", adminOnly: true },
              { href: "/admin/lancement/saison", label: "Préparer la saison" },
              { href: "/admin/lancement/terrains", label: "Contrats de terrain", adminOnly: true },
              { href: "/admin/lancement/reservations", label: "Réservations" },
              { href: "/admin/lancement/saisons", label: "Plans de saison", adminOnly: true },
              { href: "/admin/lancement/interet", label: "Intérêt des familles" }
            ]
          },
          { href: "/admin/lancement/voyage", label: "Voyage 2028", adminOnly: true }
        ]
      },
      {
        key: "calendrier-preliminaire",
        label: "Calendrier préliminaire",
        icon: "calendar",
        description: "La semaine type qui découle du Lancement de saison : New Valkyria et tes activités perso ensemble.",
        tabs: [
          { href: "/admin/lancement/calendrier-preliminaire", label: "Semaine type 2027", adminOnly: true },
          { href: "/admin/lancement/horaire", label: "Propositions et clubs" },
          { href: "/admin/lancement/calendrier", label: "Projets sur l'année" }
        ]
      },
      {
        // Sa propre entrée (JP, 26 déc. 2026).
        key: "marche",
        label: "Marché potentiel",
        icon: "chart",
        description: "Combien de filles jouent déjà au soccer autour de nous, où elles sont mal encadrées, et où une succursale pourrait se remplir.",
        tabs: [
          { href: "/admin/lancement/marche", label: "Les joueuses" },
          { href: "/admin/lancement/marche/toutes", label: "Toutes les filles de cet âge" },
          { href: "/admin/lancement/marche/a-chercher", label: "Marchés à aller chercher" }
        ]
      },
      {
        key: "methode-lieux",
        label: "Méthode de lancement de lieu",
        icon: "list",
        description: "Un livre par lieu qu'on ouvre (étapes, familles, rapports, coûts, ce qu'on a appris), et la méthode à refaire ailleurs.",
        tabs: [
          { href: "/admin/methode-lieux", label: "Livres de lancement" },
          { href: "/admin/methode-lieux/methode", label: "La méthode" },
          { href: "/admin/lancement/guide", label: "Notre façon de faire" }
        ]
      }
    ]
  },
  {
    key: "equipe",
    label: "Équipe & partenaires",
    dotColor: "#a0c8ff",
    hubs: [
      {
        // Sa propre entrée dans l'Académie (JP, 24 déc. 2026 : il ne la trouvait pas dans les onglets d'Équipe).
        key: "staff",
        label: "Staff et recrutement",
        icon: "users",
        description: "Les personnes de l'académie, celles à recruter et où on en est avec chacune.",
        tabs: [
          { href: "/admin/structure/talents", label: "Mon équipe et à recruter" },
          { href: "/admin/structure", label: "Structure et besoins" }
        ]
      },
      {
        key: "equipe",
        label: "Fiches, paie et contrats",
        icon: "users",
        description: "Les éducateurs côté employeur : fiches, tout leur argent (paie et bonus), contrats d'embauche et statistiques. Le terrain est dans l'espace Coaching.",
        tabs: [
          {
            href: "/admin/entraineurs",
            label: "Entraîneurs",
            views: [
              { href: "/admin/entraineurs", label: "Fiches", adminOnly: true },
              { href: "/admin/entraineurs/statistiques", label: "Statistiques", adminOnly: true }
            ]
          },
          {
            href: "/admin/entraineurs/argent",
            label: "Argent et paie",
            views: [
              { href: "/admin/entraineurs/argent", label: "Argent des employés", adminOnly: true },
              { href: "/admin/entraineurs/paie", label: "Paie", adminOnly: true }
            ]
          },
          { href: "/admin/contrats", label: "Contrats", adminOnly: true }
        ]
      },
      {
        key: "partenaires",
        label: "Commandites & partenaires",
        icon: "tag",
        description: "Emplacements de commandite 2027, suivi des commanditaires et offres de partenariat.",
        tabs: [
          { href: "/admin/sponsors-2027", label: "Commandites 2027" },
          { href: "/admin/commandites", label: "Suivi des commanditaires" },
          { href: "/admin/financement", label: "Campagne de financement" }
        ]
      },
      {
        key: "tournois",
        label: "Tournois",
        icon: "calendar",
        description: "Les tournois qu'on organise (équipes, horaire, scores, classements, bénévoles, argent) et ceux où nos filles participent.",
        tabs: [
          { href: "/admin/nos-tournois", label: "On l'organise" },
          { href: "/admin/tournois", label: "On y participe" }
        ]
      },
      {
        key: "matchs",
        label: "Vente de matchs",
        icon: "calendar",
        // Simplifié pour Christine (JP, 16 déc. 2026) : on entre par « À faire aujourd'hui », le reste suit.
        description: "Vendre nos plages de match aux autres clubs : ce qu'il faut faire aujourd'hui, les plages et les paiements, le carnet des clubs adversaires (contacts et notes des échanges), la carte de qui est où, les académies qui nous réfèrent des filles, les arbitres, les tournois et les vidéos des matchs.",
        tabs: [
          { href: "/admin/matchs", label: "À faire aujourd'hui" },
          { href: "/admin/matchs/plages", label: "Plages et réservations" },
          {
            href: "/admin/matchs/adversaires",
            label: "Clubs",
            views: [
              { href: "/admin/matchs/adversaires", label: "Carnet" },
              { href: "/admin/matchs/carte", label: "Carte" },
              { href: "/admin/matchs/partenaires", label: "Académies partenaires" }
            ]
          },
          { href: "/admin/arbitres", label: "Arbitres" },
          { href: "/admin/matchs/videos", label: "Vidéos des matchs" }
        ]
      }
    ]
  },
  {
    key: "terrain",
    label: "Sur le terrain",
    dotColor: "#5fd38a",
    space: "coaching",
    hubs: [
      {
        key: "coaching",
        label: "Cette semaine",
        icon: "sun",
        description: "Les pratiques de la semaine, le sondage de fin (présence, plaisir, fatigue, ce qu'elles veulent plus), les rapports des éducateurs et les joueuses à suivre.",
        tabs: [
          { href: "/admin/coaching", label: "Cette semaine" },
          { href: "/admin/coaching/sondage", label: "Sondage de fin" },
          { href: "/admin/coaching/causeries", label: "Causeries" }
        ]
      },
      {
        key: "pratiques",
        label: "Pratiques",
        icon: "calendar",
        description: "Chaque pratique préparée 2 semaines d'avance (pratique du jour bloc par bloc), le calendrier des entraînements et le thème de chaque semaine.",
        tabs: [
          {
            href: "/admin/coaching/calendrier",
            label: "Calendrier",
            views: [
              { href: "/admin/coaching/calendrier", label: "Calendrier" },
              { href: "/admin/entraineurs/activites", label: "Liste des entraînements" }
            ]
          },
          {
            href: "/admin/pratiques",
            label: "Préparer",
            views: [
              { href: "/admin/pratiques", label: "À préparer" },
              { href: "/admin/pratiques/saison", label: "Toute la saison" }
            ]
          },
          {
            href: "/admin/coaching/journaux",
            label: "Rapports",
            views: [
              { href: "/admin/coaching/journaux", label: "Rapports journaliers" },
              { href: "/admin/coaching/rapports-joueuses", label: "Rapports des joueuses" },
              { href: "/admin/coaching/historique", label: "Historique" }
            ]
          },
          {
            href: "/admin/coaching/plan",
            label: "Plan de l'année",
            views: [
              { href: "/admin/coaching/plan", label: "Plan de l'année" },
              { href: "/admin/themes", label: "Thèmes" }
            ]
          }
        ]
      },
      {
        key: "nos-matchs",
        label: "Matchs",
        icon: "shield",
        description: "Chaque match : score, résumé, vidéo, analyse, joueuses et temps de jeu ; les leçons à ramener en pratique et les statistiques de chaque joueuse.",
        tabs: [
          { href: "/admin/matchs/resultats", label: "Nos matchs" },
          { href: "/admin/matchs/resultats/joueuses", label: "Joueuses en match" },
          { href: "/admin/coaching/consultant", label: "Analyses du consultant" }
        ]
      },
      {
        key: "methode",
        label: "Méthode Valkyria",
        icon: "list",
        description: "La méthode écrite : structure de séance, principes de la pédagogie Valkyria et bibliothèque des gestes par niveau du passeport.",
        tabs: [
          { href: "/admin/coaching/parcours", label: "Parcours Valkyria" },
          { href: "/admin/coaching/methode", label: "Séance et principes" },
          { href: "/admin/coaching/gestes", label: "Gestes" },
          { href: "/admin/coaching/laboratoire", label: "Laboratoire" }
        ]
      },
      {
        key: "exercices",
        label: "Banque d'exercices",
        icon: "flask",
        description: "Les exercices Valkyria, leur fiche, la note des éducateurs et leur statut (à tester, approuvé, à changer).",
        tabs: [
          {
            href: "/admin/exercices",
            label: "Exercices",
            views: [
              { href: "/admin/exercices", label: "Exercices" },
              { href: "/admin/exercices/diapos", label: "Ajouter des diapos" }
            ]
          },
          { href: "/admin/exercices/bible", label: "La Bible (éducateurs)" },
          { href: "/admin/exercices/galerie", label: "Galerie en diapos" }
        ]
      }
    ]
  },
  {
    key: "joueuses",
    label: "Joueuses",
    dotColor: "#7cb8ff",
    space: "coaching",
    hubs: [
      {
        key: "progression",
        label: "Progression",
        icon: "chart",
        description: "Ce que les évaluations après chaque pratique disent de chaque fille : moyennes, évolution, note des pratiques et fatigue.",
        tabs: [
          {
            href: "/admin/coaching/joueuses",
            label: "Progression",
            views: [
              { href: "/admin/coaching/joueuses", label: "Progression" },
              { href: "/admin/coaching/prise-en-charge", label: "Prises en charge" },
              { href: "/admin/coaching/invitations", label: "Invitations à l'avancé" }
            ]
          },
          {
            href: "/admin/coaching/tests",
            label: "Tests et évaluations",
            views: [
              { href: "/admin/coaching/tests", label: "Tests et passeport" },
              { href: "/admin/evaluations", label: "Journées d'évaluation" }
            ]
          },
          {
            href: "/admin/coaching/progression-video",
            label: "Vidéos",
            views: [
              { href: "/admin/coaching/progression-video", label: "Vidéos de progression" },
              { href: "/admin/coaching/progression-video/demandes", label: "Demandes de vidéos du jour" },
              { href: "/admin/coaching/progression-video/extraits", label: "Extraits des vidéos 360" }
            ]
          },
          {
            href: "/admin/coaching/points",
            label: "Points et leadership",
            views: [
              { href: "/admin/coaching/points", label: "Points et récompenses" },
              { href: "/admin/coaching/capitaines", label: "Capitaines et leadership" }
            ]
          },
          { href: "/admin/coaching/blessures", label: "Blessures" },
          {
            href: "/admin/photos",
            label: "Photos",
            views: [
              { href: "/admin/photos", label: "Photos des joueuses" },
              { href: "/admin/photos/galerie", label: "Galerie des familles" }
            ]
          }
        ]
      },
      {
        key: "valkyria-lab",
        label: "Valkyria Lab",
        icon: "flask",
        description: "Le travail à la maison : la routine du mois, le lien personnel de chaque famille et les vidéos envoyées par les joueuses, à regarder et commenter.",
        tabs: [
          { href: "/admin/valkyria-lab", label: "Vidéos reçues" },
          { href: "/admin/valkyria-lab/routine", label: "Routine du mois" },
          { href: "/admin/valkyria-lab/familles", label: "Liens des familles" }
        ]
      }
    ]
  },
  {
    key: "educateurs",
    label: "Éducateurs",
    dotColor: "#f2c14e",
    space: "coaching",
    hubs: [
      {
        key: "suivi-educateurs",
        label: "Suivi des éducateurs",
        icon: "users",
        description: "Accès au portail, rapports de chaque pratique et observation filmée de chaque coach chaque mois, avec le retour de JP.",
        tabs: [
          { href: "/admin/entraineurs/suivi", label: "Suivi des éducateurs" },
          { href: "/admin/coaching/observations", label: "Observations du mois" }
        ]
      }
    ]
  },
  {
    key: "marketing",
    label: "Marketing",
    dotColor: "#f59ac8",
    space: "contenu",
    hubs: [
      {
        key: "marketing",
        label: "D'où viennent nos familles",
        icon: "chart",
        description: "Les objectifs d'acquisition de la semaine, du mois et du trimestre (prospects, essais, inscriptions, avis, publications, coûts par canal), d'où viennent nos familles, et notre avatar client : à qui on parle, tenu à jour tout seul par la voix des parents.",
        tabs: [
          { href: "/admin/acquisition", label: "D'où viennent nos familles" },
          { href: "/admin/acquisition/avatar", label: "Notre avatar client" }
        ]
      },
      {
        key: "visibilite",
        label: "Notre visibilité",
        icon: "chart",
        description: "Les mots que les parents tapent sur Google et notre rang sur chacun, puis notre place sur Instagram, Facebook, TikTok et YouTube face aux clubs et académies de la région. Relevé chaque lundi. Puis les visites du site, et ce que chaque décision a vraiment donné.",
        tabs: [
          { href: "/admin/visibilite", label: "Google et réseaux" },
          { href: "/admin/visites", label: "Visites du site" },
          { href: "/admin/decisions", label: "Décisions et résultats" }
        ]
      }
    ]
  },
  {
    key: "contenu",
    label: "Création de contenu",
    dotColor: "#f59ac8",
    space: "contenu",
    hubs: [
      {
        key: "contenu-machine",
        label: "La machine",
        icon: "flask",
        description: "La page du matin : ce qui buzze, ce qui attend ton OK, les familles venues des réseaux, l'état des 4 modules, et tout ce qui est planifié, jour par jour. Puis quoi poster : accroche × corps × appel.",
        tabs: [{ href: "/admin/contenu/machine", label: "La machine" }]
      },
      {
        key: "contenu-tableau",
        label: "Tableau de bord",
        icon: "chart",
        description: "Bonjour et les grands chiffres de nos 4 réseaux, lus chaque matin : abonnés, vues, % qui restent, enregistrements, meilleurs reels, abonnés par jour, prochain test de crochet, ce qui cartonne chez les autres, futurs posts et crochets gagnants.",
        tabs: [
          { href: "/admin/contenu/tableau", label: "Tableau de bord" },
          { href: "/admin/contenu/tableau/evolution", label: "Évolution et clients" },
          { href: "/admin/contenu/tableau/publications", label: "Mes publications" },
          {
            href: "/admin/reseaux",
            label: "Nos réseaux",
            views: [
              { href: "/admin/reseaux", label: "Entrer à la main" },
              { href: "/admin/contenu/tableau/branchements", label: "Branchements", adminOnly: true }
            ]
          }
        ]
      },
      {
        key: "contenu-agents",
        label: "Agents du contenu",
        icon: "flask",
        description: "Scripts du jour, monteur, reels d'essai sur les 4 réseaux, vigie internationale, rapport du lundi, recycleur et pubs : rien ne part sans ton clic.",
        tabs: [
          { href: "/admin/contenu/agents", label: "Les agents" },
          {
            href: "/admin/contenu/agents/scripts",
            label: "Scripts et montage",
            views: [
              { href: "/admin/contenu/agents/scripts", label: "Scripts et reels d'essai" },
              { href: "/admin/contenu/agents/monteur", label: "Monteur" },
              { href: "/admin/contenu/agents/avant-apres", label: "Avant-après" }
            ]
          },
          { href: "/admin/contenu/agents/vigie", label: "Vigie internationale" },
          { href: "/admin/contenu/agents/communaute", label: "Commentaires et messages" },
          { href: "/admin/contenu/agents/pubs", label: "Pubs" }
        ]
      },
      {
        key: "contenu",
        label: "Cette semaine",
        icon: "sun",
        description: "Les quotas de la personne caméra, ce qu'il reste à capter, les entrevues, ce qui se publie dans les 14 prochains jours, la portée et les tâches du plan.",
        tabs: [
          { href: "/admin/contenu", label: "Cette semaine" },
          { href: "/admin/contenu/calendrier", label: "Calendrier de publication" }
        ]
      },
      {
        key: "contenu-captation",
        label: "Tournages et captation",
        icon: "flask",
        description: "Les vidéos à tourner (message, accroche, plans, qui filme, jour de publication), le ball mastery filmé à 360° à chaque pratique, les photos des joueuses aux matchs, la Veo, et le guide de tournage pour filmer comme chez nous.",
        tabs: [
          { href: "/admin/contenu/tournages", label: "Tournages" },
          { href: "/admin/contenu/captation", label: "Ball mastery 360° et photos" },
          { href: "/admin/contenu/guide", label: "Guide de tournage" }
        ]
      },
      {
        key: "contenu-entrevues",
        label: "Entrevues",
        icon: "users",
        description: "Le projet entrevues avant/après : 30 filles d'ici la fin de la saison, les journées d'entrevues, les invitations aux familles (elles choisissent leur heure) et le guide de questions.",
        tabs: [{ href: "/admin/contenu/entrevues", label: "Entrevues" }]
      },
      {
        key: "contenu-identite",
        label: "Notre marque",
        icon: "tag",
        description: "À quoi ressemble chacune de nos pages sur les réseaux, et la charte de New Valkyria : couleurs, polices, lettrage Valkyria Rune, la promesse, les règles, le texte de chaque réseau prêt à copier et les images prêtes à déposer.",
        tabs: [
          { href: "/admin/contenu/profils", label: "Nos pages" },
          { href: "/admin/contenu/identite", label: "Identité visuelle" },
          { href: "/admin/contenu/marchandisage", label: "Marchandisage" }
        ]
      }
    ]
  },
  {
    key: "jp",
    label: "JP",
    dotColor: "#ff9f6e",
    space: "jp",
    hubs: [
      {
        key: "ma-journee",
        label: "Ma journée",
        icon: "sun",
        description: "Ce qui me revient aujourd'hui, cette semaine et ce mois-ci (Mandalart et ma liste), et ce que j'ai confié à Christine, à Annie ou aux éducateurs.",
        tabs: [
          { href: "/admin/moi", label: "Ma journée", adminOnly: true },
          { href: "/admin/moi/mois", label: "Mon mois", adminOnly: true },
          { href: "/admin/moi/tournages", label: "Mes tournages", adminOnly: true },
          { href: "/admin/moi/confiees", label: "Tâches confiées", adminOnly: true }
        ]
      },
      {
        // Le même système que l'académie, pour le compte personnel de JP (JP, 25 déc. 2026).
        key: "ma-marque",
        label: "Ma marque",
        icon: "user",
        description: "JP Coach, ton compte à toi : tes abonnés, tes vidéos, ton rythme et ton cahier de marque. Jamais mélangé avec l'académie.",
        tabs: [
          { href: "/admin/moi/marque", label: "Tableau de bord", adminOnly: true },
          { href: "/admin/moi/marque/liens", label: "Ma page de liens", adminOnly: true },
          { href: "/admin/moi/marque/videos", label: "Mes vidéos", adminOnly: true },
          { href: "/admin/moi/marque/publications", label: "Mes publications", adminOnly: true },
          { href: "/admin/moi/marque/cahier", label: "Mon cahier de marque", adminOnly: true },
          { href: "/admin/moi/marque/branchements", label: "Branchements", adminOnly: true }
        ]
      },
      {
        key: "mes-finances",
        label: "Mes finances",
        icon: "chart",
        description: "Mon argent perso à côté de celui de l'entreprise, jamais mélangés : dettes, charges, revenus et ce qui reste chaque mois.",
        tabs: [{ href: "/admin/moi/finances", label: "Mes finances", adminOnly: true }]
      },
      {
        key: "mon-calendrier",
        label: "Mon calendrier",
        icon: "calendar",
        description: "Mon Google Agenda et mes pratiques à l'académie : où va mon temps, catégorie par catégorie.",
        tabs: [{ href: "/admin/moi/calendrier", label: "Mon calendrier", adminOnly: true }]
      },
      {
        key: "ma-gym",
        label: "Ma gym",
        icon: "gauge",
        description: "Ta séance du jour en images, tes charges, ton chrono et ton progrès sur 18 mois. Visible par toi seulement.",
        tabs: [{ href: "/admin/moi/gym", label: "Ma gym", adminOnly: true }]
      },
      {
        key: "ma-nutrition",
        label: "Ma nutrition",
        icon: "bag",
        description: "Chaque repas, les protéines et une note simple, pour tenir les journées de terrain.",
        tabs: [{ href: "/admin/moi/nutrition", label: "Ma nutrition", adminOnly: true }]
      },
      {
        key: "mes-connaissances",
        label: "Mon 2e cerveau",
        icon: "list",
        description: "Mes idées et mes pensées, et ce que j'apprends (livres, vidéos, cours, mentors) : ce que j'en retiens et comment je l'applique.",
        tabs: [{ href: "/admin/moi/connaissances", label: "Mon 2e cerveau", adminOnly: true }]
      }
    ]
  },
  {
    key: "outils",
    label: "Outils",
    dotColor: "#9d9da0",
    collapsible: true,
    hubs: [
      {
        key: "historique",
        label: "Historique et exports",
        icon: "list",
        description: "Le récit et les chiffres de l'académie, chaque modification faite dans l'admin, et les fichiers à télécharger.",
        tabs: [
          { href: "/admin/historique", label: "Historique", adminOnly: true },
          { href: "/admin/audit", label: "Journal d'audit", adminOnly: true },
          { href: "/admin/exports", label: "Exports complets" }
        ]
      },
      {
        key: "codes",
        label: "Codes et comptes",
        icon: "shield",
        description: "Changer ton code administrateur, celui de la gérante ou celui de la borne, et retrouver chaque compte en ligne de l'académie (fiche Google, réseaux, site, paiements) avec son lien et ses numéros.",
        tabs: [
          { href: "/admin/codes", label: "Codes d'accès", adminOnly: true },
          { href: "/admin/codes/comptes", label: "Comptes de l'académie", adminOnly: true },
          { href: "/admin/codes/coffre", label: "Coffre des mots de passe", adminOnly: true }
        ]
      },
      {
        key: "apercu",
        label: "Espaces des familles",
        icon: "list",
        description: "Ce que chaque famille voit dans son espace et pourquoi (matchs, vidéos, pratiques), et le portail d'une famille ou d'un éducateur exactement comme la personne le voit.",
        tabs: [
          { href: "/admin/apercu", label: "Espaces des familles et portails" },
          { href: "/admin/apercu/validation", label: "Valider l'espace client" }
        ]
      },
      {
        key: "pages-cachees",
        label: "Pages cachées",
        icon: "grid",
        description: "Le design de chaque page qu'on ouvre seulement avec un lien, au téléphone et à l'ordinateur.",
        tabs: [{ href: "/admin/pages-cachees", label: "Pages cachées", adminOnly: true }]
      },
      {
        key: "ete-2026",
        label: "Été 2026 (saison passée)",
        icon: "archive",
        description: "Archives de la saison Été 2026 : inscriptions, joueuses, groupes, essais et clubs.",
        tabs: [
          { href: "/admin/dashboard", label: "Vue d'ensemble" },
          {
            href: "/admin/inscriptions",
            label: "Joueuses et inscriptions",
            views: [
              { href: "/admin/inscriptions", label: "Inscriptions" },
              { href: "/admin/joueuses", label: "Joueuses" },
              { href: "/admin/essais", label: "Essais" }
            ]
          },
          {
            href: "/admin/plages",
            label: "Plages et places",
            views: [
              { href: "/admin/plages", label: "Plages" },
              { href: "/admin/capacite", label: "Capacité" }
            ]
          },
          { href: "/admin/clubs", label: "Clubs" }
        ]
      }
    ]
  }
];

/** Saison dans l'URL (/admin/saison/automne-hiver-2026/...), s'il y en a une. */
export function seasonFromPath(pathname: string): string | null {
  return pathname.match(/^\/admin\/saison\/([^/?#]+)/)?.[1] ?? null;
}

/** Résout `{saison}` : la saison de la page affichée, sinon la redirection vers la saison active. */
export function resolveHref(href: string, seasonId: string | null): string {
  if (!href.includes("{saison}")) return href;
  if (seasonId) return href.replace("{saison}", seasonId);
  const vue = href.split("{saison}")[1].replace(/^\//, "");
  return vue ? `/admin/saison?vue=${vue}` : "/admin/saison";
}

/** Onglets visibles pour ce rôle. Un onglet à plusieurs vues s'ouvre sur la première que la personne peut voir ; s'il ne
 *  lui en reste qu'une, c'est un onglet ordinaire. */
export function visibleTabs(hub: AdminHub, role: string | null): AdminTab[] {
  const can = (t: { adminOnly?: boolean }) => !t.adminOnly || role === "admin";
  return hub.tabs.flatMap((t) => {
    if (!t.views) return can(t) ? [t] : [];
    const views = t.views.filter(can);
    if (!views.length) return [];
    return [views.length === 1 ? views[0] : { href: views[0].href, label: t.label, adminOnly: views[0].adminOnly, views }];
  });
}

/** Toutes les pages d'une rubrique, vues comprises, avec l'onglet où elles sont rangées. */
export const hubPages = (hub: AdminHub, role: string | null) => visibleTabs(hub, role).flatMap((tab) => (tab.views ?? [tab]).map((page) => ({ tab, page })));

export interface ActivePage {
  hub: AdminHub;
  tab: AdminTab;
  /** La page elle-même : une vue de l'onglet, ou l'onglet. */
  page: Omit<AdminTab, "views">;
  href: string;
}

/** Page (avec son onglet et son hub) la plus précise qui correspond à l'URL affichée. */
export function findActive(pathname: string, role: string | null): ActivePage | null {
  const seasonId = seasonFromPath(pathname);
  let best: ActivePage | null = null;
  for (const hub of [TODAY_HUB, ...ADMIN_NAV.flatMap((s) => s.hubs)]) {
    for (const { tab, page } of hubPages(hub, role)) {
      const href = resolveHref(page.href, seasonId);
      if ((pathname === href || pathname.startsWith(`${href}/`)) && (!best || href.length > best.href.length)) best = { hub, tab, page, href };
    }
  }
  return best;
}

/** Espace d'une page : celui de la section de son hub (Aujourd'hui et tout le reste = Académie). */
export function spaceOfHub(hubKey: string | null | undefined): AdminSpace {
  const section = ADMIN_NAV.find((sec) => sec.hubs.some((h) => h.key === hubKey));
  return section?.space ?? "academie";
}

/** Recherche de pages (JP, 8 déc. 2026 : « un espace recherche pour faciliter ce que l'on cherche ») : chaque onglet
 *  visible pour ce rôle, trouvé par son nom, celui de sa section ou la phrase du hub, sans accents ni majuscules. */
export interface PageHit {
  href: string;
  label: string;
  where: string;
}

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function searchPages(query: string, role: string | null, limit = 8): PageHit[] {
  const words = fold(query).split(/\s+/).filter((w) => w.length >= 2);
  if (!words.length) return [];
  const hits: (PageHit & { score: number })[] = [];
  const seen = new Set<string>();
  for (const section of [{ label: "Aujourd'hui", space: "academie" as AdminSpace, hubs: [TODAY_HUB] }, ...ADMIN_NAV]) {
    for (const hub of section.hubs) {
      for (const { tab: group, page: tab } of hubPages(hub, role)) {
        if (seen.has(tab.href)) continue;
        const title = fold(`${tab.label} ${group.label} ${hub.label}`);
        const all = `${title} ${fold(section.label)} ${fold(hub.description)}`;
        if (!words.every((w) => all.includes(w))) continue;
        seen.add(tab.href);
        const score = words.filter((w) => fold(tab.label).includes(w)).length * 3 + words.filter((w) => title.includes(w)).length;
        hits.push({ href: tab.href, label: tab.label === hub.label ? tab.label : `${hub.label} › ${tab.label}`, where: section.label, score });
      }
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit).map(({ score: _s, ...h }) => h);
}

