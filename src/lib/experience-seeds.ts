import type { SeedNode } from "@/lib/customer-journey-core";

/** Expériences client par public (JP, 20 déc. 2026) : chaque personne qui touche à l'académie vit un parcours, et chaque
 *  saison on améliore des points précis. Gabarits de départ, modifiables ensuite dans l'admin ; un statut « en place »
 *  veut dire que c'est vraiment en marche aujourd'hui. Les idées du brainstorm en famille y sont en « prévu ». */

export type Audience = "parent" | "enfant" | "coach" | "partenaire" | "commanditaire" | "adversaire" | "terrain" | "arbitre" | "ancienne";

export interface AudienceInfo {
  id: Audience;
  label: string;
  /** Ce qu'on veut que cette personne dise de nous. */
  goal: string;
  does: string;
  gets: string;
  /** Où on entend déjà sa voix, pour choisir quoi améliorer. */
  voice: { href: string; label: string } | null;
}

export const AUDIENCES: AudienceInfo[] = [
  { id: "parent", label: "Parent", goal: "« Ma fille est choyée, et je sais toujours ce qui se passe. »", does: "La famille fait", gets: "Elle a droit à", voice: { href: "/admin/avis/solutions", label: "Problèmes des parents et solutions" } },
  { id: "enfant", label: "Enfant", goal: "« J'ai hâte à la prochaine pratique. »", does: "La joueuse fait", gets: "Elle reçoit", voice: { href: "/admin/coaching/sondage", label: "Sondage des filles sur la borne" } },
  { id: "coach", label: "Coach", goal: "« Ici, on me prépare, on me paie à temps et on voit ce que je fais. »", does: "Le coach fait", gets: "Il reçoit", voice: { href: "/admin/idees", label: "Boîte à idées des coachs" } },
  { id: "partenaire", label: "Partenaire", goal: "« Avec eux, mes filles sont bien et je n'ai rien à gérer. »", does: "Le partenaire fait", gets: "Il reçoit", voice: { href: "/admin/matchs/partenaires", label: "Académies partenaires" } },
  { id: "commanditaire", label: "Commanditaire", goal: "« Mon argent se voit, et on me dit merci. »", does: "Le commanditaire fait", gets: "Il reçoit", voice: { href: "/admin/sponsors-2027", label: "Commandites 2027" } },
  { id: "adversaire", label: "Adversaire", goal: "« Bien organisé, on veut y retourner. »", does: "Le club fait", gets: "Il reçoit", voice: { href: "/admin/matchs/adversaires", label: "Carnet des clubs" } },
  { id: "terrain", label: "Terrain et gymnase", goal: "« Le groupe le plus facile à recevoir de l'année. »", does: "Le gestionnaire fait", gets: "Il reçoit", voice: { href: "/admin/communications/collaborateurs", label: "Terrains et collaborateurs" } },
  { id: "arbitre", label: "Arbitre", goal: "« Bien accueilli, payé vite, respecté. »", does: "L'arbitre fait", gets: "Il reçoit", voice: { href: "/admin/arbitres", label: "Arbitres" } },
  { id: "ancienne", label: "Ancienne famille", goal: "« Ils se souviennent de nous, la porte est ouverte. »", does: "La famille fait", gets: "Elle reçoit", voice: { href: "/admin/relances/contacts", label: "Contacts du jour" } }
];

export const audienceOf = (id: string | null | undefined): AudienceInfo => AUDIENCES.find((a) => a.id === id) ?? AUDIENCES[0];

/** Les saisons à venir : pour quand on veut améliorer ce point. */
export const IMPROVE_SEASONS = ["Cette saison", "Été 2027", "Hiver 2027-2028", "Été 2028"];

const step = (title: string, detail: string, children: SeedNode[]): SeedNode => ({ kind: "etape", title, detail, children });
const on = (kind: SeedNode["kind"], title: string, where?: string, detail?: string): SeedNode => ({ kind, title, where, detail, status: "en-place" });
const later = (kind: SeedNode["kind"], title: string, improveFor: string, detail?: string): SeedNode => ({ kind, title, detail, status: "prevu", improveFor });
const doing = (kind: SeedNode["kind"], title: string, improveFor: string, where?: string, detail?: string): SeedNode => ({ kind, title, detail, where, status: "en-cours", improveFor });

