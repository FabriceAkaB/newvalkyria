// Phoenix (08) prêt pour Midjourney : agrandi, sans Nike ni écusson déformé, sur fond clair ; et la même chose avec le dos.
const R="/Users/jean-paulaka/Downloads/code/newvalkyria/",sharp=require(R+"node_modules/sharp");
const sm=(a,b,t)=>{t=Math.max(0,Math.min(1,(t-a)/(b-a)));return t*t*(3-2*t)};
(async()=>{const {data:d,info}=await sharp("ph-big.png").median(3).removeAlpha().raw().toBuffer({resolveWithObject:true});const W=info.width,H=info.height;
const mask=async(g,b)=>sharp(Buffer.from(`<svg width="${W}" height="${H}">${g}</svg>`)).blur(b).extractChannel(3).toColourspace("b-w").raw().toBuffer();
const px=(s,x,y,c)=>{x=Math.max(0,Math.min(W-1,Math.round(x)));y=Math.max(0,Math.min(H-1,Math.round(y)));return s[(y*W+x)*3+c]};
// Nike : rempli par les plumes juste au-dessus et juste au-dessous, dans le sens des plumes
const N=await mask(`<path d="M282 425 L318 405 L345 435 L400 432 L488 398 L492 420 L420 455 L340 498 L300 500 L280 470 Z" fill="#fff" stroke="#fff" stroke-width="14"/>`,4);
const a=Buffer.from(d);for(let y=380;y<525;y++)for(let x=260;x<515;x++){const i=y*W+x,m=N[i]/255;if(!m)continue;const w=sm(400,500,y);for(let c=0;c<3;c++){const up=px(d,x-36,y-98,c),dn=px(d,x+36,y+98,c);a[i*3+c]=Math.round(d[i*3+c]*(1-m)+(up*(1-w)+dn*w)*m)}}
// écusson et étoiles : plumes du côté gauche, en miroir
const C=await mask(`<ellipse cx="846" cy="470" rx="126" ry="134" fill="#fff"/><rect x="750" y="298" width="205" height="80" rx="20" fill="#fff"/><rect x="716" y="500" width="258" height="92" rx="14" fill="#fff"/>`,7);
const o=Buffer.from(a);for(let y=270;y<640;y++)for(let x=690;x<1000;x++){const i=y*W+x,m=C[i]/255;if(!m)continue;for(let c=0;c<3;c++)o[i*3+c]=Math.round(a[i*3+c]*(1-m)+px(a,1244-x,y,c)*m)}
// étiquette illisible dans le col
const T=await mask(`<rect x="570" y="135" width="105" height="75" fill="#fff"/>`,6);for(let y=110;y<235;y++)for(let x=540;x<705;x++){const i=y*W+x,m=T[i]/255;for(let c=0;c<3;c++)o[i*3+c]=Math.round(o[i*3+c]*(1-m)+14*m)}
const out="M420 92 L470 40 L620 46 L770 38 L830 90 L960 135 L1075 195 L1130 270 L1165 380 L1205 530 L1232 632 L1196 672 L1120 710 L1015 742 L996 715 L977 770 L972 1000 L980 1200 L1000 1450 L1020 1648 L1000 1664 L620 1688 L220 1668 L202 1650 L220 1450 L246 1200 L258 1000 L260 780 L246 715 L225 742 L120 710 L36 676 L24 632 L60 480 L100 300 L145 215 L200 180 Z";
const A=await mask(`<path d="${out}" fill="#fff"/>`,1.4);
// un peu de lumière pour que le tissu noir se détache et que les plumes se lisent
const rgba=Buffer.alloc(W*H*4);for(let i=0;i<W*H;i++){for(let c=0;c<3;c++)rgba[i*4+c]=Math.min(255,Math.round(255*Math.pow(o[i*3+c]/255,.86)*1.06));rgba[i*4+3]=A[i]}
const front=await sharp(await sharp(rgba,{raw:{width:W,height:H,channels:4}}).png().toBuffer()).sharpen({sigma:1.6,m1:.4,m2:1.6}).png().toBuffer();
const bg=(w,h)=>sharp(Buffer.from(`<svg width="${w}" height="${h}"><defs><radialGradient id="g" cx=".45" cy=".35" r=".9"><stop offset="0" stop-color="#e9e7ec"/><stop offset="1" stop-color="#cfccd4"/></radialGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/></svg>`)).png().toBuffer();
const shadow=async p=>{const m=await sharp(p).metadata();const w=m.width+120,h=m.height+120;const e=await sharp({create:{width:w,height:h,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:p,left:60,top:60}]).png().toBuffer();const al=await sharp(e).extractChannel(3).blur(22).toColourspace("b-w").raw().toBuffer();const q=Buffer.alloc(w*h*4);for(let i=0;i<w*h;i++){q[i*4]=26;q[i*4+1]=22;q[i*4+2]=34;q[i*4+3]=al[i]*.42}return sharp(q,{raw:{width:w,height:h,channels:4}}).png().toBuffer()};
const put=async(p,x,y)=>[{input:await shadow(p),left:x-60+16,top:y-60+26},{input:p,left:x,top:y}];
await sharp(await bg(1536,2048)).composite(await put(front,150,169)).png().toFile("fin/phoenix-devant.png");
// même devant, col et manches dans notre lavande
const lv=Buffer.from(rgba);for(let y=0;y<760;y++)for(let x=0;x<W;x++){const z=(x>405&&x<840&&y<308-Math.abs(x-622)*.72)||(y>590&&(x<246||x>992));if(!z)continue;const i=(y*W+x)*4,r=rgba[i],g=rgba[i+1],b=rgba[i+2],m=sm(18,60,b-g);if(!m)continue;const k=Math.min(1.12,.35+b/210);[186,168,220].forEach((v,c)=>{lv[i+c]=Math.min(255,Math.round(rgba[i+c]*(1-m)+v*k*m))})}
const frontL=await sharp(await sharp(lv,{raw:{width:W,height:H,channels:4}}).png().toBuffer()).sharpen({sigma:1.6,m1:.4,m2:1.6}).png().toBuffer();
// dos : notre gabarit noir avec le lettrage, détouré
const s=await sharp(R+"docs/marketing/chandail-2027/9-base-propre.png").removeAlpha().extract({left:440,top:150,width:540,height:545}).raw().toBuffer({resolveWithObject:true});const w=s.info.width,hh=s.info.height,k=Buffer.alloc(w*hh*4);
const bm=await sharp(Buffer.from(`<svg width="${w}" height="${hh}"><path transform="translate(-440 -150)" d="M459 326 L478 304 L553 206 L616 178 L634 167 L652 178 L768 178 L786 167 L804 178 L866 206 L948 296 L960 322 L874 389 L866 380 L866 500 L893 667 L889 672 L708 687 L526 672 L521 667 L552 500 L550 382 L542 390 Z" fill="#fff"/></svg>`)).blur(.7).extractChannel(3).toColourspace("b-w").raw().toBuffer();
for(let i=0;i<w*hh;i++){for(let c=0;c<3;c++)k[i*4+c]=s.data[i*3+c];const r=s.data[i*3],b=s.data[i*3+2];const qx=i%w,qy=(i/w)|0,num=qx>170&&qx<370&&qy>70&&qy<330;k[i*4+3]=!num&&r-b>8&&r>55?0:bm[i]}
const fs=await sharp(frontL).resize({height:1000}).png().toBuffer(),bs=await sharp(k,{raw:{width:w,height:hh,channels:4}}).png().toBuffer().then(b=>sharp(b).trim().resize({height:900}).png().toBuffer());const fw=(await sharp(fs).metadata()).width;
await sharp(await bg(1920,1280)).composite([...await put(fs,110,140),...await put(bs,110+fw+110,170)]).png().toFile("fin/phoenix-devant-dos.png");
await sharp("fin/phoenix-devant.png").resize({height:1000}).toFile("ee.png")})()
