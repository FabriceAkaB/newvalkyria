// Valkyria Wing (blanc) en 6 vues : écusson et commanditaires (vrais fichiers) posés selon l'angle de chaque vue. node wg6.cjs
const R="/Users/jean-paulaka/Downloads/code/newvalkyria/",sharp=require(R+"node_modules/sharp"),M=R+"docs/marketing/",K=2;
(async()=>{const base=await sharp("wg6.webp").removeAlpha().resize({width:1536*K,kernel:"lanczos3"}).raw().toBuffer({resolveWithObject:true});const W=base.info.width,H=base.info.height,o=base.data;
const shade=await sharp(o,{raw:base.info}).greyscale().blur(5).toColourspace("b-w").raw().toBuffer();
const sm=(a,b,t)=>{t=Math.max(0,Math.min(1,(t-a)/(b-a)));return t*t*(3-2*t)};
// Cabane à sucre : dessin blanc, filet rond (comme sur les autres essais)
const c=await sharp(M+"commanditaires/cabane-damours.png").ensureAlpha().raw().toBuffer({resolveWithObject:true}),n=c.info.width;for(let i=0;i<n*c.info.height;i++){const k=i*4,l=(c.data[k]+c.data[k+1]+c.data[k+2])/3,r=Math.hypot(i%n-n/2,((i/n)|0)-c.info.height/2)/(n/2);c.data[k+3]*=sm(95,190,l)*(r<.93?1:0);c.data[k]=c.data[k+1]=c.data[k+2]=255}
const cab=await sharp(c.data,{raw:c.info}).composite([{input:Buffer.from(`<svg width="${n}" height="${n}"><circle cx="${n/2}" cy="${n/2}" r="${n/2-5}" fill="none" stroke="#fff" stroke-width="6"/></svg>`)}]).png().toBuffer();
const F={giard:M+"commanditaires/giard-cpa-blanc.png",anoble:M+"commanditaires/anoble-blanc.png",cabane:cab,ecusson:M+"ecusson-new-valkyria.png"};
// [logo, x, y (centre), largeur, écrasement horizontal, inclinaison verticale, rotation]
const P=[["giard",322,143,126,1,0,0],["ecusson",384,97,31,1,0,2],["anoble",194,128,36,.85,0,16],["cabane",464,131,33,.85,0,-14],
["giard",752,146,126,.84,.05,0],["ecusson",818,103,31,.95,.05,3],["cabane",899,127,34,1,0,-10],["anoble",677,136,34,.4,0,8],
["cabane",1246,112,38,1,0,0],
["cabane",189,612,33,.6,0,18],["anoble",464,612,36,.6,0,-18],
["cabane",703,612,35,1,0,12],["anoble",905,622,34,.4,0,-8],
["anoble",1246,600,42,1,0,0]];
const VIO=[62,30,98];
const VIERGE=process.argv[2]==='vierge';for(const [f,x,y,w,sx,sh,rot] of P){if(VIERGE&&f!=='ecusson')continue;const b=await sharp(F[f]).resize({width:w*K*2}).ensureAlpha().png().toBuffer();const t=Math.PI*rot/180,cs=Math.cos(t),sn=Math.sin(t);
 const m=[[(cs*sx-sn*sh)/2,-sn/2],[(sn*sx+cs*sh)/2,cs/2]];const tinte=f!=='ecusson';const L=await sharp(b).affine(m,{background:{r:0,g:0,b:0,alpha:0},interpolator:"bicubic"}).raw().toBuffer({resolveWithObject:true});const lw=L.info.width,lh=L.info.height,x0=Math.round(x*K-lw/2),y0=Math.round(y*K-lh/2);
 // lumière locale : le logo s'assombrit là où le tissu tourne vers l'ombre
 let mx=1;for(let q=0;q<lh;q+=4)for(let p=0;p<lw;p+=4)mx=Math.max(mx,shade[(y0+q)*W+x0+p]);
 for(let q=0;q<lh;q++)for(let p=0;p<lw;p++){const a=L.data[(q*lw+p)*4+3]/255*.96;if(!a)continue;const j=(y0+q)*W+x0+p,g=.55+.45*Math.min(1,shade[j]/225);for(let k=0;k<3;k++)o[j*3+k]=Math.round(o[j*3+k]*(1-a)+(tinte?VIO[k]:L.data[(q*lw+p)*4+k])*g*a)}}
await sharp(o,{raw:base.info}).jpeg({quality:95}).toFile(`fin/valkyria-wing-6-vues-${VIERGE?"vierge":"logos"}.jpg`);
await sharp(`fin/valkyria-wing-6-vues-${VIERGE?"vierge":"logos"}.jpg`).resize({width:1536}).toFile("v1.jpg");
const z=[];for(const [l,t] of [[130,0],[610,0]])z.push(await sharp(`fin/valkyria-wing-6-vues-${VIERGE?"vierge":"logos"}.jpg`).extract({left:l*K,top:t,width:400*K,height:260*K}).toBuffer());await sharp({create:{width:1610,height:520,channels:3,background:"#fff"}}).composite([{input:z[0],left:0,top:0},{input:z[1],left:810,top:0}]).toFile("ee.png")})()
