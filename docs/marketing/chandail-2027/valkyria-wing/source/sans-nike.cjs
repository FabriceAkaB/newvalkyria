// Valkyria Wing tel quel : seul le logo Nike est effacé (remplacé par le tissu blanc voisin). node sans-nike.cjs
const sharp=require("/Users/jean-paulaka/Downloads/code/newvalkyria/node_modules/sharp");
(async()=>{const S=4;const {data:d,info}=await sharp("wing-src.jpg").extract({left:0,top:20,width:225,height:300}).resize({width:225*S,kernel:"lanczos3"}).removeAlpha().raw().toBuffer({resolveWithObject:true});const W=info.width,H=info.height;
// zone du logo Nike (coordonnées de la capture × 4) : pixels foncés et neutres seulement
const x0=51*S,x1=100*S,y0=(79-20)*S,y1=(107-20)*S;const o=Buffer.from(d);
const row=(yy,x)=>{let s=[0,0,0];for(let dx=-6;dx<=6;dx++){const j=(yy*W+Math.min(W-1,Math.max(0,x+dx)))*3;for(let c=0;c<3;c++)s[c]+=d[j+c]/13}return s};
for(let y=y0-8;y<y1+8;y++)for(let x=x0-8;x<x1+8;x++){const i=(y*W+x)*3;const e=Math.min(1,Math.min(x-(x0-8),x1+8-x,y-(y0-8),y1+8-y)/8);const f=(y-y0)/(y1-y0),t=row(y0-10,x),b2=row(y1+10,x);for(let c=0;c<3;c++){const v=t[c]*(1-Math.max(0,Math.min(1,f)))+b2[c]*Math.max(0,Math.min(1,f));o[i+c]=Math.round(d[i+c]*(1-e)+v*e)}}
await sharp(o,{raw:info}).sharpen({sigma:1}).png().toFile("valkyria-wing-sans-nike.png");
const z=await sharp("valkyria-wing-sans-nike.png").extract({left:30*S,top:40*S,width:110*S,height:80*S}).toBuffer();await sharp(z).toFile("ee.png")})()
