// Feuille du lettrage des chandails (JP, 21 déc. 2026) : lettres, chiffres et exemples de dos en Valkyria Rune, à
// déposer dans ChatGPT ou à envoyer à l'imprimeur. Tout est vectoriel dans le PDF. Aucune vraie joueuse.
// Lancer : node scripts/brand/make-jersey-lettering.ts   → docs/marketing/lettrage-chandail-new-valkyria.pdf
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { rune, runeWidth } from "../../src/lib/valkyria-rune.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT = path.join(ROOT, "docs/marketing/lettrage-chandail-new-valkyria");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const url = (f: string) => `file://${path.join(ROOT, f)}`;
const NUIT = "#09070E", BLANC = "#FFFFFF", VIOLET = "#5B2A86", LAVANDE = "#B090C8";

/** Sur un chandail les lettres ne se touchent jamais : espacement presque deux fois plus grand que sur nos images. */
const TRACK = 3.8;

function glyph(ch: string, size: number, color: string): string {
  const sw = size * 0.15;
  const w = runeWidth(ch) * (size / 10) + sw * 3;
  return `<svg width="${w.toFixed(1)}" height="${size * 1.75}" style="overflow:visible">${rune(ch, { x: sw * 1.5, y: size * 0.4, size, color })}</svg>`;
}
const row = (text: string, size: number, color = BLANC) => `<div class="row">${[...text].map((c) => `<span>${glyph(c, size, color)}</span>`).join("")}</div>`;

const BODY = "M150 28 L52 66 L8 176 L78 206 L100 160 L100 446 Q220 462 340 446 L340 160 L362 206 L432 176 L388 66 L290 28 Q220 62 150 28 Z";
/** Une place de commanditaire, numérotée comme dans le dossier Partenaires 2027. */
const place = (n: number, x: number, y: number, w: number, ink: string) => `<rect x="${x - w / 2}" y="${y - 15}" width="${w}" height="30" rx="6" fill="none" stroke="${ink}" stroke-width="1.6" stroke-dasharray="6 4"/><text x="${x}" y="${y + 7}" text-anchor="middle" font-family="Oswald" font-weight="600" font-size="19" fill="${ink}">${n}</text>`;
/** Devant : l'écusson sur le cœur, la poitrine et les manches libres pour les commanditaires. */
const front = (o: { body: string; trim: string; ink: string; label: string }) => `<figure><svg viewBox="0 0 440 470" width="440" height="470">
    <path d="${BODY}" fill="${o.body}" stroke="#6d6a78" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M150 28 Q220 104 290 28 L281 22 Q220 84 159 22 Z" fill="${o.trim}"/>
    <path d="M8 176 L78 206 L83 195 L13 164 Z M432 176 L362 206 L357 195 L427 164 Z" fill="${o.trim}"/>
    <image href="${url("public/logo.png")}" x="258" y="98" width="48" height="58"/>
    ${place(1, 220, 214, 176, o.ink)}${place(3, 66, 128, 54, o.ink)}${place(4, 374, 128, 54, o.ink)}
  </svg><figcaption>${o.label}</figcaption></figure>`;

/** Dos d'un chandail. Un nom long rétrécit pour rester entre les épaules. */
function back(o: { body: string; trim: string; name: string; number: string; ink: string; label: string }): string {
  const nameSize = Math.min(28, 190 / (runeWidth(o.name, { tracking: TRACK }) / 10));
  return `<figure><svg viewBox="0 0 440 470" width="440" height="470">
    <path d="M150 28 L52 66 L8 176 L78 206 L100 160 L100 446 Q220 462 340 446 L340 160 L362 206 L432 176 L388 66 L290 28 Q220 62 150 28 Z" fill="${o.body}" stroke="#6d6a78" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M150 28 Q220 62 290 28 L281 22 Q220 48 159 22 Z" fill="${o.trim}"/>
    <path d="M8 176 L78 206 L83 195 L13 164 Z M432 176 L362 206 L357 195 L427 164 Z" fill="${o.trim}"/>
    ${rune(o.name, { x: 220, y: 126 - nameSize / 2, size: nameSize, color: o.ink, tracking: TRACK, anchor: "middle" })}
    ${rune(o.number, { x: 220, y: 176, size: 116, color: o.ink, tracking: 2.6, anchor: "middle" })}
    ${place(2, 220, 78, 124, o.ink)}${place(5, 220, 346, 176, o.ink)}
  </svg><figcaption>${o.label}</figcaption></figure>`;
}

const sheet = (title: string, body: string) => `<section><header><h2>${title}</h2><img src="${url("public/logo.png")}" alt=""></header>${body}</section>`;
const summer = { body: BLANC, trim: VIOLET }, winter = { body: NUIT, trim: LAVANDE };

