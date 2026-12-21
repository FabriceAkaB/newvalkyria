# Le chandail 2027 porté par un mannequin en action

Un mannequin **sans visage**, jamais une joueuse ni une vraie personne.

## Images à joindre
- `1-chandail-sans-logo.jpg` : **la référence principale**. Le chandail sans les logos, pour que l'outil ne les déforme pas.
- `3-devant-seul.png` : seulement si l'outil change le devant.

Ne joins pas `2-chandail-avec-logos.jpg` : les outils d'images déforment toujours les logos. Une fois l'image choisie, renvoie-la à Claude, qui posera les vrais logos (écusson, Giard CPA, ANOBLE, Cabane à sucre) et le nom avec le lettrage de l'académie.

---

## Midjourney

Joins `1-chandail-sans-logo.jpg` comme référence d'objet (« Omni Reference »), puis colle :

```
dynamic action photo of a faceless matte white sports mannequin sprinting with a soccer ball at its feet, wearing the exact soccer kit from the reference: black jersey with dark violet storm clouds, a shadowy valkyrie on horseback in the lower front, a thin lavender lightning bolt starting from her spear, lavender V collar, lavender sleeve cuffs and lavender side panels, black shorts with lavender geometric side stripes, white socks, mannequin has a smooth head with no face and no hair, indoor artificial turf at night, purple storm light and faint lightning in the background, low angle, motion blur on the turf, sharp kit, cinematic sports campaign, Nike and Adidas kit launch style --ar 4:5 --style raw --ow 300 --v 7
```

Pour le dos, change le début :

```
dynamic action photo seen from behind of a faceless matte white sports mannequin running away from the camera, wearing the exact soccer kit from the reference, white number 10 on the back with a thin lavender lightning bolt under it, ...
```

Si le chandail ne ressemble pas assez, monte `--ow 300` à `--ow 500`.

---

## ChatGPT (images)

Joins `1-chandail-sans-logo.jpg` et écris :

> Crée une photo d'action, format portrait 4:5. Un mannequin de sport blanc mat, **sans visage et sans cheveux** (tête lisse, comme un mannequin de boutique), court à pleine vitesse avec un ballon de soccer au pied, sur un terrain synthétique intérieur, la nuit. Il porte **exactement** l'uniforme de l'image jointe : chandail noir aux nuages violets, silhouette de valkyrie à cheval en bas du devant, éclair lavande fin qui part de sa lance, col en V lavande, bandes lavande aux manches et sur les côtés, short noir aux bandes lavande, bas blancs. Ne change ni les couleurs ni le motif. **N'ajoute aucun logo, aucun texte ni aucun numéro sur le devant.** Lumière d'orage violette derrière, éclairs discrets au loin, angle bas, style campagne de lancement d'un grand club.

---

## Après
Choisis l'image qui te plaît et envoie-la à Claude : les vrais logos y seront posés, sans rien changer d'autre.
