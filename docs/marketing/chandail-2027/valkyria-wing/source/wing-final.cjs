// Valkyria Wing cohérent : un seul gabarit (devant et dos du même chandail blanc), l'aile d'origine posée sur le devant.
const R="/Users/jean-paulaka/Downloads/code/newvalkyria/",sharp=require(R+"node_modules/sharp"),M=R+"docs/marketing/";
(async()=>{const base=await sharp("fin/gabarit-blanc.jpg").removeAlpha().raw().toBuffer({resolveWithObject:true});const W=base.info.width,H=base.info.height,b=base.data;
const sx=1.224,sy=.961,aw=Math.round(900*sx),ah=Math.round(1200*sy),left=Math.round(30-45*sx),top=Math.round(580-25*sy);
const al=await sharp("traits-aile-alpha.png").resize(aw,ah,{kernel:"lanczos3"}).toColourspace("b-w").raw().toBuffer();
const F=await sharp(Buffer.from(`<svg width="${W}" height="${H}"><g transform="scale(2)"><path d="M30 441 L36 430 L125 325 L200 290 L222 330 L272 385 L330 330 L350 290 L430 324 L515 430 L520 438 L436 498 L428 506 L420 580 L414 648 L424 652 L446 802 L432 809 L350 814 L270 816 L190 814 L108 807 L94 800 L117 655 L129 652 L123 580 L118 506 L110 498 Z" fill="#fff"/></g></svg>`)).blur(2).extractChannel(3).raw().toBuffer();
const L=[150,128,212];const sm=(a,b,t)=>{t=Math.max(0,Math.min(1,(t-a)/(b-a)));return t*t*(3-2*t)};
for(let y=0;y<ah;y++)for(let x=0;x<aw;x++){const X=x+left,Y=y+top;if(X<0||Y<0||X>=W||Y>=H)continue;const j=Y*W+X;const r=b[j*3],g=b[j*3+1],bb=b[j*3+2];const trim=bb>r+8&&(Math.max(r,g,bb)-Math.min(r,g,bb))>18;if(trim)continue;
 const a=.82*sm(.22,.8,al[y*aw+x]/255)*(F[j]/255);if(!a)continue;for(let c=0;c<3;c++)b[j*3+c]=Math.round(b[j*3+c]*(1-a)+L[c]*([r,g,bb][c]/245)*a)}
const crest=await sharp(M+"ecusson-new-valkyria.png").resize({width:94}).png().toBuffer();
await sharp(b,{raw:{width:W,height:H,channels:3}}).composite([{input:crest,left:352*2-47,top:418*2-57}]).jpeg({quality:95}).toFile("fin/valkyria-wing-coherent.jpg");
await sharp("fin/valkyria-wing-coherent.jpg").resize({width:1200}).toFile("v1.jpg");await sharp("fin/valkyria-wing-coherent.jpg").extract({left:0,top:560,width:1100,height:1120}).resize({width:800}).toFile("ee.png")})()
