import type { CostInfo, Solution, SolutionAxis } from "@/lib/parent-irritants";

/** Le complément de solutions (JP, 23 déc. 2026 : « au moins 10 suggestions par problème »). Une ligne = « nom | axe |
 *  coût F/M/E, payé une fois U ou répété R, valeur 1 à 3 | texte ». Coûts et valeurs : estimations de départ. */
const MORE: Record<string, string> = {
  tard: `repas|avantage|FU2|Une collation simple proposée avant la pratique, avec une liste d'idées prêtes en 5 minutes.
rotation|chose|FR2|Les plus jeunes du groupe finissent 15 minutes plus tôt les soirs d'école.`,
  horaire: `calendrier|controle|FU3|Un calendrier à ajouter au téléphone d'un clic, qui se met à jour tout seul à chaque changement.
fermeture|chose|FR2|Aucun changement après midi la veille, sauf fermeture du gymnase.`,
  matchs: `interne|chose|FR3|Un match interne arbitré toutes les deux semaines, avec chandails et pointage, entre nos groupes.
jumelage|chose|FR3|Un club ami jumelé à chaque groupe intermédiaire : aller et retour, deux fois par saison.
places|controle|FR2|Chaque famille voit combien de matchs sa fille a joués et combien il lui en reste.`,
  distance: `duree-longue|chose|MR2|Une pratique longue le samedi au lieu de deux déplacements en semaine.
alterner|chose|MR2|Alterner le lieu : une semaine au nord, une semaine au sud.
video|avantage|FU3|Une séance guidée par vidéo à la maison quand la route est impossible, corrigée par un coach.
depart|chose|FR2|Commencer 15 minutes plus tard dans les villes où il y a du trafic.
arrivee|perception|FU1|Un jeu ouvert dès l'arrivée : un retard de 5 minutes ne fait rien manquer.`,
  espace: `parc|chose|FR3|Dès mai, une séance sur deux au parc : plus d'espace et moins de location.
stations|chose|FR3|Quatre stations de 5 filles au plus : jamais plus de 2 filles en attente.
decale|chose|MR2|Deux demi-groupes décalés de 30 minutes, avec un temps commun au milieu.
maximum|attente|FU2|Un maximum de filles écrit pour chaque gymnase, avant de vendre.
visite|controle|FU1|Une photo et les mesures de chaque lieu sur la page du programme.`,
  blessures: `retour|chose|FU3|Un plan de retour au jeu en 4 étapes, signé par le coach et la famille.
charge|chose|FR3|Demander à la borne « as-tu mal quelque part ? » et avertir la famille le soir même.
prevention|avantage|FR3|Cinq minutes de prévention des genoux et des chevilles à chaque échauffement.
suivi|perception|FR2|Un appel après une semaine, puis après un mois.
maison|controle|FU2|Des exercices de ballon assise ou debout, sans courir, pour rester dans le groupe.
credit|attente|MR2|La règle écrite d'avance : ce qu'on fait des pratiques manquées pour blessure.`,
  prix: `quatre|controle|FR3|Quatre versements pour celles qui s'inscrivent en février, un de moins chaque mois.
comparer|perception|FU2|Montrer le prix à côté d'un cours privé et d'un camp, à l'heure.
base|chose|FU2|Une formule simple sans la trousse, moins chère, et une formule complète.
commandite|avantage|MU2|Une bourse par ville payée par un commanditaire, pour une fille motivée.`,
  coachs: `mot|chose|FR3|Chaque coach donne un retour de 30 secondes à 3 filles par pratique, noté dans le portail.
video-coach|perception|FR2|Une courte vidéo par mois d'un coach autre que JP qui explique un geste.
observation|chose|MR3|JP observe une pratique par coach chaque mois et lui donne deux points à travailler.
sondage|controle|FU2|Le parent note le coach deux fois par saison ; JP lit et répond.`,
  maison: `cinq|chose|FU3|Une routine de 5 minutes, sans matériel, différente chaque semaine.
envoi|controle|FR3|La fille envoie une vidéo de 30 secondes ; un coach répond avec un seul conseil.
carte|perception|FU2|Une carte à cocher sur le frigo : 20 jours, puis une petite récompense.
tapis|avantage|MU2|Le tapis d'entraînement Valkyria Lab, avec les repères au sol.
parent|controle|FU2|Une fiche « comment l'aider en 5 minutes » pour le parent qui ne connaît pas le soccer.
rappel|chose|FU2|Un rappel le mercredi et le dimanche, à l'heure choisie par la famille.`,
  notes: `deux-coachs|chose|FR3|Chaque note vient de deux coachs ; un grand écart est rediscuté avant l'envoi.
preuve|perception|FR3|Un extrait vidéo collé à chaque point fort et à chaque point à travailler.
echelle|attente|FU3|Expliquer l'échelle au début : ce que veut dire chaque niveau, avec un exemple filmé.
question|controle|FU2|Un bouton « je veux comprendre cette note », avec une réponse en 48 heures.
prochaine|chose|FR3|Un seul objectif pour les 4 prochaines semaines, puis on vérifie s'il est atteint.`,
  tournois: `essai|chose|FR2|Un match d'entraînement avant chaque tournoi, avec l'équipe qui y va.
compteur|perception|FR3|Les minutes jouées par chaque fille montrées après le tournoi.
deuxieme|chose|MR3|Un tournoi plus facile pour celles qui ne sont pas choisies.
budget|attente|FU2|Le coût complet dès l'annonce : inscription, hôtel, route et repas.
calendrier-an|attente|FU3|Les tournois de l'année annoncés d'un coup, avant la saison.`,
  serieux: `capitaine|chose|FR2|Une capitaine de l'effort nommée à chaque pratique.
separer|chose|FR3|Séparer les amies qui se déconcentrent, sans en faire une punition.
parent-serieux|controle|FR2|Un message au parent après deux avertissements, avec une solution, pas un reproche.
rythme|chose|FR3|Jamais plus de 20 secondes entre deux essais : moins d'attente, moins de niaisage.`,
  mental: `rate|chose|FR3|Un exercice où il faut rater 3 fois avant de réussir : l'erreur devient normale.
carnet|chose|FU2|Un petit carnet : une réussite et un défi après chaque pratique.
histoire|perception|FR2|Une plus grande raconte le jour où elle n'était plus la meilleure.
parent-mots|controle|FU3|Une fiche pour les parents : quoi dire dans l'auto après un mauvais match.`,
  communication: `urgence|chose|FR3|Un texto seulement pour l'urgent : annulation ou changement le jour même.
recherche|controle|MU2|Une barre de recherche dans l'espace famille : horaire, facture, matchs.
fermer|chose|FU2|Fermer WhatsApp à une date annoncée, une fois tout le monde dans l'espace famille.
accueil|perception|FR2|Un appel de 5 minutes à chaque nouvelle famille pour lui montrer où tout se trouve.`,
  annulations: `remplacante|chose|FR3|Une réserve de coachs prêts : aucune annulation parce qu'un coach manque.
en-ligne|chose|FU2|Une séance en direct à la maison le soir même quand le lieu ferme.
heure|attente|FU2|Une heure limite pour annuler : avant 15 h, sinon la pratique a lieu.
credit-choix|controle|FR3|La famille choisit : une reprise ou un crédit.
rapport|perception|FR1|À la fin de la saison, on publie le nombre de pratiques annulées et reprises.`,
  club: `mercredi|chose|MR2|Une plage un jour où les clubs de la région ne s'entraînent presque jamais.
reprise|controle|FR3|Une pratique manquée pour le club se reprend dans un autre groupe.
saison-morte|avantage|FU2|Un programme fort quand les clubs sont en pause.
coach-club|avantage|FR2|Un résumé d'une page que la fille peut montrer à son coach de club.
fatigue|chose|FR3|Moins d'intensité pour celle qui a joué la veille, dite au coach avant la pratique.`,
  duree: `week-end|chose|MR3|Une formule de fin de semaine seulement, pendant l'école.
devoirs-place|avantage|MR2|Une table de devoirs surveillée 30 minutes avant la pratique.
examens|chose|FR3|Une semaine légère pendant les examens, sans pénalité.
une-fois|controle|FU3|Une formule à une pratique par semaine, au même prix par séance.
arrivee-prete|perception|FU1|Arriver habillée et repartir tout de suite : dix minutes gagnées, et on le dit.
planifier|attente|FU2|Le calendrier de l'année remis avec les congés scolaires déjà marqués.
million|million|ER2|Un transport de l'école à la pratique, avec collation.`,
  constance: `photo|perception|FU2|Le visage et le prénom de chaque fille du groupe dans l'espace famille.
stable|attente|FU3|Dire d'avance les deux seuls moments où les groupes peuvent changer.
activite|chose|FR2|Une activité hors terrain par saison pour que le groupe se connaisse.
jumelle|chose|FR2|Une partenaire différente chaque semaine, choisie par le coach.
noyau|chose|FR3|Un noyau de 12 filles qui ne bouge jamais ; seules les invitées changent.
million|million|MR2|Une fin de semaine d'équipe au début de la saison.`,
  postes: `essai-match|chose|FR2|Dix minutes à un nouveau poste dans chaque match amical.
fiches|chose|FU3|Une fiche simple par poste : 3 choses à faire avec le ballon, 3 sans le ballon.
video-poste|avantage|FU2|Une vidéo d'une joueuse professionnelle à suivre pour chaque poste.
atelier|chose|FR3|Un atelier par poste une fois par mois.
echange|perception|FR2|Le coach dit à la famille pourquoi ce poste, et pour combien de temps.
demande|controle|FU2|La fille demande un poste à essayer dans son espace.
million|million|MR3|Un plan par poste avec une analyse vidéo chaque mois.`,
  voyages: `mensuel|controle|FR3|Un petit montant par mois dès maintenant, visible dans l'espace famille.
sans-ecole|attente|FU3|Les jours d'école manqués écrits dans l'annonce, même si c'est zéro.
partage|chose|FR2|Des chambres et des autos partagées, organisées par l'académie.
rester|avantage|MR2|Un tournoi chez nous la même fin de semaine pour celles qui restent.`,
  conges: `journees|chose|MR3|Des journées à la carte pendant les Fêtes et la relâche.
direct|chose|FU2|Une séance en direct par semaine de congé, sur l'appareil de la famille.
solo-conge|avantage|MR3|Des solos à prix membre pendant les congés, quand les gymnases sont libres.
tournoi-conge|chose|MR2|Un tournoi interne d'une journée au milieu du congé.
annonce|attente|FU3|Les activités de chaque congé annoncées au début de la saison.
defi-famille|perception|FU1|Un défi à faire avec le parent, en vidéo.
million|million|ER2|Un camp de vacances de soccer avec coucher.`,
  individuel: `video-suivi|chose|FR3|Le suivi Valkyria Lab : un geste filmé, un défaut nommé, un exercice à faire, puis refilmé 4 semaines plus tard.
fiche-pratique|chose|FR3|Après chaque pratique, une phrase claire par fille : ce qui a marché, ce qu'on corrige, comment.
rapport-clair|perception|FR3|Un rapport d'une page par mois : objectif, vidéo avant-après, prochaine étape.
alerte|chose|FR3|Le site avertit quand une fille n'a pas reçu de retour depuis 2 semaines.
analyse|avantage|MR3|Une analyse de match par saison, faite par un coach payé au taux d'analyse, moins cher que le terrain.
arrivee-coach|chose|FR2|Dix minutes avant la pratique, un coach libre pour celles qui arrivent tôt.`,
  defi: `mission|chose|FR3|Une mission personnelle par pratique pour les plus rapides : pied faible, une touche, peu de temps.
mentor|avantage|FR2|Celle qui réussit montre le geste aux autres : elle progresse en l'expliquant.
contre-grandes|chose|FR3|Un match par mois contre des plus vieilles.
record|perception|FU2|Des records personnels à battre, affichés dans son espace.
revue|controle|FR3|Une revue du niveau toutes les 6 semaines, avec une vraie réponse.`,
  gestes: `station|chose|FR3|Une station de tir à chaque pratique : 8 frappes par fille.
choix|controle|FU2|Les filles votent pour le geste du mois.
video-frappe|chose|FU3|Une vidéo de 60 secondes par type de frappe, à revoir à la maison.
gardienne|chose|FR2|Une gardienne dans les buts à chaque station de tir : les deux progressent.
defi-coin|avantage|FR2|Un défi de coups de coin entre villes, filmé.`,
  formule: `essai-deux|controle|FR2|Un mois à deux pratiques au prix d'une, puis la famille décide.
carte-dix|chose|MR2|Une carte de 10 pratiques valable toute la saison.
prix-juste|perception|FU2|Le prix par séance affiché pour chaque formule.
priorite|avantage|FU2|Celles qui prennent deux pratiques choisissent leur groupe en premier.
changer|attente|FU3|La date limite pour passer d'une à deux pratiques, écrite d'avance.`,
  gardiennes: `rotation-but|chose|FR2|Chaque fille volontaire essaie les buts une fois par mois.
solo-but|avantage|MR3|Des solos de gardienne avec un coach spécialisé.
materiel-but|chose|MU2|Des gants prêtés pour essayer avant d'acheter.
routine-but|chose|FU3|Une routine de gardienne à la maison : prises, appuis, plongeon au sol.
partage-but|chose|FR3|Un seul rendez-vous de gardiennes par semaine pour toutes les villes.
analyse-but|perception|FR2|Ses arrêts et ses relances filmés une fois par saison.
million|million|MR3|Une entraîneuse de gardiennes à chaque pratique.`,
  fierte: `mur|perception|FU2|Un mur des filles dans l'espace famille, avec l'accord des parents.
cri|chose|FU2|Un cri d'équipe choisi par les filles.
ecusson|avantage|MU3|Un écusson à gagner pour 10, 25 et 50 pratiques.
annonce-equipe|chose|FR2|La composition de chaque match annoncée comme chez les pros.`,
  transparence: `registre|perception|FR2|Les changements de la saison et leur raison, au même endroit pour toutes les familles.
appel|chose|FR3|Un appel, pas un courriel, quand une fille change de groupe.
erreur|avantage|FR3|Quand on se trompe : on le dit le jour même, avec ce qu'on change.
question-ouverte|controle|FR2|Une rencontre ouverte de 30 minutes par mois avec JP, en ligne.
invitation|chose|FU3|Un message prêt pour chaque invitation à l'avancé : « une invitation, pas une promesse ».
million|million|MR2|Un bilan de saison écrit pour les familles : promis, livré, raté.`,
  jeux: `score|chose|FR3|Un pointage dans presque chaque exercice.
regle-jeu|controle|FR2|Les filles inventent une règle par semaine.
theme-jeu|chose|FR3|Le jeu de la fin reprend le thème : on joue ce qu'on vient d'apprendre.
main|chose|FU1|Un jeu avec les mains une fois par mois, pour la coordination et le rire.
montrer|perception|FR2|Dire aux parents combien de minutes de jeu il y a dans chaque pratique.`,
  physique: `course|chose|FR2|Des courses avec changement de direction, toujours avec un signal à lire.
maison-physique|chose|FU2|Une routine de 8 minutes à la maison : gainage, sauts, équilibre.
sommeil|perception|FU2|Une fiche sur le sommeil, l'eau et la collation avant une pratique.
age|chose|FU3|Un guide par âge : ce qu'on travaille, ce qu'on ne fait jamais avec des enfants.
sauts|chose|FR3|Apprendre à bien atterrir, pour courir plus vite et se blesser moins.
suivi-physique|perception|FR2|La courbe de vitesse de chaque fille, comparée à elle-même.
million|million|MR3|Une préparatrice physique une fois par mois dans chaque ville.`,
  ton: `calme|chose|FR3|Une correction se dit de près, à la hauteur de la fille.
ratio|chose|FR3|Trois encouragements pour une correction, comptés par un autre coach.
question-borne|controle|FU3|Une question à la borne : « t'es-tu sentie encouragée ? », lue par JP chaque semaine.
fille|chose|FR3|Parler à la fille concernée et à son parent, puis redemander après deux semaines.
filmer|chose|FR2|Écouter 10 minutes de sa propre pratique filmée, une fois par mois.
signal|avantage|FU2|Un signal de main pour chaque consigne : moins de cris, plus d'attention.
million|million|MU2|Une formation sur la façon de parler aux jeunes joueuses, pour toute l'équipe.`
};

const COST = { F: "faible", M: "moyen", E: "eleve" } as const;
const parsed = Object.entries(MORE).flatMap(([irritant, lines]) =>
  lines.split("\n").map((l) => {
    const [name, axis, c, text] = l.trim().split("|");
    const cost: CostInfo = { cost: COST[c[0] as "F"], kind: c[1] === "U" ? "unique" : "recurrent", value: Number(c[2]) as 1 | 2 | 3 };
    return { irritant, cost, solution: { id: `${irritant}-${name}`, axis: axis as SolutionAxis, text } satisfies Solution };
  })
);
export const moreFor = (irritant: string): Solution[] => parsed.filter((p) => p.irritant === irritant).map((p) => p.solution);
export const MORE_COSTS: Record<string, CostInfo> = Object.fromEntries(parsed.map((p) => [p.solution.id, p.cost]));
export const MORE_IDS = Object.keys(MORE);
