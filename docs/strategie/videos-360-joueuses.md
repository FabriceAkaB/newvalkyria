# Vidéos 360 : un dossier vidéo pour chaque joueuse

JP, 16 déc. 2026 : « À partir de la saison, je téléverse les vidéos de l'Insta360. On recadre sur chaque fille pour bâtir
son dossier vidéo : progrès, dribbles. Avec le temps, ça fera des données intéressantes. »

## En bref (la recommandation)

1. **Pas de reconnaissance du visage.** C'est l'éducateur ou le vidéaste qui choisit la fille dans la liste, la touche
   dans l'image et la suit du doigt. Le site ne devine jamais qui est qui. Pas de biométrie, donc ni consentement
   spécial ni déclaration à la Commission d'accès à l'information (CAI).
2. **La grosse vidéo ne monte jamais sur le site.** On l'exporte « à plat » dans Insta360 Studio (sur le Mac), on
   l'ouvre dans l'écran **Extraits des vidéos 360**, et seul l'extrait recadré de chaque fille est envoyé
   (7 à 10 Mo pour 20 secondes). La vidéo d'origine reste sur le disque de JP.
3. **Chaque extrait va dans la fiche vidéo de la fille** (`player_progress_videos`, compartiment privé
   `progression-videos`), avec le geste, le jour filmé, les touches en 30 s si on les compte, et d'où il vient.
   Il reste **à l'interne**. La famille ne voit que les vidéos d'étape (début, mi-saison, fin), comme aujourd'hui.
4. **C'est déjà construit** (16 déc. 2026) : Coaching › Progression › **Extraits des vidéos 360**
   (`/admin/coaching/progression-video/extraits`), et la même page dans le portail du vidéaste
   (`/entraineur/videos-joueuses/extraits`).

## 1. La Loi 25 d'abord : pourquoi pas la reconnaissance faciale

Reconnaître automatiquement le visage d'une enfant, c'est se servir d'une **caractéristique biométrique**. Au Québec :

- **Consentement exprès** : vérifier ou confirmer l'identité de quelqu'un avec ses caractéristiques biométriques exige
  son consentement exprès (Loi concernant le cadre juridique des technologies de l'information, art. 44). Pour une
  enfant de moins de 14 ans, c'est le parent qui consent (Loi sur la protection des renseignements personnels dans le
  secteur privé, art. 4.1). Un renseignement biométrique est un renseignement **sensible** : consentement donné
  expressément, à part, pour cette fin seulement (art. 12).
- **Déclaration à la CAI** : une **banque de caractéristiques biométriques** (les « empreintes » de visage gardées pour
  reconnaître chaque fille) doit être déclarée à la CAI **au moins 60 jours avant** sa mise en service (même loi, art. 45).
- **Évaluation des facteurs relatifs à la vie privée** avant tout projet de système qui traite des renseignements
  personnels (loi sur le privé, art. 3.3), et une évaluation de plus si un service en ligne hors Québec traite les
  images (art. 17).
- **Transparence** : une technologie capable d'identifier, de localiser ou de profiler une personne doit être annoncée,
  avec la façon de l'activer (art. 8.1).

Aujourd'hui, **12 filles inscrites sur 93** ont l'autorisation photo (`players.image_consent`). Bâtir la reconnaissance
faciale voudrait dire : un nouveau consentement de chaque parent, une déclaration, une évaluation, et une deuxième façon
de faire pour toutes les filles sans consentement. Beaucoup de travail pour peu de gain.

**Ce qu'on fait à la place (aucune biométrie) :**

| Façon | Qui dit « c'est elle » | Automatique ? | État |
|---|---|---|---|
| Choisir la fille dans la liste + la toucher dans l'image + la suivre du doigt | L'éducateur | Non, mais rapide | **Construit le 16 déc. 2026** |
| « Carte des cônes » : chaque fille sur un cône numéroté autour de la caméra, le vidéaste note qui est sur quel cône, le site coupe toutes les filles d'un coup | Le vidéaste (une liste) | Oui, par la place | Étape 3 |
| Suivi automatique de la personne après un toucher (la boîte suit la silhouette, sans la reconnaître) | L'éducateur (le premier toucher) | Oui, après le toucher | Étape 5, seulement si utile |
| Reconnaissance faciale | La machine | Oui | **Déconseillé** (voir section 6) |

Le suivi d'une silhouette n'est pas de la biométrie : il ne garde aucune « empreinte » et ne sait pas qui est la fille ;
c'est l'humain qui la nomme. La photo de la fille, montrée à côté de la liste, sert seulement à l'œil de l'éducateur
(comme dans les Demandes de vidéos du jour).

Même sans biométrie, ce sont des vidéos d'enfants : compartiment **privé** seulement, liens signés de 2 heures, aucune
publication sans l'autorisation photo, **jamais de garçons** (la liste ne contient que les filles de la saison).

