const sharp=require("/Users/jean-paulaka/Downloads/code/newvalkyria/node_modules/sharp");
(async()=>{const {data:d,info}=await sharp("fin/orage.jpg").removeAlpha().raw().toBuffer({resolveWithObject:true});const W=info.width,H=info.height;const a=Buffer.alloc(W*H);
for(let i=0;i<W*H;i++){const r=d[i*3],g=d[i*3+1],b=d[i*3+2],l=(r+g+b)/3;const beige=r-b>9&&l<218&&r>=g;a[i]=beige?0:255}
const A=await sharp(a,{raw:{width:W,height:H,channels:1}}).median(5).blur(1.2).linear(1.6,-100).toColourspace("b-w").raw().toBuffer();
const rgba=Buffer.alloc(W*H*4);for(let i=0;i<W*H;i++){rgba[i*4]=d[i*3];rgba[i*4+1]=d[i*3+1];rgba[i*4+2]=d[i*3+2];rgba[i*4+3]=A[i]}
const img=sharp(rgba,{raw:{width:W,height:H,channels:4}});
// Chaque pièce = la plus grande tache reliée dans sa boîte (les morceaux voisins ne suivent pas).
for(const [n,l,t,w,h] of [["devant",20,560,1050,1080],["dos",900,330,1060,1050],["short",980,1360,900,700]]){const m=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)m[y*w+x]=A[(y+t)*W+x+l]>128?1:0;const lab=new Int32Array(w*h);let best=0,bs=0,id=0;const st=[];for(let s0=0;s0<w*h;s0++){if(!m[s0]||lab[s0])continue;id++;let c=0;st.push(s0);lab[s0]=id;while(st.length){const p=st.pop();c++;const x=p%w,y=(p/w)|0;for(const q of [x>0?p-1:-1,x<w-1?p+1:-1,y>0?p-w:-1,y<h-1?p+w:-1])if(q>=0&&m[q]&&!lab[q]){lab[q]=id;st.push(q)}}if(c>bs){bs=c;best=id}}
const keep=Buffer.alloc(w*h);for(let i=0;i<w*h;i++)keep[i]=lab[i]===best?255:0;const k2=await sharp(keep,{raw:{width:w,height:h,channels:1}}).blur(3).linear(2,-160).toColourspace("b-w").raw().toBuffer();
const out=Buffer.alloc(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const j=(y+t)*W+x+l,o=(y*w+x)*4;out[o]=d[j*3];out[o+1]=d[j*3+1];out[o+2]=d[j*3+2];out[o+3]=Math.min(A[j],k2[y*w+x])}
await sharp(out,{raw:{width:w,height:h,channels:4}}).trim().png().toFile(`cut-${n}.png`)}
const parts=[];for(const n of ["devant","dos","short"])parts.push(await sharp(`cut-${n}.png`).resize({height:600}).toBuffer());let x=0;const comp=[];for(const p of parts){const m=await sharp(p).metadata();comp.push({input:p,left:x,top:0});x+=m.width+20}
await sharp({create:{width:x,height:600,channels:3,background:"#2a8a3a"}}).composite(comp).png().toFile("dd.png")})()
