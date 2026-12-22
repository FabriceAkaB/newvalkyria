// Uniformes complets 2027 : chandail (avec commanditaires ou vierge), short et bas blancs, devant et dos. node uniforme.cjs
const sharp=require("/Users/jean-paulaka/Downloads/code/newvalkyria/node_modules/sharp");
// Détourage : on part des bords et on enlève le fond beige (chaud) tant qu'il se touche.
const cut=async(file,k,[l,t,w,h],height,warm,clair)=>{const {data:d,info}=await sharp(file).removeAlpha().extract({left:l*k,top:t*k,width:w*k,height:h*k}).raw().toBuffer({resolveWithObject:true});const W=info.width,H=info.height;const bg=i=>d[i*3]-d[i*3+2]>warm||clair&&i>W*H*.9&&d[i*3]+d[i*3+1]+d[i*3+2]<330&&d[i*3]>d[i*3+2]+8;const seen=new Uint8Array(W*H),st=[];const add=i=>{if(!seen[i]&&bg(i)){seen[i]=1;st.push(i)}};for(let x=0;x<W;x++){add(x);add((H-1)*W+x)}for(let y=0;y<H;y++){add(y*W);add(y*W+W-1)}while(st.length){const i=st.pop(),x=i%W;if(x>0)add(i-1);if(x<W-1)add(i+1);if(i>=W)add(i-W);if(i<W*(H-1))add(i+W)}
 // la plus grande pièce seulement
 const lab=new Int32Array(W*H);let n=0,best=0,bs=0;for(let s=0;s<W*H;s++){if(seen[s]||lab[s])continue;n++;let c=0;lab[s]=n;st.push(s);while(st.length){const i=st.pop(),x=i%W;c++;for(const q of [x>0?i-1:-1,x<W-1?i+1:-1,i-W,i+W<W*H?i+W:-1])if(q>=0&&!seen[q]&&!lab[q]){lab[q]=n;st.push(q)}}if(c>bs){bs=c;best=n}}
 const m=Buffer.alloc(W*H);for(let i=0;i<W*H;i++)m[i]=lab[i]===best?255:0;const A=await sharp(m,{raw:{width:W,height:H,channels:1}}).blur(1.1*k).linear(2.2,-190).toColourspace("b-w").raw().toBuffer();
 const o=Buffer.alloc(W*H*4);for(let i=0;i<W*H;i++){o[i*4]=d[i*3];o[i*4+1]=d[i*3+1];o[i*4+2]=d[i*3+2];o[i*4+3]=A[i]}
 return sharp(await sharp(o,{raw:{width:W,height:H,channels:4}}).png().toBuffer()).trim().resize({height}).png().toBuffer({resolveWithObject:true})};
const CW=2200,CH=2300;
const fond=()=>sharp(Buffer.from(`<svg width="${CW}" height="${CH}"><defs><radialGradient id="g" cx=".5" cy=".4" r=".85"><stop offset="0" stop-color="#ddd6e6"/><stop offset="1" stop-color="#b9adc9"/></radialGradient></defs><rect width="${CW}" height="${CH}" fill="url(#g)"/></svg>`)).png().toBuffer();
const ombre=async p=>{const w=p.info.width+120,h=p.info.height+120;const e=await sharp({create:{width:w,height:h,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:p.data,left:60,top:60}]).png().toBuffer();const al=await sharp(e).extractChannel(3).blur(20).toColourspace("b-w").raw().toBuffer();const q=Buffer.alloc(w*h*4);for(let i=0;i<w*h;i++){q[i*4]=30;q[i*4+1]=20;q[i*4+2]=44;q[i*4+3]=al[i]*.34}return sharp(q,{raw:{width:w,height:h,channels:4}}).png().toBuffer()};
(async()=>{const K={
 noir:{f:"phoenix",sh:"sh-n.webp",v:[95,3,385,480],d:[95,505,385,490],hj:940,ws:22,wj:20},
 blanc:{f:"valkyria-wing",sh:"sh-b.webp",v:[145,8,365,450],d:[142,488,365,482],hj:900,ws:46,wj:34,cl:true}};
 const basF=await cut("bas.webp",1,[185,5,140,482],600,22),basD=await cut("bas.webp",1,[185,505,140,482],600,22);
 for(const [nom,c] of Object.entries(K)){const shF=await cut(c.sh,1,[30,25,495,455],560,c.ws,c.cl),shD=await cut(c.sh,1,[30,528,495,465],560,c.ws,c.cl);
  for(const ver of ["logos","vierge"]){const file=`fin/${c.f}-6-vues-${ver}.jpg`;const jF=await cut(file,2,c.v,c.hj,c.wj,c.cl),jD=await cut(file,2,c.d,c.hj,c.wj,c.cl);const L=[];
   const put=async(p,cx,top)=>{L.push({input:await ombre(p),left:Math.round(cx-p.info.width/2-60+12),top:top-60+20},{input:p.data,left:Math.round(cx-p.info.width/2),top})};
   for(const [cx,j,s,b] of [[560,jF,shF,basF],[1640,jD,shD,basD]]){const y0=90;await put(b,cx-160,1580);await put(b,cx+160,1580);await put(s,cx,y0+c.hj-90);await put(j,cx,y0)}
   await sharp(await fond()).composite(L).jpeg({quality:92}).toFile(`fin/uniforme-${nom}-${ver}.jpg`)}}
 await sharp('fin/uniforme-blanc-logos.jpg').extract({left:1250,top:60,width:800,height:950}).resize({width:800}).toFile('zz.png');const a=[];for(const f of ["noir-logos","blanc-logos","noir-vierge","blanc-vierge"])a.push(await sharp(`fin/uniforme-${f}.jpg`).resize({width:760}).toBuffer());await sharp({create:{width:1530,height:1600,channels:3,background:"#000"}}).composite(a.map((input,i)=>({input,left:(i%2)*770,top:(i>>1)*805}))).png().toFile("ee.png")})()
