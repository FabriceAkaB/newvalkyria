// Références pour le Valkyria Wing en 6 vues : devant d'origine sans Nike, lettrage et contours, short. node refs.mjs <dossier>
import { createRequire } from "node:module"; const R="/Users/jean-paulaka/Downloads/code/newvalkyria/"; const sharp=createRequire(R)("sharp"); const {rune}=await import(R+"src/lib/valkyria-rune.ts"); const D=process.argv[2];
// 1. le devant seul : on coupe le titre du bas et le voisin de droite
await sharp("valkyria-wing-sans-nike.png").extract({left:20,top:0,width:850,height:1140}).png().toFile(D+"/1-aile-devant.png");
// 2. le dos, les contours et le short de la photo 2, sans rien changer
await sharp(R+"docs/marketing/chandail-2027/mannequin/1-chandail-sans-logo.jpg").jpeg({quality:95}).toFile(D+"/2-lettrage-contours-short.jpg");
// 3. le lettrage officiel, net, en violet foncé (couleur à utiliser sur le blanc)
const c="#3b2468";await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1300"><rect width="1200" height="1300" fill="#fff"/>${rune("LÉA",{x:600,y:170,size:210,color:c,tracking:2.6,anchor:"middle"})}${rune("10",{x:600,y:510,size:600,color:c,tracking:2.6,anchor:"middle"})}</svg>`)).png().toFile(D+"/3-lettrage-violet.png");
const a=[];for(const f of ["1-aile-devant.png","2-lettrage-contours-short.jpg","3-lettrage-violet.png"])a.push(await sharp(D+"/"+f).resize({height:700}).toBuffer());let x=0;const k=[];for(const b of a){k.push({input:b,left:x,top:0});x+=(await sharp(b).metadata()).width+12}await sharp({create:{width:x,height:700,channels:3,background:"#888"}}).composite(k).png().toFile("ee.png");
