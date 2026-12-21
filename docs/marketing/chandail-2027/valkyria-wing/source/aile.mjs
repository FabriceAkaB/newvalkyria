// Chandail de la prochaine saison : « Valkyria Wing » (blanc, aile lavande au trait) sur notre gabarit,
// contours lavande, short et lettrage de New Valkyria. node aile.mjs
import { createRequire } from "node:module"; const R="/Users/jean-paulaka/Downloads/code/newvalkyria/"; const sharp=createRequire(R)("sharp"); const M=R+"docs/marketing/";
const K=2,h=(x,y,s)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,1274126177)|0;n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296};
const sm=(a,b,t)=>{t=Math.max(0,Math.min(1,(t-a)/(b-a)));return t*t*(3-2*t)};
const src=await sharp(M+"chandail-2027/9-base-propre.png").removeAlpha().resize(992*K,1200*K,{kernel:"lanczos3"}).raw().toBuffer({resolveWithObject:true});const W=src.info.width,H=src.info.height,o=Buffer.from(src.data);
const shade=await sharp(M+"chandail-2027/9-base-propre.png").removeAlpha().greyscale().resize(W,H).blur(5).toColourspace("b-w").raw().toBuffer();
const Z=async(d,bl=1.5)=>sharp(Buffer.from(`<svg width="${W}" height="${H}"><g transform="scale(${K})"><path d="${d}" fill="#fff"/></g></svg>`)).blur(bl).extractChannel(3).raw().toBuffer();
const FD="M30 441 L36 430 L125 325 L200 290 L222 330 L272 385 L330 330 L350 290 L430 324 L515 430 L520 438 L436 498 L428 506 L420 580 L414 648 L424 652 L446 802 L432 809 L350 814 L270 816 L190 814 L108 807 L94 800 L117 655 L129 652 L123 580 L118 506 L110 498 Z";
const F=await Z(FD),B=await Z("M462 326 L474 304 L551 202 L624 172 L648 196 L712 226 L782 196 L806 172 L880 194 L964 294 L978 330 L880 392 L872 398 L870 500 L896 668 L872 674 L712 678 L545 675 L520 668 L548 500 L545 396 L542 388 Z",6);
const VIOLET=[59,36,104];const NECK=await Z("M206 296 L344 296 L330 330 L272 380 L222 330 Z M626 182 L802 182 L782 198 L712 224 L648 198 Z");
// 1. tissu noir -> blanc (plis gardés), lettrage blanc du dos -> violet foncé ; contours lavande intacts
for(let i=0;i<W*H;i++){const m=Math.max(F[i],B[i]>40?255:0,NECK[i])/255;if(!m)continue;const r=src.data[i*3],g=src.data[i*3+1],b=src.data[i*3+2],l=(r+g+b)/3,sat=Math.max(r,g,b)-Math.min(r,g,b);
 const lav=sat>18&&b>r+6&&l>80;if(lav)continue;const px=(i%W)/K,py=Math.floor(i/W)/K,numZone=px>600&&px<820&&py>240&&py<480;const isNum=numZone&&B[i]>250&&l>=100&&sat<28;if(l>=100&&!isNum)continue;if(!isNum&&(r-b>8||l>88))continue;const fold=(shade[i]-16)*.55;const inside=NECK[i]>128?-22:0;const white=[244+fold+inside,243+fold+inside,248+fold+inside].map(v=>Math.max(200,Math.min(253,v)));
 let c=white;if(isNum||(numZone&&B[i]>250&&l>60&&sat<28)){const k=sm(120,215,l);c=white.map((v,j)=>v*(1-k)+VIOLET[j]*k)}
 const a=m*(lav?0:1);for(let j=0;j<3;j++)o[i*3+j]=Math.round(o[i*3+j]*(1-a)+c[j]*a)}
