// Les traits de l'aile du Valkyria Wing, pris tels quels sur l'image d'origine (sans le col, les manches ni l'écusson).
const sharp=require("/Users/jean-paulaka/Downloads/code/newvalkyria/node_modules/sharp");
const sm=(a,b,t)=>{t=Math.max(0,Math.min(1,(t-a)/(b-a)));return t*t*(3-2*t)};
(async()=>{const S=2;const {data:d,info}=await sharp("valkyria-wing-sans-nike.png").resize({width:900*S,kernel:"lanczos3"}).removeAlpha().raw().toBuffer({resolveWithObject:true});const W=info.width,H=info.height;const a=Buffer.alloc(W*H);const dm=Buffer.alloc(W*H);for(let i=0;i<W*H;i++){const r=d[i*3],b=d[i*3+2];const X=(i%W)/S,Y=Math.floor(i/W)/S,z=(Y<215&&X>290&&X<620)||(Y>385&&Y<535&&(X<235||X>685));dm[i]=z&&r<138&&b>r+16?255:0}const DM=await sharp(dm,{raw:{width:W,height:H,channels:1}}).blur(7).toColourspace('b-w').raw().toBuffer();
for(let y=0;y<H;y++)for(let x=0;x<W;x++){const X=x/S,Y=y/S,i=y*W+x,r=d[i*3],g=d[i*3+1],b=d[i*3+2],l=(r+g+b)/3;
 const deep=DM[i]>12;const skip=deep||(Y<150&&X>300&&X<610)||(((X-598)/92)**2+((Y-292)/106)**2<1)||(Y>180&&Y<252&&X>524&&X<678)||(Y>330&&Y<400&&X>500&&X<700);
 if(skip)continue;a[i]=Math.round(255*sm(14,52,214-l)*sm(6,20,b-(r+g)/2))}
await sharp(a,{raw:{width:W,height:H,channels:1}}).png().toFile("traits-aile-alpha.png");
const v=Buffer.alloc(W*H*3,255);for(let i=0;i<W*H;i++){const k=a[i]/255;v[i*3]=255-k*120;v[i*3+1]=255-k*140;v[i*3+2]=255-k*55}await sharp(v,{raw:{width:W,height:H,channels:3}}).resize({width:700}).toFile("ee.png")})()
