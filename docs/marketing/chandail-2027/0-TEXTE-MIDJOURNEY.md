# Créer le chandail dans Midjourney

Midjourney dessine le **chandail vide**. Il déforme les logos, les lettres et les numéros : on les pose après, avec les vrais fichiers. Ne joins donc PAS les images 1 à 5.

## Le plus simple pour commencer
Glisse `7-ambiance-midjourney.png` (nos couleurs et notre motif, sans texte ni logo) dans **Style Reference**, ajoute une inspiration si tu veux, et colle la direction 2.

## Les réglages
- Glisse 1 ou 2 inspirations dans la case **Style Reference** (référence de style), pas dans Image Prompt : on prend l'énergie, pas le chandail lui-même.
- `--sw` = force de l'inspiration : 50 léger, 100 normal, 250 fort. Trop haut, il copie.
- Lance les trois textes avec les mêmes inspirations, puis compare.

## Direction 1 : Les Ailes
```
Original women's soccer jersey design, front and back views side by side, flat lay, no person. Midnight black base, large abstract feather blades sweeping from the ribs up toward the shoulders in deep royal violet and soft lavender, sharp straight cuts like carved wood, the chest center and the whole back kept calm and plain. Lavender V collar and thin lavender cuffs, technical knit fabric, visible seams. Completely blank jersey: no logo, no crest, no text, no numbers. Dark grey studio background, soft even light, premium sportswear catalog photo --ar 3:2 --s 150 --sw 100
```

## Direction 2 : Les Runes
```
Original women's soccer jersey design, front and back views side by side, flat lay, no person. Midnight black base with a tone-on-tone pattern of angular straight lines and elongated diamonds inspired by carved Nordic stones, fading into bold lavender geometric panels along the sides only, the chest center and the whole back kept calm and plain. Deep violet and lavender collar, technical knit fabric, visible seams. Completely blank jersey: no logo, no crest, no text, no letters, no numbers. Dark grey studio background, soft even light, premium sportswear catalog photo --ar 3:2 --s 150 --sw 100
```

## Direction 3 : L'Aurore
```
Original women's soccer jersey design, front and back views side by side, flat lay, no person. Midnight black base crossed by northern lights rendered as torn vertical brush streaks in electric violet, lavender and a touch of white, strong and energetic at the hem and sides, dissolving into plain black on the chest center and the whole back. Clean black collar with a fine lavender line, technical knit fabric, visible seams. Completely blank jersey: no logo, no crest, no text, no numbers. Dark grey studio background, soft even light, premium sportswear catalog photo --ar 3:2 --s 150 --sw 100
```

## Si ça sort mal
- **Un faux logo apparaît :** ajoute à la fin `--no logo, text, numbers, crest, letters`.
- **Trop chargé :** remplace `--s 150` par `--s 50`, ou ajoute « minimal pattern ».
- **Ça ressemble trop à ton inspiration :** baisse `--sw` à 50.
- **Pas assez de ton inspiration :** monte `--sw` à 250.
- **Une image te plaît presque :** utilise les variations subtiles (Vary Subtle), pas un nouveau texte.

## La version d'été, blanche
Dans le texte choisi, remplace « Midnight black base » par « Pure white base », « plain black » par « plain white » et « Clean black collar » par « Clean violet collar ».

## Après
Envoie l'image choisie à Claude, dans la meilleure qualité (Upscale). Il pose dessus l'écusson, les 3 commanditaires, « LÉA » et « 10 » avec les vrais fichiers, sans rien redessiner.

Les images d'un abonnement de base sont visibles par les autres membres de Midjourney : n'y mets ni photo de joueuse, ni logo de commanditaire.
