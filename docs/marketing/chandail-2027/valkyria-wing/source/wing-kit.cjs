// Valkyria Wing (prochaine saison) : devant de l'image d'origine (aile intacte, sans Nike), notre écusson, nos contours
// lavande, dos avec notre lettrage et notre short. node wing-kit.cjs
const R="/Users/jean-paulaka/Downloads/code/newvalkyria/",sharp=require(R+"node_modules/sharp"),M=R+"docs/marketing/";
const sm=(a,b,t)=>{t=Math.max(0,Math.min(1,(t-a)/(b-a)));return t*t*(3-2*t)};
(async()=>{const {data:d,info}=await sharp("valkyria-wing-sans-nike.png").removeAlpha().raw().toBuffer({resolveWithObject:true});const W=info.width,H=info.height;const o=Buffer.alloc(W*H*4);
const LAV=[201,187,233];
for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,r=d[i*3],g=d[i*3+1],b=d[i*3+2],l=(r+g+b)/3,sat=Math.max(r,g,b)-Math.min(r,g,b);let c=[r,g,b];
 // col et bords de manches : violet foncé -> notre lavande (ombres gardées) ; l'aile (violet clair) n'est pas touchée
 const zone=(y<125&&x>300&&x<610)||(y>320&&y<445&&(x<215||x>700));let pur=false;if(zone&&b>r+10&&sat>22&&l<205){pur=true;const k=Math.min(1.1,.55+l/230);c=LAV.map(v=>Math.min(255,v*k))}
 // ancien écusson et étoiles -> tissu blanc
 const crest=((x-598)/86)**2+((y-292)/100)**2<1||(y>186&&y<248&&x>530&&x<672)||(y>336&&y<396&&x>508&&x<692);if(crest)c=[243,242,247];else if(!pur&&!(sat>22&&b>r+10))c=c.map(v=>Math.min(250,v*1.14));else if(!pur)c=c.map(v=>Math.min(250,v*1.06))
 for(let j=0;j<3;j++)o[i*4+j]=c[j];o[i*4+3]=crest?255:Math.round(255*sm(20,48,l))}
// zone effacée : teinte du tissu interpolée entre ses bords gauche et droit (pixel le plus clair autour, pour éviter l'aile)
const isC=(x,y)=>((x-598)/86)**2+((y-292)/100)**2<1||(y>186&&y<248&&x>530&&x<672)||(y>336&&y<396&&x>508&&x<692);
const fab=(x,y)=>{let best=null,bl=-1;for(let dy=-8;dy<=8;dy+=4)for(let dx=-6;dx<=6;dx+=3){const i=((y+dy)*W+x+dx)*4,l=o[i]+o[i+1]+o[i+2];if(l>bl){bl=l;best=[o[i],o[i+1],o[i+2]]}}return best};
for(let y=180;y<402;y++){let xs=[];for(let x=495;x<705;x++)if(isC(x,y))xs.push(x);if(!xs.length)continue;const xa=xs[0]-10,xb=xs[xs.length-1]+10,A=fab(xa,y),Bc=fab(xb,y);for(const x of xs){const f=(x-xa)/(xb-xa),i=(y*W+x)*4;for(let c=0;c<3;c++)o[i+c]=Math.round(A[c]*(1-f)+Bc[c]*f+(Math.random()-.5)*1.5)}}
const fr=await sharp(o,{raw:{width:W,height:H,channels:4}}).png().toBuffer();
const crest=await sharp(M+"ecusson-new-valkyria.png").resize({width:150}).png().toBuffer();
const withCrest=await sharp(fr).composite([{input:crest,left:598-75,top:292-92}]).png().toBuffer();const front=await sharp(withCrest).extract({left:30,top:15,width:850,height:1125}).resize({width:1040}).png().toBuffer();
// toile : dos et short du gabarit blanc, le devant effacé par le fond
const base=await sharp("fin/aile-sans-commanditaire.jpg").removeAlpha().raw().toBuffer({resolveWithObject:true});const BW=base.info.width,BH=base.info.height,b=base.data;
const Bm=await sharp(Buffer.from(`<svg width="${BW}" height="${BH}"><g transform="scale(2)"><path d="M466 324 L478 306 L553 206 L624 176 L648 198 L712 228 L782 198 L804 176 L866 206 L950 310 L959 324 L874 386 L868 394 L866 500 L892 667 L870 671 L712 675 L545 672 L524 667 L552 500 L549 394 L546 386 Z" fill="#fff"/></g></svg>`)).blur(3).extractChannel(3).raw().toBuffer();
for(let x=0;x<1070;x++){const t=[b[(380*BW+x)*3],b[(380*BW+x)*3+1],b[(380*BW+x)*3+2]],u=[b[(2300*BW+x)*3],b[(2300*BW+x)*3+1],b[(2300*BW+x)*3+2]];for(let y=400;y<2280;y++){const j=y*BW+x;if(x>=925&&(Bm[j]>8||(y>1360&&x>990)))continue;const f=(y-380)/(2300-380);for(let c=0;c<3;c++)b[j*3+c]=Math.round(t[c]*(1-f)+u[c]*f)}}
await sharp(front).toFile("front-dbg.png");const fm=await sharp(front).metadata();const sh=await sharp(front).extractChannel(3).blur(26).toColourspace("b-w").toBuffer();const shadow=await sharp({create:{width:fm.width,height:fm.height,channels:3,background:"#2a2520"}}).joinChannel(await sharp(sh).linear(.55,0).toBuffer()).png().toBuffer();
await sharp(b,{raw:{width:BW,height:BH,channels:3}}).composite([{input:shadow,left:-30+22,top:520+30},{input:front,left:-30,top:520}]).jpeg({quality:95}).toFile("fin/valkyria-wing-ensemble.jpg");
await sharp("fin/valkyria-wing-ensemble.jpg").resize({width:1200}).toFile("v1.jpg")})()