## 2. Les fichiers d'Insta360 et le meilleur chemin

- La caméra enregistre des fichiers **`.insv`** (360 brut, les deux objectifs) et `.lrv` (aperçu basse qualité).
  Un navigateur ne sait pas les lire : l'écran les refuse et dit quoi faire.
- En 8K ou 5,7K, le 360 brut pèse de l'ordre de **0,5 à 1 Go par minute** (à confirmer avec la caméra de JP) :
  une pratique d'une heure = 30 à 60 Go. **Ça ne va jamais sur le site.** On le garde sur un disque externe
  (SSD de 2 To) le temps de couper les extraits, puis on l'efface (par exemple après 60 jours).

**Deux chemins, selon le besoin :**

| Besoin | Dans Insta360 Studio (Mac, gratuit) | Puis dans le site |
|---|---|---|
| **Dossier de chaque fille, chaque semaine** (beaucoup de filles, vite) | Exporter le bloc de ball mastery **une seule fois**, en 360 « équirectangulaire » MP4, **H.264, 4K (3840 × 1920)** ; tout le cercle est dans l'image | Extraits des vidéos 360 : une fille après l'autre, 1 à 2 minutes chacune |
| **Avant-après pour le marketing** (3 gestes signature, semaine 0 et semaine 10, la meilleure image) | « Recadrer » avec le suivi de sujet (Deep Track : on touche la fille, le logiciel la suit), exporter un 1080 × 1920 par fille | Le déposer dans sa fiche (« Ajouter des vidéos ») ; le studio avant-après fait le reel sans visage |

Pourquoi H.264 et 4K : tous les navigateurs le lisent (le H.265 ne passe pas partout) et un ordinateur le décode
sans peine. Le Deep Track d'Insta360 suit un sujet choisi d'un toucher, sur l'ordinateur ; il ne reconnaît pas les
visages. Ne pas activer de sauvegarde dans le nuage d'Insta360 pour ces vidéos.

**Placer la caméra (la règle qui fait tout marcher) :** trépied à environ 1 m de haut **au centre** du ball mastery,
les filles en cercle à **2 ou 3 m**, chacune sur son cône numéroté, personne ne passe entre la caméra et une fille.
Une caméra 360 étale ses pixels sur tout le tour : une fille à 3 m n'occupe que 300 à 400 pixels de haut. C'est assez
pour voir les pieds et le ballon, pas pour un plan de pub ; pour la pub, le chemin « Recadrer » ci-dessus.

## 3. Le stockage et ce que ça coûte

- **Un extrait** : 720 × 1280, 3 Mb/s → **20 s ≈ 7,5 Mo**, 45 s au plus ≈ 17 Mo. Sous la limite de 50 Mo par fichier :
  rien à changer dans Supabase.
- **Une saison** : 93 filles × 2 extraits par semaine × 30 semaines × 20 s ≈ **42 Go**.
- **Supabase Pro** comprend **100 Go** de stockage ; au-delà, environ 0,021 $ US par Go et par mois. Deux saisons
  tiennent dans le forfait ; à la troisième, quelques dizaines de sous par mois. On reste loin du plafond de JP
  (60 $ US par mois, le forfait Pro + Small coûte ~35 $ US).
- **La bande passante** reste faible : les familles ne voient que les vidéos d'étape, et l'interne regarde peu.
- Calcul dans le code : `seasonStorage` de `src/lib/clip-cutter.ts` (testé).

**Décidé par JP le 16 déc. 2026 :** on garde les extraits internes **2 saisons**, et les vidéos d'étape tant que la fille
est à l'académie, plus un an. Rien n'est encore effacé tout seul. Les meilleurs extraits servent aussi au marketing :
avant-après impressionnants, pubs, crochets variés.
**Règle pour le marketing (Loi 25) :** un extrait ne sort de l'interne que **sans visage** (pieds et ballon, comme le
studio avant-après), ou pour une fille dont `players.image_consent` est vrai. Il passe toujours par la file des reels
d'essai, avec la case d'autorisation cochée par JP.

## 4. Le flux, du terrain à la fiche

1. **Filmer** : la caméra 360 au centre du ball mastery (voir la règle de placement), aucun garçon.
2. **Exporter** : sur le Mac de JP, Insta360 Studio, le bloc de ball mastery en 360 MP4 H.264 4K.
3. **Ouvrir** : Coaching › Progression › Extraits des vidéos 360 (ou le portail du vidéaste) → « Ouvrir la vidéo ».
   Le fichier reste sur l'ordinateur ; le jour filmé est deviné d'après le fichier.
