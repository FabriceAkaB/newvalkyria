# Ce qui peut être automatisé (JP, 9 déc. 2026)

Règle : une automatisation à la fois, d'abord celles qui servent la **contrainte n° 1** (prospects de l'été 2027 et
une équipe qui livre sans JP). Ce qui tourne déjà est écrit en mots simples dans `CRON_DOES` (`src/lib/cron-jobs.ts`)
et visible dans Admin › Communications › Messages et tâches programmés.

## Déjà automatique (résumé)
- Paiements : versements prélevés, carte refusée → lien à la famille, rappel avant le 2e versement.
- MonClubSportif : équipes, invitations, calendrier, présences, rappels 48 h / 24 h / jour même, éducateurs assignés.
- Matchs : invitations aux clubs avec relances, arbitres invités, vidéos Veo rangées et copiées.
- Familles : relances des sondages, avis Google après une note de 9-10, résumé du soir, accueil des 30 premiers jours (éteint).
- Éducateurs : rappel la veille, présences, notes d'exercices, avis « rapport fini », équipes préparées 3 jours d'avance.
- JP : tâches Mandalart reportées, courriel du lundi, tâches confiées relancées, maillots à commander.
- Réseaux : lecture chaque matin dès qu'un réseau est branché.

## À automatiser, dans cet ordre
| # | Quoi | Pourquoi (contrainte n° 1) | État |
|---|---|---|---|
| 1 | **Rappel de l'essai la veille** (courriel à 16 h : heure, lieu, quoi apporter, bouton « Je confirme ») | Moins d'absentes à l'essai = plus d'inscriptions | **Fait le 9 déc.** (`runTrialEveReminders`, cron horaire) |
| 2 | **« Préparer l'offre » le lendemain de l'essai** : lien de paiement avec les pratiques passées déduites, courriel et texto prêts à copier | L'offre part en moins de 24 h | **Fait le 9 déc.** (l'action apparaît dans Aujourd'hui, bouton dans l'entonnoir des essais) |
| 3 | **Relances jour 3, 7 et 14 après l'offre** préparées (texte prêt à copier, comme l'offre) | Aucune famille oubliée | **Fait le 9 déc.** (« Préparer la relance du jour N ») |
| 4 | **Liste d'attente été 2027** : courriel automatique quand une famille répond « Intéressée » au sondage, puis rappel à l'ouverture des inscriptions (février) | Prospects été | À faire |
| 5 | **Parrainage** : avis à la famille qui a invité une amie quand l'amie fait son essai, puis quand elle s'inscrit | Prospects par le bouche-à-oreille | À faire |
| 6 | **Rapport du vendredi des pratiques de la semaine suivante** (prêtes ou pas, diapos déposées, éducateurs assignés) envoyé à JP et à l'équipe | Équipe qui livre sans JP | À faire |
| 7 | **Publication automatique des réseaux** (le calendrier 90 jours publie lui-même) | Volume Hormozi sans JP | Après le 14 déc. et seulement si JP le veut (le tableau de bord ne publie jamais aujourd'hui) |
| 8 | **Réponses aux courriels simples** (heure, lieu, prix) préparées en brouillon par l'agent administratif | Moins de temps de JP dans la boîte | Plus tard (agent A01, mode brouillon d'abord) |
