# Relier QuickBooks au site (demande de JP, 23 déc. 2026)

QuickBooks n'est pas encore installé. Rien n'est branché : voici ce qui se branchera, et ce qu'il faut faire avant.

## Ce qui ira dans QuickBooks
| Du site | Vers QuickBooks |
|---|---|
| Inscriptions et versements payés (Stripe) | Ventes, avec la TPS et la TVQ à part |
| Frais Stripe | Dépense « frais de carte » |
| Dépenses de Finances (`revenue_expenses`) et leurs pièces | Dépenses, par catégorie |
| Remboursements | Remboursements de vente |
| Total de chaque paie (brut, retenues, part de l'employeur) | Écriture de paie, une par période |
| Salaire de JP | Salaire ou dividende, selon le fiscaliste |

Le site reste l'endroit où on travaille. QuickBooks garde les états financiers. Un paiement a un seul numéro (celui de Stripe) :
il n'entre jamais deux fois.

## La paie
QuickBooks ne doit pas calculer la paie à la place du fournisseur choisi (voir `paie-depot-direct.md`). Le site envoie les heures
au fournisseur ; QuickBooks reçoit seulement l'écriture. À vérifier avant de choisir : si la paie de QuickBooks est retenue, comment
elle reçoit des heures de l'extérieur.

## Avant de brancher
1. JP ou le comptable ouvre QuickBooks en ligne (version Canada) et choisit la liste des comptes avec le comptable.
2. Le comptable confirme la date de départ et les soldes d'ouverture.
3. Une application est créée chez Intuit au nom de l'académie ; JP se connecte lui-même. Le site garde les clés chiffrées, comme pour les réseaux.
4. Deux semaines en lecture seulement : on compare le site et QuickBooks. Ensuite seulement, on écrit.

## Dans le lancement
Le tableau « Mois par mois » (chapitre Ton salaire et la banque) montre des prévisions. Une fois branché, chaque mois passé montrera
le vrai montant à côté du montant prévu.
