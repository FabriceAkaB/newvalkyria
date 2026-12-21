// Image d'ambiance pour Midjourney (Style Reference) : couleurs et motif runique de New Valkyria, sans texte ni logo.
import path from "node:path";
import sharp from "sharp";
const out = path.resolve(import.meta.dirname, "../../docs/marketing/chandail-2027/7-ambiance-midjourney.png");
const W = 1500, H = 1000, dx = 60, dy = 104;
let tone = "";
for (let r = -1; r < H / (dy * 0.75) + 1; r++) for (let c = -1; c < W / dx + 1; c++) {
  const x = c * dx + (r % 2 ? dx / 2 : 0), y = r * dy * 0.75;
  const edge = Math.abs(x - W / 2) / (W / 2), o = (0.1 + 0.75 * edge ** 2).toFixed(2);
  tone += `<path d="M${x} ${y - 44} L${x + 22} ${y - 16} L${x + 22} ${y + 16} L${x} ${y + 44} L${x - 22} ${y + 16} L${x - 22} ${y - 16} Z" fill="none" stroke="${edge > 0.7 && (r + c) % 3 === 0 ? "#B090C8" : "#5B2A86"}" stroke-width="5" opacity="${o}"/>`;
}
const side = (m) => `<g transform="${m ? `translate(${W} 0) scale(-1 1)` : ""}">
  <path d="M0 1000 L0 150 L150 330 L70 560 L230 760 L170 1000 Z" fill="#5B2A86"/><path d="M0 640 L110 800 L60 1000 L0 1000 Z" fill="#72499A"/>
  <path d="M0 100 L190 330 L105 560 L275 765 L215 1000 L255 1000 L322 752 L150 552 L236 322 L0 36 Z" fill="#B090C8"/></g>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
  <radialGradient id="g" cx="50%" cy="42%" r="62%"><stop offset="0" stop-color="#171226"/><stop offset="1" stop-color="#09070E"/></radialGradient>
  <pattern id="k" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 0 H6 M0 3 H6" stroke="#000" stroke-width="1.2" opacity=".28"/></pattern></defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>${tone}${side(false)}${side(true)}
  <path d="M520 0 L750 215 L980 0 L905 0 L750 145 L595 0 Z" fill="#B090C8"/><path d="M595 0 L750 145 L905 0 Z" fill="#09070E"/>
  <rect width="${W}" height="${H}" fill="url(#k)"/></svg>`;
await sharp(Buffer.from(svg)).png().toFile(out);
