# Les agents du contenu sans le Mac (10 déc. 2026)

Question de JP : « Est-ce que les agents peuvent rouler sans mon Mac ? Faut-il installer Grok ou un modèle open source ? »

## Ce qui roule déjà sans le Mac

Le cron `reseaux` du site (Vercel, chaque matin à 7 h) fait déjà les trois agents **sans IA** :

- **Scénariste** : 3 scripts, tirés du calendrier 90 jours (crochets C0xx), de la pratique du jour et des comptes de référence (`runScenariste`).
- **Apprentissage** : la leçon des reels d'essai (`runApprentissage`).
- **Contacts du jour** : les 10 familles (`getDailyContacts`).

Le cron horaire `mcs-robot` publie les reels approuvés et lit les commentaires (`runContentMachineHourly`).

Si le Mac est fermé, rien ne s'arrête : les scripts sont seulement plus simples. Les tâches programmées de l'app Claude sur le Mac (7 h, 7 h 30, 21 h) passent après et **réécrivent** les scripts du jour avec l'IA, tant que JP n'y a pas touché.

## Faire écrire l'IA sans le Mac : deux façons

1. **Tâches programmées dans le nuage (Claude Code)**. Elles demandent un environnement infonuagique avec le dépôt GitHub et les clés du site (base Supabase, etc.). C'est JP qui y entre les clés, jamais Claude. C'est faisable, mais les clés de la base sortent de Vercel. À éviter tant que le secours sans IA suffit.
2. **Une clé API Anthropic sur Vercel** (`ANTHROPIC_API_KEY`, quelques dollars par mois). Le site écrit lui-même les scripts avec Claude dans le cron de 7 h. Elle sert aussi aux diapos d'exercices et aux causeries, qui l'attendent déjà. **C'est la meilleure suite** : JP crée la clé dans console.anthropic.com et l'ajoute dans Vercel. Le code qui l'utilise pour le scénariste est à brancher quand elle existe.

## Grok ou open source ?

**Non.** Il n'y a aucune raison précise de le faire :

- Le site parle déjà à Claude, qui a les règles de l'académie.
- Un deuxième modèle, c'est un deuxième endroit où vont les données des familles (Loi 25).
- Un modèle open source demande un serveur à payer et à surveiller.

On en reparle seulement si un besoin précis apparaît (prix, une langue, une fonction absente).
