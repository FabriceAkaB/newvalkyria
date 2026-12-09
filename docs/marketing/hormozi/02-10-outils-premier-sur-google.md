# 02. 10 outils pour être premier sur Google

Source : reel de @thibaultbessonmagdelain, « Salut Claude, je vais être premier sur Google »
(instagram.com/reel/DgnZPnXhbNI, vu le 9 déc. 2026 ; 2 104 j'aime, 4 495 commentaires grâce à l'appel « Commentez OUTILS »).
Ce n'est pas d'Alex Hormozi, mais l'appel est du Hormozi pur : un mot à commenter, la liste envoyée en message privé
(la même mécanique que notre appel « Commente ÉTÉ »).

Plan complet de New Valkyria pour Google : `docs/strategie/premier-sur-google-soccer-filles.md`.

## Les 10 outils et où on en est (9 déc. 2026)

| N° | Outil | À quoi il sert | Pour New Valkyria |
|---|---|---|---|
| 1 | Search Console | Clics, impressions, pages lues par Google | API activée dans notre projet Google Cloud `newvalkyria-site` ; il reste le clic de JP pour donner la permission de lecture. |
| 2 | Keyword Planner (Google Ads) | Combien de gens cherchent chaque mot par mois | Demande un compte Google Ads (gratuit, sans pub à payer). À ouvrir par JP avec info@ : on y lit les recherches « soccer fille », « camp de jour soccer », « école de soccer Laval / Sainte-Thérèse ». |
| 3 | Google Trends | Quand l'intérêt monte dans l'année | Gratuit, sans compte. À lire en janvier : « camp de jour » monte en février, d'où l'été vendu en février. |
| 4 | AnswerThePublic | Les questions que les parents tapent | Nourrit la foire aux questions et les accroches de niveau 2. |
| 5 | Ubersuggest | Difficulté de chaque mot | Choisir des mots faciles d'abord (« soccer pour filles Sainte-Thérèse » plutôt que « soccer »). |
| 6 | Screaming Frog | Pages cassées, erreurs | Fait le 9 déc. : les 20 pages du plan du site répondent toutes (aucune erreur). |
| 7 | PageSpeed Insights | Vitesse sur téléphone | Fait le 9 déc. (téléphone) : accueil 94/100, /soccer-filles 97, /inscription/essai 98 ; SEO 100 partout. Rien d'urgent. |
| 8 | Rich Results Test | Les données que Google lit (étoiles, questions) | Fait le 9 déc. : questions fréquentes, fil d'Ariane et organisation présents sur l'accueil et les pages de villes. Les étoiles viendront des vrais avis Google, jamais inventées. |
| 9 | Yoast | Titre et description de chaque page (WordPress) | Pas de WordPress chez nous : titres et descriptions écrits dans le code, vérifiés par PageSpeed (SEO 100). |
| 10 | Google Business Profile | Être dans la carte (les 3 premiers) | La fiche existe ; il reste la vidéo de validation (tâche `google:fiche`), puis le lien d'avis. C'est l'outil qui rapporte le plus vite. |

Bonus du reel : être **cité par ChatGPT, Claude et Gemini** (outil Sorank). Chez nous : `public/llms.txt` et les données
FAQPage, déjà en ligne.

## Pour booster les pubs

- Les mots du Keyword Planner deviennent les mots des pubs Google et les premiers mots des accroches (« camp de jour soccer filles »).
- Les questions d'AnswerThePublic deviennent des accroches de niveau 2 (fiche 01).
- Google Trends dit quand dépenser : le budget de pub de l'été se met en février et mars, pas en décembre.
- La fiche Google validée + des avis = le parent qui voit la pub et nous cherche trouve 5 étoiles.

## Ce qui reste à JP

1. Donner la permission Google (Analytics et Search Console) : un clic, voir le lien dans la réponse de Claude du 9 déc.
2. Filmer la vidéo de validation de la fiche Google (`google:fiche`).
3. Ouvrir Google Ads (sans payer) pour le Keyword Planner.