/** Ajouté au parcours du parent, qui existait déjà. */
export const PARENT_IDEAS: SeedNode = step("7. Les attentions qui font la différence", "Idées du brainstorm en famille (20 déc. 2026) : « on choie nos filles ».", [
  doing("droit", "La boîte New Valkyria livrée à la maison", "Été 2027", "/admin/uniformes/kit-inscription", "Chandail posé de dos avec son nom, bas, cadeau de saison, affiche personnalisée, carte qui invite à filmer l'ouverture. Remplace la remise en groupe."),
  later("academie", "Journée de mesures un mois avant la livraison", "Été 2027", "On essaie des modèles neutres : personne ne voit son chandail d'avance."),
  later("choix", "Deuxième chandail (l'autre couleur) offert en extra", "Été 2027", "Été blanc, hiver noir : jamais les deux en même temps."),
  later("droit", "Livraison « prime », payante, pour l'avoir avant les autres", "Hiver 2027-2028"),
  on("auto", "Bonne fête à sa fille le jour même, et avis qu'on la fête à la pratique", "/admin/communications/anniversaires"),
  later("droit", "Une photo par saison et une galerie de photos à acheter", "Été 2027"),
  later("droit", "Matchs regardés en ligne par la famille", "Hiver 2027-2028"),
  later("droit", "Page d'offre personnalisée pour chaque parent", "Cette saison"),
  later("auto", "Vœux de nouvelle année à toutes les familles", "Cette saison", "Préparés dans Communications › Collaborateurs et vœux ; partent quand JP valide."),
  later("droit", "Soirée de projection de fin d'année : 30 secondes par fille", "Hiver 2027-2028")
]);

