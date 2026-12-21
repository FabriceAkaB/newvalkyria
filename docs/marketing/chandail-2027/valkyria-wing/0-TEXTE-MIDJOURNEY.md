# Valkyria Wing dans Midjourney : garder la même aile, au même endroit

**Pourquoi Midjourney déplace l'aile :** une image jointe à un texte lui sert d'inspiration, pas de modèle. Il redessine tout.
**La solution :** ne jamais lui demander de placer l'aile. Soit il retouche une image déjà bien placée (Retexture), soit il fabrique seulement l'aile, que Claude place ensuite.

## Méthode 1 (la meilleure) : Retexture, tout reste à sa place
1. midjourney.com > **Edit** > dépose `valkyria-wing-a-retexturer.jpg` (dans tes Téléchargements).
2. Choisis **Retexture** (pas « Erase », pas une nouvelle image).
3. Colle :
```
product photo of a white soccer kit flat lay, front jersey, back jersey and black shorts, a delicate lavender line-art angel wing printed on the front jersey, thin crisp precise lavender outlines with fine feather details, keep every shape, position and color exactly as in the image, clean white fabric with soft natural folds, lavender collar, lavender cuffs and lavender side panels, dark violet name and number on the back, black shorts with lavender stripes, sharp high resolution, soft studio lighting --style raw --v 7
```
4. Garde la version la plus fidèle, puis **Upscale (Subtle)**, et envoie-la à Claude.

## Méthode 2 : seulement l'aile, en grand
1. **Edit** > dépose `valkyria-aile-seule.png` > **Upscale (Subtle)** deux fois.
2. Si c'est encore flou : nouvelle image avec `valkyria-aile-seule.png` comme **image prompt**, et colle :
```
single angel wing drawn in thin lavender ink lines on a pure white background, exactly the same wing shape, the same feathers and the same orientation as the reference image, long feathers fanning down to the lower left, clean vector-like line art, crisp edges, high resolution, flat, no shading, no background, no text --iw 3 --style raw --ar 2:3 --v 7
```
3. Envoie l'aile à Claude : elle sera posée exactement comme sur l'original, au devant, et reprise au dos (recto verso).

## Recto verso et logos (Claude s'en occupe, pas Midjourney)
Le plan `valkyria-plan-zones-logos.png` montre les zones gardées libres : commanditaire au centre de la poitrine,
un logo sur chaque épaule (manches), l'écusson sur le cœur, le nom et le numéro au dos. L'aile passe autour, jamais dessous.
Ne mets jamais de logo dans Midjourney : il les déforme. Claude pose les vrais fichiers à la fin.
