# Offre de parrainage de l'été 2027

Décidée par JP le 16 déc. 2026. Pensée à la manière de *$100M Money Models* d'Alex Hormozi : **la nouvelle famille paie elle-même la récompense dès son premier paiement**, et la deuxième récompense ramène la famille qui parraine à la saison suivante.

## L'offre, en mots simples (pour les familles)

> **Invitez une amie cet été.** Si elle s'inscrit, **elle a 25 % de rabais sur sa saison, et vous aussi sur la vôtre.**
> Une **2e amie** s'inscrit ? Elle a aussi 25 %, et **vous recevez 25 % sur votre prochaine inscription**, à n'importe lequel de nos programmes.
> Maximum 2 amies par famille. Une amie, un frère, une sœur, une connaissance : tout le monde compte.

| | La personne invitée | La famille qui invite |
|---|---|---|
| 1re personne inscrite | 25 % sur sa saison d'été (ou son programme) | 25 % sur sa propre saison d'été |
| 2e personne inscrite | 25 % sur sa saison d'été (ou son programme) | 25 % sur sa prochaine inscription (hiver 2027-2028 ou un autre programme) |
| 3e personne et plus | Prix régulier | Rien de plus |

## Pourquoi c'est solide (logique Money Models)

1. **L'offre se paie toute seule.** La récompense n'est due que quand l'amie a payé. Son premier paiement (environ 446 $) couvre largement les deux rabais (environ 250 $). Hormozi appelle ça une acquisition « autofinancée » : le client paie son coût d'acquisition dès le jour 1, sans publicité.
2. **La 2e récompense est un levier de rétention, pas de l'argent.** Les 25 % sur la *prochaine* inscription ne servent que si la famille revient. Ça pousse vers l'hiver 2027-2028, et chaque fille qui revient vaut environ 1 500 $ par année (`modele-financier-2027.md`, section 4).
3. **Deux personnes maximum.** La limite crée la rareté (« il me reste une place ») et protège la marge : personne ne paie zéro.
4. **Simple à dire.** « 25 % pour toi, 25 % pour ton amie. » Une phrase, un chiffre. La famille peut l'expliquer à quelqu'un d'autre sans se tromper.
5. **Les amies arrivent par les familles déjà contentes.** Une famille qui recommande, c'est la meilleure preuve. Les familles venues par le bouche-à-oreille restent aussi plus longtemps.

## Les chiffres (Valkyria Été, 595 $ ; 549 $ en réinscription avant le 31 mars)

On suppose que l'amie entre dans un groupe **où il reste des places**. L'heure de terrain et l'éducatrice sont déjà payées, donc une fille de plus coûte surtout son maillot et son matériel, **environ 30 $** (à confirmer avec le coût du maillot dans `/admin/inventaire`).

### Une amie inscrite

| | Sans parrainage | Avec parrainage |
|---|---|---|
| Famille qui invite | 549 $ (prix de réinscription) | 446 $ (595 $ moins 25 %) |
| Amie | 0 $ (ne serait pas venue) | 446 $ |
| **Ventes** | **549 $** | **892 $ (+343 $)** |
| Coût de la fille en plus | — | environ 30 $ |
| **Profit en plus pour l'académie** | | **environ +313 $** |

### Deux amies inscrites

| | Sans parrainage | Avec parrainage |
|---|---|---|
| Été (famille + 2 amies) | 549 $ | 1 338 $ |
| Hiver de la famille qui invite (Team, 950 $) | 950 $ | 800 $ (moins 25 %, plafonné à 150 $) |
| **Ventes** | **1 499 $** | **2 138 $ (+639 $)** |
| Coût des 2 filles en plus | — | environ 60 $ |
| **Profit en plus** | | **environ +579 $**, et 2 nouvelles familles |

### Ce que coûte une nouvelle famille

- Les rabais donnés, pour 2 amies : 103 $ + 149 $ + 149 $ + 150 $ = **environ 551 $**, soit **environ 275 $ par nouvelle famille**.
- Une nouvelle famille vaut environ **1 500 $ par année**. Le rapport valeur / coût est donc d'environ **5 pour 1**. Hormozi vise au moins 3 pour 1.
- Ce coût est payé **le jour même par l'amie** : aucun argent ne sort avant d'entrer.

### Le seul cas où ça ne rapporte plus

Si l'amie oblige à **ouvrir un groupe de plus** (terrain et éducatrice en plus), son coût monte à environ 327 $ (55 % du prix, avec la marge visée de 45 %). Le profit en plus tombe alors près de 0 $. D'où la règle 5 : le parrainage remplit les places libres, il n'en crée pas.

## Les règles (pour garder la marge)

1. **La récompense est donnée quand l'amie a payé**, pas à l'essai. Si l'amie se fait rembourser, la récompense tombe.
2. **L'amie est une nouvelle famille.** Elle n'a jamais été inscrite chez nous. On la vérifie par le nom de la joueuse et le courriel du parent, dans toutes les inscriptions payées (règle de la relance).
3. **Maximum 2 amies par famille** pour l'été 2027.
4. **Pas cumulable avec un autre rabais.** Les 25 % remplacent le prix de réinscription (549 $), le prix membre du camp, etc. On applique le plus avantageux des deux, jamais les deux.
5. **Seulement dans un groupe où il reste des places.** Jamais de surréservation (`fullGroupsForOffer`).
6. **La remise sur la prochaine inscription** (2e amie) est un crédit, jamais de l'argent. Elle est valable 12 mois, sur un seul programme, et **plafonnée à 150 $** (environ 25 % de Valkyria Été). Sans plafond, 25 % d'un Solo à 1 595 $ (399 $) mangerait presque toute la vente de l'amie.
7. **Programmes qui comptent pour l'amie** : saison d'été, saison d'hiver, au moins une semaine de camp de jour, parascolaire. Les cliniques à 45 $ ne comptent pas.
8. **Date limite proposée : le 31 mars 2027**, la même que le prix de réinscription. Ça fait entrer l'argent de l'été en février et en mars (« l'été vendu en février »). **À confirmer par JP.**

## Ce qui existe déjà et ce qu'il reste à brancher

- **Existe** : le lien de parrainage de chaque famille (`referral_codes`, `/inscription/essai?ref=CODE`, la carte « Invite une amie à l'essai »). La page « Parrainer une amie » de l'espace famille (`/compte/recommandations`) offre aujourd'hui un sac à dos ou un crédit de 50 $ (`REFERRAL_CREDIT_CENTS`). Le crédit des familles est noté dans `family_credit_ledger`.
- **Le sondage du bulletin** pose la question (« Quelqu'un vous vient-il en tête ? », `parrainage_ete`). Chaque « Oui » donne à JP la tâche `parrainage-ete:<courriel>` : envoyer le lien de parrainage.
- **À brancher avant l'ouverture des inscriptions de l'été (février 2027)** :
  1. Le rabais de 25 % appliqué tout seul au paiement de l'amie qui arrive par un lien `?ref=`.
  2. Le rabais de 25 % de la famille qui invite (sur sa saison d'été, ou en crédit si elle a déjà payé).
  3. La remise de la 2e amie dans `family_credit_ledger`, plafonnée à 150 $, valable 12 mois.
  4. La page « Parrainer une amie » qui montre « 1 sur 2 » et ce que la famille a gagné.
  5. Le texte de la page et des courriels mis à jour avec l'offre ci-dessus.