export const EXPERIENCE_SEEDS: Record<Exclude<Audience, "parent">, SeedNode[]> = {
  enfant: [
    step("1. Sa première visite", "Elle ne connaît personne : elle doit repartir avec une amie et un sourire.", [
      on("academie", "La coach connaît son prénom avant qu'elle arrive", "Portail des éducateurs"),
      on("droit", "Une pratique gratuite avec son groupe d'âge"),
      later("droit", "Un chandail de l'académie prêté dès l'essai", "Été 2027", "Pas personnalisé : elle se sent déjà dans l'équipe, et les photos sont belles.")
    ]),
    step("2. Début de saison", "Un adulte s'intéresse à elle, pour vrai.", [
      on("academie", "Un coach de référence lui demande ses objectifs, ce qu'elle veut travailler et ce qu'elle aimerait faire", "/admin/coaching/prise-en-charge"),
      later("droit", "Sa boîte : chandail à son nom, bas, cadeau de saison, affiche", "Été 2027"),
      later("droit", "Un cadeau différent chaque saison, à collectionner", "Été 2027")
    ]),
    step("3. Chaque pratique", "Elle progresse, elle rit, on l'écoute.", [
      on("famille", "Donne son avis sur la borne à la fin", "/admin/coaching/sondage"),
      on("droit", "Des équipes et des duos nouveaux, capitaine à tour de rôle", "/admin/coaching/capitaines"),
      on("droit", "Le tournoi de fin de pratique et les championnes du jour", "/admin/borne"),
      later("academie", "Rétroaction sur iPad, en personne, pendant la séance", "Été 2027", "3 iPad avec étui à poignée et stylet.")
    ]),
    step("4. Sa fête", "Personne n'est oubliée.", [
      on("academie", "Soulignée avec le groupe à la pratique la plus proche", "/admin/communications/anniversaires"),
      later("droit", "Un gâteau à son nom, thème ballon", "Cette saison", "À activer dans Anniversaires une fois le commerce et le prix choisis.")
    ]),
    step("5. Elle voit ses progrès", "La preuve qu'elle avance.", [
      on("droit", "Son bulletin avec son super pouvoir", "/admin/sondages/bulletins"),
      on("droit", "Ses vidéos avant et après", "/admin/coaching/progression-video"),
      later("droit", "Un dossier de progression de 7 à 12 ans", "Hiver 2027-2028")
    ]),
    step("6. Fin de saison", "Un souvenir qu'elle garde.", [
      doing("droit", "Ses points échangés contre un cadeau", "Cette saison", "/admin/coaching/points"),
      later("droit", "Album de fin d'année et écran des temps forts", "Hiver 2027-2028"),
      later("droit", "Camp d'été : cadeaux au mérite, chandail du camp, repas offert le dernier jour", "Été 2027")
    ])
  ],
  coach: [
    step("1. Il arrive", "Il sait à quoi s'attendre avant sa première pratique.", [
      on("famille", "Signe son contrat en ligne", "/admin/contrats"),
      on("droit", "Son portail : horaire, plans, filles, paie", "Portail des éducateurs"),
      doing("droit", "Sa formation en 7 modules, validée par JP", "Cette saison", "/admin/entraineurs/suivi"),
      later("droit", "Ses vêtements de coach, d'une couleur par saison", "Été 2027", "Couleurs à régler dans Inventaire, à côté du maillot.")
    ]),
    step("2. Avant chaque pratique", "Jamais pris au dépourvu.", [
      on("auto", "Rappel la veille : heure, lieu, thème, exercices"),
      on("droit", "La pratique en diapos, prête d'avance")
    ]),
    step("3. Pendant la saison", "On le voit, on l'écoute, on l'aide à grandir.", [
      on("famille", "Prend en charge 1 ou 2 joueuses au début de la saison", "/admin/coaching/prise-en-charge"),
      on("droit", "Une causerie avec JP aux 2 semaines"),
      on("droit", "Le titre d'entraîneur du mois, choisi par les filles", "/admin/coaching/sondage"),
      on("droit", "Une boîte à idées, avec une réponse à chaque idée", "/admin/idees"),
      later("academie", "Sondage de satisfaction des coachs à la mi-saison", "Cette saison")
    ]),
    step("4. Sa paie", "Claire, à temps, sans surprise.", [
      on("droit", "Sa banque d'heures et sa prochaine paie, visibles en tout temps", "/admin/entraineurs/paie"),
      on("droit", "Un bonus de saison selon le nombre de fois où les filles l'ont nommé", "/admin/entraineurs/argent"),
      later("droit", "Dépôt direct", "Été 2027")
    ]),
    step("5. Les attentions", "Il fait partie de la famille.", [
      on("auto", "Bonne fête de l'académie, et l'équipe est prévenue", "/admin/communications/anniversaires"),
      later("droit", "Vœux des Fêtes et de la nouvelle année", "Cette saison", "Préparés dans Communications › Collaborateurs et vœux."),
      later("droit", "Toute l'équipe en rouge et blanc aux Fêtes", "Hiver 2027-2028")
    ])
  ],
  partenaire: [
    step("1. L'offre", "Il comprend en une minute ce qu'il y gagne.", [on("droit", "Sa page personnelle avec les deux logos", "/admin/matchs/partenaires"), on("droit", "Une Journée filles gratuite dès 6 filles")]),
    step("2. Le lancement", "Il n'a presque rien à faire.", [on("famille", "Envoie à ses familles le message déjà écrit"), on("droit", "Une garantie de 60 jours")]),
    step("3. La suite", "Il voit ses résultats et reçoit sa part.", [
      on("droit", "Ses nombres en direct, jamais un nom d'enfant"),
      on("academie", "Sa part versée 30 jours après chaque paiement"),
      later("academie", "Un bilan de fin de saison avec les progrès du groupe", "Été 2027"),
      later("droit", "Vœux des Fêtes et de la nouvelle année", "Cette saison")
    ])
  ],
  commanditaire: [
    step("1. L'entente", "Simple à dire oui, simple à payer.", [on("droit", "Son offre sur une page personnelle", "/admin/commandites"), on("famille", "Choisit son option et paie en ligne")]),
    step("2. Sa visibilité", "Ce qu'on a promis se voit.", [
      later("droit", "Son logo sur le site et sur nos publications", "Été 2027"),
      later("droit", "Une photo de son logo en action, chaque saison", "Été 2027"),
      later("droit", "Un rapport de visibilité à la mi-saison : vues, matchs, familles", "Été 2027")
    ]),
    step("3. Le merci", "Il a envie de renouveler.", [
      later("droit", "Une invitation à un match, avec un mot des filles", "Été 2027"),
      later("droit", "Vœux des Fêtes et de la nouvelle année", "Cette saison"),
      later("academie", "Proposition de renouvellement 60 jours avant la fin", "Hiver 2027-2028")
    ])
  ],
  adversaire: [
    step("1. L'invitation", "Une date, un prix, un clic.", [on("auto", "Invitation personnalisée, avec un « pas cette fois » facile", "/admin/matchs"), on("famille", "Choisit son match et paie en ligne")]),
    step("2. Le jour du match", "Il est attendu.", [
      on("droit", "Un arbitre et un terrain confirmés", "/admin/arbitres"),
      later("auto", "Rappel la veille : adresse, stationnement, vestiaire, couleur de chandail", "Cette saison"),
      later("droit", "Quelqu'un qui l'accueille à la porte", "Cette saison"),
      later("droit", "Slush ou collation à la pause des tournois", "Été 2027")
    ]),
    step("3. Après", "Il a envie de revenir.", [
      later("auto", "Un merci le lendemain, avec la date du prochain match possible", "Cette saison"),
      later("droit", "La vidéo de son match", "Été 2027"),
      later("academie", "Une question : qu'est-ce qui aurait été mieux ?", "Été 2027")
    ])
  ],
  terrain: [
    step("1. La réservation", "On est clairs et on paie à temps.", [on("academie", "Contrat rangé avec ses dates et son prix", "/admin/registre-contrats")]),
    step("2. Pendant le contrat", "On ne cause jamais de souci.", [
      later("academie", "Le gymnase rendu plus propre qu'à l'arrivée, vérifié par le coach", "Cette saison"),
      later("academie", "Une annulation annoncée au moins 48 h d'avance", "Cette saison")
    ]),
    step("3. À la fin du contrat", "Il se souvient de nous l'an prochain.", [
      on("auto", "Courriel de remerciement à la fin du contrat", "/admin/communications/collaborateurs"),
      later("droit", "Une photo de tout le groupe avec le merci", "Cette saison", "Seulement des filles dont la famille a donné l'autorisation photo."),
      later("droit", "Vœux des Fêtes et de la nouvelle année", "Cette saison")
    ])
  ],
  arbitre: [
    step("1. L'affectation", "Il choisit ses matchs.", [on("auto", "Invitation aux matchs à venir", "/admin/arbitres"), on("famille", "Réserve son match par son lien personnel")]),
    step("2. Le jour du match", "Accueilli et respecté.", [later("droit", "De l'eau et un mot d'accueil", "Cette saison")]),
    step("3. Après", "Payé vite, remercié.", [on("academie", "Sa paie notée dans les dépenses dès le match joué", "/admin/arbitres"), later("droit", "Vœux des Fêtes et de la nouvelle année", "Cette saison")])
  ],
  ancienne: [
    step("1. Le départ", "On part en bons termes.", [later("academie", "Un appel : pourquoi elle arrête, et merci", "Cette saison")]),
    step("2. On garde le lien", "Sans jamais insister.", [on("auto", "Bonne fête à sa fille, chaque année", "/admin/communications/anniversaires"), on("academie", "Un message personnel de temps en temps", "/admin/relances/contacts"), later("droit", "Vœux de nouvelle année", "Cette saison")]),
    step("3. Le retour", "La porte reste ouverte.", [later("droit", "Prévenue avant tout le monde à l'ouverture des inscriptions", "Été 2027")])
  ]
};
