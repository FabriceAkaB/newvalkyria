# Boîte de solutions : ce qui irrite les parents, et comment le régler pour 2027-2028

Ouverte le 16 déc. 2026, à partir du sondage du bulletin de mi-saison : 42 réponses, recommandation 9,5 sur 10.
28 parents réinscrivent leur fille et 14 disent « peut-être ». Le but : faire passer ces 14 « peut-être » à « oui »
avant la réinscription, et remplir chaque programme avec une liste d'attente.

On ajoute ici toute idée de solution, même pas encore décidée. Une solution retenue devient une tâche de JP
(`team_tasks`) ou une ligne de la fiche du projet dans `/admin/lancement`.

État de chaque solution : **idée** → **retenue** → **en place**.

---

## 1. Le groupe avancé est trop gros et le niveau y est inégal (4 parents)

Ce que disent les parents : « le talent est dilué », « ça n'aide pas la chimie en match », « il faut être plus
sélectif ». Les filles changent aussi souvent de groupe.

**Solution de JP (16 déc. 2026), retenue pour 2027-2028 : deux équipes avancées de même valeur.**

| | |
|---|---|
| Principe | L'avancé de chaque année de naissance devient **deux équipes d'environ 10 filles**. |
| Égalité | Les deux équipes ont les mêmes adversaires, les mêmes avantages, la même qualité d'entraînement et le même prix. Aucune n'est « la B » : on les sépare seulement pour que le groupe ne soit pas trop gros. |
| Noms | À choisir. Deux noms de même rang, dans le thème Valkyria, jamais « A » et « B ». Pistes : **Valkyria Nuit** et **Valkyria Mauve** (les couleurs de la charte), ou deux noms de valkyries, **Brynhild** et **Sigrun**. JP avait d'abord pensé à White et Black. |
| Composition | Équilibrée par les évaluations, comme le font déjà les équipes du tournoi de fin de pratique (`makeGroups` + `ratings`). Revue à la mi-saison seulement, pas chaque semaine, pour qu'elles restent stables. |
| À vérifier | Les places et les heures de gymnase pour deux groupes au lieu d'un ; un éducateur de plus par plage ; le prix et la marge dans le calculateur (`/admin/lancement`) ; les deux équipes dans MonClubSportif. |
| Avec | Une **sélection claire** pour entrer en avancé : un test ball mastery filmé et une évaluation, expliqués aux parents par écrit. Une montée vers l'avancé se fait seulement à la mi-saison, avec une explication à la famille. |

Autres idées :
- Publier les critères de chaque niveau (avancé, intermédiaire) dans l'espace famille, pour qu'aucun parent ne se sente laissé dans l'espoir.
- Ne plus retirer une invitation à l'avancé sans un mot à la famille (cas cité par un parent).

## 2. La pratique du jeudi à Prévost finit trop tard (5 parents)

Ce que disent les parents : « peu tard pour une fille de 11 ans », « l'idéal serait 18 h ».

Idées :
- Demander à l'École des Falaises une plage plus tôt pour 2027-2028 (17 h 30 ou 18 h).
- Mettre les plus jeunes dans la première plage et les plus vieilles dans la deuxième (c'est déjà le cas : vérifier que la 2e plage finit au plus tard à 20 h 30).
- Ajouter la question de l'heure dans le sondage d'intérêt de la prochaine saison.

## 3. Les changements d'horaire sont mal annoncés (3 parents)

Ce que disent les parents : changements difficiles à suivre ; lieu et heure de l'inscription différents au début de
la saison ; une pratique annulée pour un « imprévu » qui était un match de l'avancé.

Idées :
- Toute annulation ou tout changement donne sa vraie raison, en une phrase.
- Un seul canal officiel pour les changements (courriel + MonClubSportif), au moins 48 h d'avance sauf urgence.
- Le lieu et l'heure de chaque groupe sont confirmés et écrits avant l'ouverture des inscriptions de 2027-2028.
- Pour le lien avec la contrainte n°1 : c'est une procédure que l'équipe peut appliquer sans JP.

## 4. Pas assez de matchs pour l'intermédiaire (2 parents)

Ce que disent les parents : les filles adorent les matchs ; d'abord jouer localement, avant les tournois à
l'extérieur.

**Solution de JP (16 déc. 2026), envisagée : des matchs de futsal, organisés par nous.**

| | |
|---|---|
| Principe | Être autonomes pour les matchs de l'intermédiaire : on organise nous-mêmes des matchs de **futsal** dans nos gymnases, au lieu d'attendre des plages de soccer et des adversaires de clubs. |
| Préparation | Former les filles de l'intermédiaire aux règles et au jeu du futsal (ballon, 5 contre 5, rentrées au pied, 4 secondes, fautes cumulées) dans quelques pratiques avant le premier match. |
| Adversaires | D'autres filles de niveau intermédiaire, venues d'autres villes : nos propres groupes de villes différentes (Prévost, Blainville, Sainte-Thérèse) d'abord, puis des clubs du carnet de Christine. |
| Pourquoi ça marche | On ne dépend ni des terrains extérieurs ni du calendrier des clubs ; on a déjà les gymnases avec des buts de futsal (Voltige, Chambéry, Falaises) ; c'est aussi une vitrine pour la clinique et les tunnels d'acquisition. |
| À vérifier | Les heures de gymnase pour les matchs ; un arbitre (module Arbitres) ; une plage « match de futsal » vendable aux clubs dans Vente de matchs ; l'assurance pour des joueuses d'autres clubs. |

Autres idées :
- Garder des plages de match pour l'intermédiaire chaque mois, avec un club de ville du même niveau (carnet de
  Christine dans Vente de matchs).
- Matchs à l'interne entre groupes de même niveau (déjà possible : « Joué à l'interne »).

## 5. Plus petit, à garder en tête

- Lieux loin pour certaines familles : c'est l'objection n°1 de l'avatar ; voir les tunnels (clinique à Prévost, Saint-Jérôme, Blainville).
- Gymnases trop petits pour le nombre de filles : à régler avec les deux équipes avancées.
- Meilleur suivi des blessures : la fiche de blessure existe dans le portail, il faut l'appel à la famille dans les 24 h.
- Prix jugé un peu cher (1 parent) : montrer la valeur (bulletin, vidéos, maillot, imperméable) plutôt que baisser le prix.
- Plus d'implication des autres coachs quand JP n'est pas là : formation des éducateurs, une semaine sur deux sans JP dès janvier.
- Des devoirs entre les pratiques (« quoi faire à la maison ») : le Valkyria Lab, à rouvrir aux familles.
