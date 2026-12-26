---
name: admin-page
description: Règles pour ajouter ou modifier un écran de l'espace administrateur New Valkyria (/admin) sans le désorganiser : où le ranger (7 sections + Outils), en-tête et onglets communs, rôles admin/gérante, page « Aujourd'hui ». À utiliser dès qu'une demande de JP touche l'admin : nouvelle page, nouvel onglet, nouveau tableau, nouvelle alerte.
---

# Ajouter quelque chose à l'admin

L'admin a été réorganisée le 1er nov. 2026 pour ne plus être « une interface avec un milliard de choses partout ».
Chaque ajout doit garder cette structure.

## 1. D'abord : réutiliser
1. Chercher l'écran existant le plus proche dans `src/lib/admin-nav.ts` (source unique du menu et des onglets).
2. Si un hub existant couvre le sujet, **ajouter une vue** (`views`) à l'onglet le plus proche, ou une carte dans sa page, pas une nouvelle section. Jamais plus de 6 onglets par hub (testé dans `admin-nav.test.ts`).
3. Une nouvelle page n'est créée que si aucun hub ne convient ; elle va alors dans un hub existant comme onglet.

## 2. Où ranger (sections de `ADMIN_NAV`)
| Section | Contenu |
|---|---|
| Aujourd'hui (`TODAY_HUB`) | Uniquement des **actions à faire** (`src/lib/admin-today.ts`, `getTodayActions`) |
| Plan 1,5 M$ | Mandalart 2028 (`/admin/mandalart`) ; une section d'un pilier s'ajoute dans `mandalart-modules.ts` (skill `mandalart`) |
| Familles & inscriptions | Saison en cours, essais, uniformes & boutique |
| Programmes & horaires | Garçons & Sport-Études, calendrier & terrains, évaluations |
| Communications | Messages aux familles, relances, références, Voix des familles (sondages) |
| Espace « Marketing et création de contenu » | Réseaux sociaux, d'où viennent nos familles, tournages, captation, entrevues |
| Finances | Revenus & paiements (admin seulement) |
| Lancer un projet | Une fiche par projet avant tout lancement (`/admin/lancement`) : idée, inclus, coûts, qui paie, verdict, décision ; calendrier, intérêt des familles, plans de saison (ce qui montre l'argent : admin seulement) |
| Ouvrir des lieux | Méthode de lancement de lieu (`/admin/methode-lieux`) : un livre par lieu, et la méthode commune (gérante aussi) |
| Équipe & partenaires | Entraîneurs, contrats, commandites, vente de matchs |
| Outils (replié) | Historique, audit, exports, saisons passées |

Si l'ajout produit quelque chose que JP doit **traiter** (réponse, échéance, échec, paiement en retard), ajouter aussi
une ligne dans `getTodayActions` pour que ça apparaisse dans « Aujourd'hui ».

## 3. Format d'une page
- **Charte visuelle : `docs/DESIGN_ADMIN.md`** (Stripe + Linear, jour et nuit). Couleurs seulement par les jetons
  `var(--adm-…)` (jamais `#fff`, `rgba(255,255,255,…)` ni une couleur de fond foncée écrite à la main) : sinon l'écran casse
  dans un des deux modes. Icônes : `lucide-react`. Vérifier le contraste en mode jour **et** en mode nuit (bouton Jour / Nuit).
- Le menu (`admin-topbar.tsx`) affiche automatiquement le titre du hub, sa phrase d'explication et ses onglets
  (`AdminPageHeader`, `AdminTabs` dans `src/components/admin-page-header.tsx`) : ne pas recréer d'en-tête ni de lien « ← retour ».
- Réutiliser les classes existantes : `admin-content`, `admin-section`, `admin-stats` / `admin-stat-card`, `admin-table-wrap`,
  `admin-btn-primary` / `admin-btn-ghost`, `admin-input`. Pas de nouveau style ad hoc.
- Libellés en français simple, du point de vue de JP (« Places disponibles », pas « capacity »).
- Doit marcher sur téléphone (le menu se replie derrière « Menu »).

## 4. Rôles
- `requireAdmin({ roles: ["admin", "gerante"] })` dans la page serveur : **la gérante (Christine) a accès à tout**
  (JP, 8 déc. 2026), sauf ce que JP a gardé pour lui : la section Finances (revenus, trésorerie, rapprochement, budget,
  inventaire, registre des contrats, historique et marges), la paie et les contrats des éducateurs (`/admin/entraineurs`,
  fiche et taux, paie, statistiques, `/admin/contrats`), son espace JP (`/admin/moi`), ce qui montre l'argent dans Lancer un projet (`gerante-access.test.ts`),
  les codes d'accès et l'audit. Seulement pour ceux-là : `requireAdmin({ roles: ["admin"] })` + `adminOnly: true`.
  Une page ouverte qui montre une paie la cache à la gérante (ex. fiche d'une pratique : `showPay`, taux jamais envoyés).
- Les routes API correspondantes vérifient le rôle elles aussi (`getCurrentAdminRole()` / `isAdminRequest`).

## 5. Avant de livrer
- `npx tsc --noEmit` ; vérifier que chaque lien du hub répond (200 ou redirection vers /admin si non connecté).
- Ne jamais changer une URL existante sans redirection (des courriels contiennent ces liens).
- Mettre à jour `CLAUDE.md` (carte des modules) si un module est ajouté. Puis skill `mise-en-ligne`.
