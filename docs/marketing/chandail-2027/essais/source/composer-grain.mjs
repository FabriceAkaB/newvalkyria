// Chandail 2027, retouches « wow » : cavalière en fines lignes lavande dans le dos, logos tout blancs, phrase du col.
import { createRequire } from "node:module"; const R="/Users/jean-paulaka/Downloads/code/newvalkyria/"; const sharp=createRequire(R)("sharp"); const {rune}=await import(R+"src/lib/valkyria-rune.ts"); const M=R+"docs/marketing/";
const h=(x,y,s)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,1274126177)|0;n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296};
const no=(x,y,s)=>{const a=Math.floor(x),b=Math.floor(y);let u=x-a,v=y-b;u=u*u*(3-2*u);v=v*v*(3-2*v);return(h(a,b,s)*(1-u)+h(a+1,b,s)*u)*(1-v)+(h(a,b+1,s)*(1-u)+h(a+1,b+1,s)*u)*v};
const fb=(x,y,s,o)=>{let t=0,a=.5,n=0;for(let i=0;i<o;i++){t+=a*no(x,y,s+i);n+=a;a*=.53;const X=x*1.62-y*1.18;y=x*1.18+y*1.62;x=X}return t/n};
const sm=(a,b,t)=>{t=Math.max(0,Math.min(1,(t-a)/(b-a)));return t*t*(3-2*t)};
const {data:o,info:{width:W,height:H}}=await sharp("fin/ambiance-noire-sans-logo.jpg").removeAlpha().raw().toBuffer({resolveWithObject:true});
const zone=await sharp(Buffer.from(`<svg width="${W}" height="${H}"><path d="M1150 560 L1210 500 L1640 500 L1712 560 L1716 960 L1750 1300 L1100 1300 L1130 960 Z" fill="#fff"/></svg>`)).blur(16).extractChannel(3).raw().toBuffer();
const S=[[0,[5,11,4]],[.42,[7,11,7]],[.72,[20,17,27]],[1,[39,32,56]]];
for(let Y=480;Y<1325;Y++)for(let X=1080;X<1770;X++){const i=Y*W+X,l=(o[i*3]+o[i*3+1]+o[i*3+2])/3,a=zone[i]/255*(1-sm(48,74,l));if(a<=0)continue;const x=X/2+400,y=Y/2;const wx=fb(x*.012+3,y*.012,71,3)*34,wy=fb(x*.012,y*.012+7,83,3)*34;let v=Math.max(0,Math.min(1,(fb((x+wx)*.0125+4,(y+wy)*.0165+2,64,3)*.8+fb((x+wx)*.045,(y+wy)*.05,77,4)*.32-.565)/.2));v=v*v*(3-2*v)*.95;let q=1;while(v>S[q][0])q++;const z=(v-S[q-1][0])/(S[q][0]-S[q-1][0]),g=(h(X>>1,Y>>1,3)-.5)*2.4;for(let c=0;c<3;c++)o[i*3+c]=Math.max(0,o[i*3+c]*(1-a)+(S[q-1][1][c]+(S[q][1][c]-S[q-1][1][c])*z+g)*a)}
const raw={raw:{width:W,height:H,channels:3}};
const teinte=async(f,height,[r,g,b],op,gain)=>{const {data,info}=await sharp(f).resize({height,kernel:"lanczos3"}).ensureAlpha().raw().toBuffer({resolveWithObject:true});for(let i=0;i<data.length;i+=4){data[i]=r;data[i+1]=g;data[i+2]=b;data[i+3]=Math.min(255,data[i+3]*gain)*op}return{png:await sharp(data,{raw:{width:info.width,height:info.height,channels:4}}).png().toBuffer(),w:info.width,h:info.height}};
const logo=async(f,w,rot)=>sharp(await sharp(f).resize({width:w*2}).png().toBuffer()).rotate(rot,{background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer({resolveWithObject:true}),at=(b,x,y)=>({input:b.data,left:Math.round(x*2-b.info.width/2),top:Math.round(y*2-b.info.height/2)});
// Cabane à sucre : le rond gris disparaît, le dessin devient blanc, un filet garde la forme ronde.
const c=await sharp(M+"commanditaires/cabane-damours.png").ensureAlpha().raw().toBuffer({resolveWithObject:true});const n=c.info.width;for(let i=0;i<n*c.info.height;i++){const d=c.data,k=i*4,l=(d[k]+d[k+1]+d[k+2])/3,x=i%n,y=Math.floor(i/n);const r=Math.hypot(x-n/2,y-c.info.height/2)/(n/2);d[k+3]=d[k+3]*sm(95,190,l)*(r<.93?1:0);d[k]=d[k+1]=d[k+2]=255}
const cab=await sharp(c.data,{raw:c.info}).composite([{input:Buffer.from(`<svg width="${n}" height="${n}"><circle cx="${n/2}" cy="${n/2}" r="${n/2-4}" fill="none" stroke="#fff" stroke-width="5"/></svg>`)}]).png().toBuffer();
const logos=[at(await logo(M+"commanditaires/giard-cpa-blanc.png",176,0),270,506),at(await logo(M+"commanditaires/anoble-blanc.png",50,34),84,428),at(await logo(cab,50,-36),462,426),at(await logo(M+"ecusson-new-valkyria.png",47,2),352,424)];
const col={input:Buffer.from(`<svg width="${W}" height="${H}">${rune("CELLE",{x:545,y:637,size:12.5,color:"#c3a9dc",tracking:5,anchor:"middle"})}${rune("QUI CHOISIT",{x:545,y:662,size:12.5,color:"#c3a9dc",tracking:5,anchor:"middle"})}</svg>`)};
const net=await sharp(o,raw).png().toBuffer();
// Masque : les lignes ne passent jamais par-dessus le nom et le numéro.
const derriere=async(p,left,top)=>{const {data,info}=await sharp(p.png).raw().toBuffer({resolveWithObject:true});for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){const j=((y+top)*W+x+left)*3,l=(o[j]+o[j+1]+o[j+2])/3;data[(y*info.width+x)*4+3]*=1-sm(50,80,l)}return{input:await sharp(data,{raw:{width:info.width,height:info.height,channels:4}}).png().toBuffer(),left,top}};
const L=[195,169,220];

// Orage : la cavalière à contre-jour remplit le devant, l'éclair passe derrière elle ; le dos prolonge la tempête.
const Z=async(d,b)=>sharp(Buffer.from(`<svg width="${W}" height="${H}"><g transform="scale(2)"><path d="${d}" fill="#fff"/></g></svg>`)).blur(b).extractChannel(3).raw().toBuffer();
const F=await Z("M126 330 L200 290 L222 330 L272 396 L330 330 L350 290 L430 326 L427 440 L427 506 L420 580 L405 655 L419 668 L432 805 L350 812 L190 812 L112 805 L128 668 L144 659 L131 580 L118 506 L122 440 Z",1.2);
const B=await Z("M572 214 L624 176 L648 198 L712 228 L782 198 L804 176 L858 214 L872 386 L866 500 L892 667 L870 671 L712 676 L545 672 L524 667 L552 500 L549 386 Z",1.2);
const sleeves=await Z("M30 441 L36 430 L125 325 L126 440 L118 506 L110 498 Z M430 324 L515 430 L520 438 L436 498 L427 506 L427 440 Z M466 324 L478 306 L553 206 L572 214 L549 394 L546 386 Z M858 214 L950 310 L959 324 L874 386 L868 394 Z",1.2);
const base=await sharp(R+"docs/marketing/chandail-2027/9-base-propre.png").removeAlpha().greyscale().resize({width:W}).blur(1).toColourspace("b-w").raw().toBuffer({resolveWithObject:true});

// Direction « Allemagne 2023 » dans nos couleurs : texture vaporisée, grain fin, du noir au lavande.
const T=[[0,[6,6,9]],[.3,[14,11,22]],[.5,[46,28,86]],[.68,[92,58,158]],[.84,[150,118,210]],[1,[214,200,240]]];
const g=await sharp("../art/arbo.jpg").resize({height:1300}).greyscale().normalise().blur(2).toColourspace("b-w").raw().toBuffer({resolveWithObject:true});const pw=g.info.width,pl=Math.round(560-pw*.5),pt=560;
for(const [nom,avec] of [["grain-commanditaires",1],["grain-sans",0]]){const q=Buffer.from(o);
for(let Y=340;Y<1640;Y++)for(let X=20;X<1940;X++){const i=Y*W+X;const zf=F[i]/255,zb=B[i]/255,zs=sleeves[i]/255;const m0=Math.max(zf,zb,zs);if(m0<=0)continue;const l=(q[i*3]+q[i*3+1]+q[i*3+2])/3,m=m0*(1-sm(58,92,l));if(m<=0)continue;
const front=zf>=zb||(zs>0&&X<1000);const cx=front?X:X-940+20,cy=front?Y:Y+150;
// grandes masses : diagonale claire du bas vers le haut, taches sombres organiques
const big=fb(cx*.0021+2,cy*.0026+5,301,5),mid=fb(cx*.0075+1,cy*.009,317,5),fine=fb(cx*.045,cy*.05,331,3),grain=.55*h(X>>1,Y>>1,7)+.45*h(X,Y,8),rid=1-Math.abs(2*fb(cx*.006+7,cy*.0045,349,4)-1);
let v=.36+.42*sm(0,1,(cy-480)/1200*.85+(cx-200)/900*.25)+.6*(big-.5)+.42*(mid-.5)-.22*sm(.72,.95,rid);
if(front){const x=X-pl,y=Y-pt;if(x>=0&&x<pw&&y>=0&&y<1300){const d=g.data[y*pw+x]/255;const ed=sm(0,.12,Math.min(x/pw,1-x/pw))*sm(0,.1,y/1300)*sm(0,.1,1-y/1300);v-=ed*.42*(1-sm(.15,.45,d))}}
if(zb>zf&&zb>zs)v-=.3*Math.exp(-(((X-1424)/230)**4+((Y-690)/300)**4));
if(front&&avec)v-=.42*Math.max(Math.exp(-(((X-540)/225)**4+((Y-1012)/75)**4)),Math.exp(-(((X-704)/80)**4+((Y-848)/90)**4)));
if(front&&!avec)v-=.3*Math.exp(-(((X-704)/80)**4+((Y-848)/90)**4));
if(zs&&!zf&&!zb)v-=.12;
// vaporisé : seuil bruité par le grain, plus de points vers le clair
let t=v+(fine-.5)*.5+(grain-.5)*.5;t=sm(.22,1,t);
let n=1;while(t>T[n][0])n++;const z=(t-T[n-1][0])/(T[n][0]-T[n-1][0]);const cl=Math.min(60,base.data[Math.min(i,base.data.length-1)]),sh=.78+cl/105;for(let c=0;c<3;c++)q[i*3+c]=Math.max(0,Math.min(255,q[i*3+c]*(1-m)+((T[n-1][1][c]+(T[n][1][c]-T[n-1][1][c])*z)*sh+cl*.05)*m))}
await sharp(q,raw).composite(avec?[col,...logos]:[col,logos[3]]).jpeg({quality:95}).toFile(`fin/${nom}.jpg`)}
const a=[];for(const k of ["grain-commanditaires","grain-sans"])a.push(await sharp(`fin/${k}.jpg`).extract({left:0,top:240,width:1984,height:1860}).resize({width:1000}).toBuffer());const hh=(await sharp(a[0]).metadata()).height;await sharp({create:{width:2012,height:hh,channels:3,background:"#000"}}).composite(a.map((input,i)=>({input,left:i*1012,top:0}))).png().toFile("dd.png");
await sharp("fin/grain-commanditaires.jpg").extract({left:180,top:600,width:760,height:1040}).resize({height:1100}).toFile("ee.png");