const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Lettrage des chandails New Valkyria</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@400;600&display=block"><style>
@font-face{font-family:Oswald;src:url("${url("scripts/brand/fonts/oswald-latin.woff2")}") format("woff2");font-weight:200 700}
@page{size:1600px 900px;margin:0}
*{margin:0;padding:0;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{background:${NUIT};color:#fff;font:400 22px/1.45 'Barlow Semi Condensed',sans-serif}
section{width:1600px;height:900px;padding:56px 80px;overflow:hidden;break-after:page;background:${NUIT}}section:last-child{break-after:auto}
header{display:flex;justify-content:space-between;align-items:center;margin-bottom:22px}header img{height:84px}
h2{font:600 42px/1.1 Oswald;text-transform:uppercase}h3{font:500 26px/1.2 Oswald;color:#C8AAE0;margin-bottom:16px}
.row{display:flex;justify-content:space-between;align-items:flex-start}.row+.row{margin-top:14px}
.backs{display:flex;justify-content:space-between;background:#E8D8F5;border-radius:16px;padding:26px 24px 20px}figure{text-align:center}figcaption{color:#09070E;margin-top:8px;line-height:1.35}
.places{display:grid;grid-template-columns:980px 1fr;gap:50px;align-items:center}.places figure svg{width:430px}.two{display:grid;grid-template-columns:1fr 1fr;gap:70px}ul{list-style:none;display:grid;gap:18px}li{padding-left:30px;position:relative}li::before{content:"";position:absolute;left:4px;top:11px;width:10px;height:10px;background:${LAVANDE};transform:rotate(45deg)}
.band{background:#fff;border-radius:16px;padding:22px 34px;margin-bottom:34px}
</style></head><body>
${sheet("Les lettres du chandail", `${row("ABCDEFGHI", 92)}${row("JKLMNOPQR", 92)}${row("STUVWXYZ", 92)}${row("ÉÈÊÀÂÇÔ-'", 62, "#C8AAE0")}`)}
${sheet("Les chiffres", `${row("01234", 190)}${row("56789", 190)}`)}
${sheet("Sur le chandail", `<div class="backs">${back({ ...summer, name: "LÉA", number: "10", ink: NUIT, label: "Été : blanc, lettres nuit" })}${back({ ...winter, name: "JADE", number: "7", ink: BLANC, label: "Hiver : noir, lettres blanches" })}${back({ ...winter, name: "MARIE-ÈVE", number: "23", ink: LAVANDE, label: "Hiver : noir, lettres lavande" })}</div>
<p style="text-align:center;color:#C3C2C8;margin-top:26px">Prénoms inventés. Un prénom long devient plus petit, il ne se tasse jamais.</p>`)}
${sheet("Les 5 places des commanditaires", `<div class="places"><div class="backs">${front({ ...summer, ink: NUIT, label: "Devant" })}${back({ ...summer, name: "LÉA", number: "10", ink: NUIT, label: "Dos" })}</div>
<div><h3>À laisser libre sur chaque chandail</h3><ul><li><b>1.</b> Poitrine, centre avant</li><li><b>2.</b> Haut du dos, juste sous le col</li><li><b>3 et 4.</b> Les deux manches</li><li><b>5.</b> Bas du dos, sous le numéro</li></ul><h3 style="margin-top:34px">Le reste</h3><ul><li>L'écusson est seul sur le cœur. Aucun numéro devant.</li><li>Le prénom va entre la place 2 et le numéro.</li><li>Aucun motif ni couture dans les 5 places.</li><li>Un logo n'est jamais déformé ni collé au bord.</li></ul></div></div>`)}
${sheet("Pour l'imprimeur", `<div class="band"><svg width="1372" height="118" style="display:block;overflow:visible">${rune("NEW VALKYRIA", { x: 686, y: 14, size: 90, color: NUIT, tracking: TRACK, anchor: "middle" })}</svg></div><div class="two"><div><h3>La forme</h3><ul>
<li>Seulement des traits droits, comme des runes gravées. Aucune courbe.</li><li>Le O et le zéro sont en losange étiré.</li><li>Le trait a la même épaisseur partout : 15 % de la hauteur de la lettre.</li><li>Les bouts sont coupés à plat, en haut et en bas.</li></ul></div>
<div><h3>L'impression</h3><ul><li>Toujours en majuscules, avec les accents.</li><li>Les lettres ne se touchent jamais.</li><li>Une seule couleur par chandail, sans contour ni ombre.</li><li>Prendre les tracés de ce PDF : ils s'agrandissent sans perdre en netteté.</li><li>Faire un essai sur un vrai tissu avant la commande.</li></ul></div></div>`)}
</body></html>`;

const tmp = path.join(fs.mkdtempSync(path.join(process.env.TMPDIR ?? "/tmp", "nv-lettres-")), "lettres.html");
fs.writeFileSync(tmp, html);
execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--allow-file-access-from-files", "--no-pdf-header-footer", "--virtual-time-budget=8000", `--print-to-pdf=${OUT}.pdf`, `file://${tmp}`], { stdio: "ignore" });
console.log("✓ lettrage-chandail-new-valkyria.pdf");
