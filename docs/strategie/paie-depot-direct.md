# Payer les éducateurs par dépôt direct (recherche du 16 déc. 2026)

JP, appel vocal du 16 déc. 2026 : « il faut réfléchir à payer les employés par dépôt direct ou virement ».
Rien n'est branché : ce document compare les options et recommande la suite. Aucun compte créé, aucun argent déplacé.

## Aujourd'hui

- Paie aux 2 semaines, le vendredi ; la période se ferme le mercredi soir (`pay-periods.ts`, `coach-pay-repo.ts`).
- Le site calcule déjà les heures de chaque éducateur, période par période (Ma paie, admin Paie, export).
- Annie fait la paie à la main et envoie un virement Interac par personne depuis le compte BMO.
- Les éducateurs ont signé un **contrat d'embauche** (NAS, spécimen de chèque) : ce sont des **employés**, pas des travailleurs autonomes.
  Le spécimen de chèque est déjà dans chaque dossier : le dépôt direct peut partir sans rien redemander.

## Ce qu'un employeur doit faire au Québec (et qu'un virement Interac seul ne fait pas)

- Inscriptions : numéro de retenues à l'ARC (compte RP), fichier des retenues de Revenu Québec, CNESST.
- Sur chaque paie, retenir : impôt fédéral et du Québec, RRQ (et RRQ2), AE (taux réduit du Québec), RQAP.
- Cotisations de l'employeur : sa part de RRQ, d'AE (1,4 fois celle de l'employé) et de RQAP ; FSS, CNT, CNESST.
- Remises (DAS) : chaque mois, au plus tard le 15 du mois suivant (un petit employeur peut passer au trimestre sous certains seuils).
- Fin d'année : T4 et RL-1 au plus tard le **dernier jour de février** ; déclaration des salaires à la CNESST ; relevé d'emploi quand un emploi finit.
- Normes du travail : le virement exige l'accord de l'employé ; **un bulletin de paie détaillé à chaque paie** (période, heures, brut, chaque retenue, net).
  Un virement Interac sans bulletin ne respecte pas cette règle.

## Les options

| Option | Coût mensuel estimé (≈ 8 employés, 2 paies par mois) | Ce qui est automatique | Travail d'Annie |
|---|---|---|---|
| Interac un par un (aujourd'hui) | 0 à 26 $ de frais (1,50 $ par virement au-delà du forfait BMO) | Rien : ni retenues, ni bulletins, ni remises, ni RL-1 / T4 | Très élevé, risque d'erreur |
| Interac en lot (BMO) | prix BMO non trouvé (service pour clients commerciaux) | Paiement seulement | Élevé |
| Dépôt direct « maison » par BMO | prix non trouvé (le service de paie de BMO est offert aux États-Unis seulement) | Paiement seulement | Élevé |
| **Wagepoint Core** | **≈ 88 $** (40 $ + 6 $ par employé, page des prix 2026) | Retenues, remises ARC et Revenu Québec, bulletins par courriel, dépôt direct, T4, RL-1, relevé d'emploi ; Québec inclus depuis le 22 sept. 2026 (selon le fournisseur) | Faible : valider les heures, lancer la paie |
| Nethris (Québec) | prix sur soumission (1-888-404-6305) | Dépôt direct, remises ; fournisseur québécois établi | Faible |
| Employeur D (Desjardins) | prix sur soumission (1-888-311-1616) | Brut au net, dépôt direct, remises, T4, RL-1 | Faible |
| Payworks | ≈ 96 $ (23 $ par paie + 2,65 $ par employé, prix d'un site tiers, non vérifié) | Complet selon le fournisseur | Faible |
| QuickBooks Payroll Core | ≈ 81 $ dès le 15 janv. 2027 (33 $ + 6 $ par employé), plus QuickBooks Online | Calculs, RL-1 à téléverser soi-même ; remise automatique pas confirmée | Moyen |
| ADP, Humi, Rise | prix non publiés | Complet selon les fournisseurs | Faible |

Prix vérifiés seulement pour Wagepoint, QuickBooks et les frais Interac de BMO ; les autres sont « sur soumission ».

## Recommandation

1. **Arrêter les virements Interac faits à la main** : ils ne calculent rien, ne produisent ni bulletin, ni remise, ni RL-1, ni T4,
   et reposent sur une seule personne. C'est le contraire de « béton ».
2. **Premier choix : Wagepoint Core (≈ 88 $ par mois l'hiver, + 6 $ par employé de plus l'été).** Seul prix affiché, tout se fait
   en une paie, dépôt direct inclus, import d'heures par fichier.
   Avant de signer, lui faire confirmer **par écrit** : la remise automatique à Revenu Québec, la CNESST, et le format exact du fichier d'heures.
3. **Avant de trancher, deux appels** : Nethris et Employeur D. Si leur prix est proche de 90 $ par mois, leur ancienneté au Québec
   (RL-1, CNESST) l'emporte.
4. **Lien avec le site** : aucune API nécessaire. Une fois le fournisseur choisi, ajouter dans l'admin Paie une **exportation des heures
   au format de ce fournisseur** (le site a déjà les heures retenues par éducateur et par période).
5. Vérifier avec le comptable que les inscriptions (RP à l'ARC, retenues de Revenu Québec, CNESST) sont faites et à jour,
   et que les DAS de 2026 ont été versées.

## À faire (tâche de JP `paie:depot-direct`)

- Appeler Nethris et Employeur D pour une soumission ; demander à Wagepoint la confirmation écrite pour le Québec.
- Choisir avec Annie ; faire signer à chaque éducateur l'accord du dépôt direct (le spécimen de chèque est déjà au dossier).
- Demander ensuite l'export des heures au format choisi.

## Sources

- Wagepoint, prix : https://wagepoint.com/pricing ; Québec (22 sept. 2026) : https://www.cantechletter.com/newswires/wagepoint-ends-the-two-system-workaround-for-quebec-payroll-with-new-launch/
- Nethris : https://nethris.com/?p=13 ; Employeur D : https://www.desjardins.com/fr/entreprises/solutions-outils/gestion-paie.html
- QuickBooks : https://quickbooks.intuit.com/ca/resources/news/quickbooks-payroll-price-increase-faq/
- Interac, frais : https://interac.ca/business/support/understanding-fees ; BMO, avis de prix : https://www.bmo.com/pdf/business-banking/pricing/25-1905-Willow-Pricing-Change-Buckslip_En.pdf
- Revenu Québec, fréquence des remises : https://www.revenuquebec.ca/fr/entreprises/retenues-a-la-source-et-cotisations-de-lemployeur/verser-les-retenues-a-la-source-et-vos-cotisations-demployeur/frequence-de-paiement/
- CNT, paie : https://www.cnt.gouv.qc.ca/salaire-paie-et-travail/paie/index.html
