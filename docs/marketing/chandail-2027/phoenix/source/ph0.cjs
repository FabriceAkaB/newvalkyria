const sharp=require("/Users/jean-paulaka/Downloads/code/newvalkyria/node_modules/sharp");
(async()=>{const S=6;const b=await sharp("wing-src.jpg").extract({left:212,top:20,width:206,height:285}).resize({width:206*S,kernel:"lanczos3"}).removeAlpha().png().toBuffer();require("fs").writeFileSync("ph-big.png",b);
const {data:d,info}=await sharp(b).raw().toBuffer({resolveWithObject:true});const W=info.width,H=info.height;const L=(x,y)=>{const i=(y*W+x)*3;return d[i]+d[i+1]+d[i+2]};
let best=[1e12];for(let ax=560;ax<=700;ax++){let e=0,n=0;for(let y=700;y<1600;y+=6)for(let k=10;k<380;k+=6){e+=Math.abs(L(Math.round(ax-k),y)-L(Math.round(ax+k),y));n++}if(e/n<best[0])best=[e/n,ax]}console.log(W,H,"axe",best);
const g=[];for(let x=0;x<=W;x+=100)g.push(`<path d="M${x} 0V${H}" stroke="#f33"/><text x="${x+3}" y="16" fill="#ff0" font-size="20">${x}</text>`);for(let y=0;y<=H;y+=100)g.push(`<path d="M0 ${y}H${W}" stroke="#f33"/><text x="3" y="${y+18}" fill="#ff0" font-size="20">${y}</text>`);
await sharp(await sharp(b).linear(3,-15).composite([{input:Buffer.from(`<svg width="${W}" height="${H}">${g.join("")}</svg>`)}]).png().toBuffer()).toFile("ee.png")})()