// 2. l'aile : plumes au trait qui partent du bas à gauche et montent en éventail vers l'épaule droite
const P=(x,y)=>`${(x*K).toFixed(1)} ${(y*K).toFixed(1)}`;let svg="";const feather=(x0,y0,ang,L,w,bend,op)=>{const dx=Math.cos(ang),dy=Math.sin(ang),nx=-dy,ny=dx;const x1=x0+dx*L,y1=y0+dy*L,cx=x0+dx*L*.5+nx*L*bend,cy=y0+dy*L*.5+ny*L*bend;
 const pt=(t,s)=>{const u=1-t;const bx=u*u*x0+2*u*t*cx+t*t*x1,by=u*u*y0+2*u*t*cy+t*t*y1;const prof=Math.min(1,Math.pow(t,.55)*1.12)*(t<.82?1:Math.sqrt(Math.max(0,1-((t-.82)/.18)**2)));return[bx+nx*s*w*prof,by+ny*s*w*prof]};
 const side=s=>Array.from({length:21},(_,k)=>pt(k/20,s));const L1=side(1.15),R1=side(-.85).reverse();
 svg+=`<path d="M${[...L1,...R1].map(p=>P(...p)).join(" L")} Z" fill="#b9a3e3" fill-opacity="${.05*op}" stroke="#8a6cc8" stroke-opacity="${.85*op}" stroke-width="${1.0*K}" stroke-linejoin="round"/>`;
 svg+=`<path d="M${P(x0,y0)} Q${P(cx,cy)} ${P(x1,y1)}" fill="none" stroke="#7c5cc0" stroke-opacity="${.8*op}" stroke-width="${1.05*K}"/>`;
 for(let k=1;k<5;k++){const t=.15+k*.17;for(const s of [1.15,-.85]){const a=pt(t,0),b=pt(Math.min(.98,t+.09),s*.92);if(h(k,Math.round(x0*10),s>0?1:2)<.45)continue;svg+=`<path d="M${P(...a)} L${P(...b)}" stroke="#8a6cc8" stroke-opacity="${.5*op}" stroke-width="${.7*K}"/>`}}};
// plumes accrochées le long de l'os de l'aile (arc qui descend de l'épaule droite), qui pendent vers le bas à gauche
const arm=t=>{const u=1-t;return[u*u*445+2*u*t*360+t*t*215,u*u*318+2*u*t*360+t*t*505]};
const N=14;for(let r=1;r>=0;r--)for(let i=0;i<N;i++){const t=i/(N-1);const[bx,by]=arm(t);const ang=(112+t*26+(h(i,r,5)-.5)*5)*Math.PI/180;
 const reach=(800-by)/Math.sin(ang)*(.88+.14*h(i,r,9));const L=r===0?reach:reach*.42;const w=r===0?20+8*t:17;
 feather(bx,by,ang,L,w,(h(i,r,3)-.5)*.06,r===0?1:.85)}
svg="";const wing=await sharp(Buffer.from(`<svg width="${W}" height="${H}"><defs><clipPath id="c"><path transform="scale(${K})" d="${FD}"/></clipPath></defs><g clip-path="url(#c)">${svg}</g></svg>`)).png().toBuffer();
// on garde l'aile seulement sur le tissu (pas sur le col ni les bandes lavande)
const wr=await sharp(wing).raw().toBuffer();for(let i=0;i<W*H;i++){const r=src.data[i*3],g=src.data[i*3+1],b=src.data[i*3+2],l=(r+g+b)/3,sat=Math.max(r,g,b)-Math.min(r,g,b);if(sat>22&&b>r&&l>95)wr[i*4+3]=0}
const wingP=await sharp(wr,{raw:{width:W,height:H,channels:4}}).png().toBuffer();
// 3. logos : blancs -> violet foncé pour le tissu blanc
const tint=async(f,w,rot,col)=>{const {data,info}=await sharp(f).resize({width:w*K}).ensureAlpha().raw().toBuffer({resolveWithObject:true});if(col)for(let i=0;i<data.length;i+=4){const l=(data[i]+data[i+1]+data[i+2])/3;data[i+3]=data[i+3]*sm(90,200,l);data[i]=col[0];data[i+1]=col[1];data[i+2]=col[2]}return sharp(await sharp(data,{raw:info}).png().toBuffer()).rotate(rot,{background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer({resolveWithObject:true})};
const at=(b,x,y)=>({input:b.data,left:Math.round(x*K-b.info.width/2),top:Math.round(y*K-b.info.height/2)});
const crest=at(await tint(M+"ecusson-new-valkyria.png",47,2),352,424);
const sponsors=[at(await tint(M+"commanditaires/giard-cpa-blanc.png",176,0,VIOLET),270,506),at(await tint(M+"commanditaires/anoble-blanc.png",50,34,VIOLET),84,428),at(await tint(M+"commanditaires/cabane-damours.png",50,-36),462,426)];
const base=await sharp(o,{raw:{width:W,height:H,channels:3}}).composite([{input:wingP}]).png().toBuffer();
await sharp(base).jpeg({quality:96}).toFile("fin/gabarit-blanc.jpg");await sharp(base).composite([crest]).jpeg({quality:95}).toFile("fin/aile-sans-commanditaire.jpg");
await sharp(base).composite([crest,...sponsors]).jpeg({quality:95}).toFile("fin/aile-avec-commanditaires.jpg");
const a=[];for(const k of ["sans-commanditaire","avec-commanditaires"])a.push(await sharp(`fin/aile-${k}.jpg`).extract({left:0,top:240,width:1984,height:1860}).resize({width:1000}).toBuffer());await sharp({create:{width:2012,height:938,channels:3,background:"#000"}}).composite(a.map((input,i)=>({input,left:i*1012,top:0}))).png().toFile("dd.png");
