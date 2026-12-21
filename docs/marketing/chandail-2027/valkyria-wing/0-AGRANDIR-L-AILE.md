# Valkyria Wing : agrandir l'image d'origine sans changer le dessin

La seule image du Valkyria Wing est une capture d'environ 200 pixels de large. Agrandie, l'aile devient floue.
Il faut d'abord l'agrandir avec un outil qui **garde le dessin tel quel**.

## Dans Midjourney (le plus simple)
1. Ouvre **midjourney.com**, puis **Edit** (ou « Editor »).
2. Dépose l'image `valkyria-wing-sans-nike.png` de ce dossier.
3. Clique **Upscale**, puis choisis **Subtle** (jamais « Creative » : il changerait le dessin).
4. Refais **Upscale (Subtle)** une deuxième fois sur le résultat.
5. Télécharge l'image et envoie-la à Claude.

## Sinon
N'importe quel agrandisseur « fidèle » convient (Topaz Gigapixel, Upscayl gratuit, ou ChatGPT avec la consigne « agrandis cette image 4 fois sans rien changer au dessin »).

## Ensuite
Claude pose l'aile agrandie sur le gabarit commun (devant et dos du même chandail blanc), avec notre écusson, nos contours lavande, notre lettrage au dos et notre short.

## Si l'Upscale ne suffit pas : refaire l'image nette avec le même dessin
Dans Midjourney, dépose `valkyria-wing-sans-nike.png` comme **image prompt** (pas en « style »), puis colle :

```
flat product photo of a white short sleeve soccer jersey, front view, centered, on a plain light grey background, a large delicate lavender line-art angel wing printed on the front, the wing starts at the right shoulder and its long feathers fan down to the bottom left hem, thin precise lavender outlines with fine feather details, exactly the same wing drawing as the reference image, lavender V-neck collar, lavender sleeve cuffs, clean white fabric, no logo, no crest, no brand, no text, no numbers, sharp high resolution textile print, studio lighting --iw 3 --style raw --ar 3:4 --v 7
```

Choisis la version la plus fidèle, puis **Upscale (Subtle)**. Pas de logo : Claude pose notre écusson ensuite.