4. **Pour chaque fille** : la choisir dans la liste (sa photo s'affiche), la toucher dans l'image (le cadre se place),
   ajuster la taille du cadre, « Début ici » puis « Fin ici », le geste (les gestes signature sont proposés), les
   touches en 30 s si on les compte.
5. **Couper** : « Couper et ranger dans sa fiche ». L'extrait s'enregistre en temps réel ; on garde le doigt (ou la
   souris) sur la fille, le cadre la suit en douceur. L'envoi reprend tout seul si le réseau coupe.
6. **Rangé** : l'extrait arrive dans sa fiche vidéo (admin et portail), avec la note « Extrait de « fichier », de 1:15 à
   1:35 ». Il apparaît dans la demande de vidéos du jour s'il est du même jour, et compte pour la semaine du cycle
   avant-après.
7. **Ce que la famille voit** : rien de plus, tant qu'on ne choisit pas une étape (début, mi-saison, fin) dans la fiche.
   Une vidéo d'étape va dans Progression de l'espace famille, avec son avant / après.

## 5. Ce qui est fait et ce qui attend

| Date | Étape | Qui |
|---|---|---|
| **16 déc. 2026, fait** | Écran Extraits des vidéos 360 (admin + portail du vidéaste), règles et tests (`clip-cutter.ts`) | Claude |
| Entre le 21 et le 31 déc. 2026 | Pendant un tournage des Fêtes au Club des Recrues (sans filles) : JP filme 2 minutes de ball mastery en 360, exporte en H.264 4K, coupe un extrait de lui-même. Vérifie les réglages d'export et la netteté | JP (30 min) |
| Semaine du 4 janv. 2027 | 1er vrai essai sur un groupe (c'est aussi la prise « semaine 0 » de l'avant-après, du 4 au 9 janv.) : caméra au centre, cônes numérotés, un extrait par fille. Mesurer les minutes par fille et la netteté | Vidéaste + JP |
| Après le 1er mars 2027 (après la contrainte n°1) | **Carte des cônes** : le vidéaste note qui est sur quel cône, le site coupe toutes les filles d'un coup ; colonne pour relier les extraits d'une même vidéo d'origine | Claude |
| Mars 2027 | Les données : courbe des touches en 30 s de chaque fille, geste par geste, dans son dossier ; comparaison côte à côte de deux extraits | Claude |
| Avril-mai 2027, seulement si suivre du doigt est trop lent | Suivi automatique de la silhouette après un toucher, dans le navigateur, sans reconnaissance | Claude |
| Saison 2027-2028 au plus tôt | Reconnaissance faciale : **déconseillée** ; voir la section 6 si JP la veut quand même | JP décide |

## 6. Si JP veut la reconnaissance faciale plus tard

Ce qu'il faudrait, au minimum, avant la première image (à valider avec un avocat ou la CAI) :

1. **Évaluation des facteurs relatifs à la vie privée** écrite (pourquoi, quelles données, qui y a accès, combien de
   temps, quels risques, quel fournisseur, où sont les serveurs).
2. **Consentement exprès, à part, de chaque parent** (formulaire séparé de l'inscription, facultatif, retirable en tout
   temps), et une façon de faire sans reconnaissance pour les filles sans consentement, sans aucune pénalité.
3. **Déclaration de la banque biométrique à la CAI**, au moins 60 jours avant la mise en service.
4. **Minimisation** : seulement les filles consentantes, « empreintes » de visage effacées à la fin de chaque saison
   et dès le retrait du consentement ; jamais pour un autre usage (ni marketing, ni publication).
5. **Traitement au Québec ou sur nos appareils** (sinon, évaluation de la communication hors Québec), journal des accès,
   responsable de la protection des renseignements personnels nommé (JP par défaut).
6. **Annonce** dans la politique de confidentialité et à l'inscription (technologie qui permet d'identifier).

Compte réaliste : 2 à 3 mois entre la décision et la mise en service, pour gagner quelques minutes par semaine que la
carte des cônes donne déjà sans biométrie.

## Fichiers

- `src/lib/clip-cutter.ts` (pur : cadre qui suit la fille `followRect`, `smoothToward`, `pointInVideo`, `clipRange`,
  `clipNote`, `sourceProblem`, `seasonStorage`) et `src/lib/clip-cutter.test.ts`
- `src/components/clip-cutter.tsx` (l'écran : ouvrir, toucher, couper, envoyer ; canvas + MediaRecorder comme le studio
  avant-après)
- Pages : `src/app/(admin)/admin/coaching/progression-video/extraits/page.tsx`,
  `src/app/(coach)/entraineur/videos-joueuses/extraits/page.tsx`
- Envoi : `uploadOne` de `src/components/progress-video-requests.tsx` (note, geste et touches passent maintenant avec
  la vidéo), routes existantes `api/admin/coaching/progression-video` et `api/coach/progression-video`
