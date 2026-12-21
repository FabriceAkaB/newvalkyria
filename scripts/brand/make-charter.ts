// Fabrique la charte graphique en PDF (JP, 21 déc. 2026), à partir de src/lib/brand-identity.ts : à déposer dans
// ChatGPT, chez l'imprimeur ou chez un fournisseur. Aucune photo de joueuse dedans, rien d'interne.
// Lancer : node scripts/brand/make-charter.ts   → docs/marketing/charte-graphique-new-valkyria.pdf
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { hexToRgb, rgbToCmyk } from "../../src/lib/brand-color.ts";
import { BRAND_COLORS, BRAND_COMBOS, BRAND_ELEMENTS, BRAND_FORBIDDEN_PAIRS, BRAND_LAYOUT, BRAND_PHOTO, BRAND_PRINCIPLES, BRAND_RULES, BRAND_SENTENCE, BRAND_VOICE, JERSEY_NUMBER_RULES, JERSEY_TRACKING, TYPE_SCALE } from "../../src/lib/brand-identity.ts";
import { rune, runeWidth } from "../../src/lib/valkyria-rune.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT = path.join(ROOT, "docs/marketing/charte-graphique-new-valkyria.pdf");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const url = (f: string) => `file://${path.join(ROOT, f)}`;
const LOGO = `<img src="${url("public/logo.png")}" alt="Écusson New Valkyria">`;
const isLight = (hex: string) => { const [r, g, b] = hexToRgb(hex); return r * 0.299 + g * 0.587 + b * 0.114 > 135; };

function runeSvg(text: string, size: number, color = "#FFFFFF", tracking = 1.7): string {
  const sw = size * 0.15;
  const w = runeWidth(text, { tracking }) * (size / 10) + sw * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(0)}" height="${(size * 1.65).toFixed(0)}" style="display:block;overflow:visible">${rune(text, { x: sw, y: sw + size * 0.3, size, color, weight: 0.15, tracking })}</svg>`;
}

let n = 0;
const sheet = (title: string, body: string) => {
  n += 1;
  return `<section><header><h2>${title}</h2><span>New Valkyria · Charte graphique · ${n + 1}</span></header>${body}</section>`;
};

const colors = `<div class="colors">${BRAND_COLORS.map((c) => `
  <div class="sw" style="background:${c.hex};color:${isLight(c.hex) ? "#09070E" : "#fff"}">
    <b>${c.name}</b><strong>${c.hex}</strong>
    <small>RVB ${hexToRgb(c.hex).join(" · ")}<br>CMJN ${rgbToCmyk(hexToRgb(c.hex)).join(" · ")}</small>
    <p>${c.role}</p>
  </div>`).join("")}</div><p class="foot">Rien d'autre : une couleur qui n'est pas ici n'existe pas pour New Valkyria. CMJN calculé : demander une épreuve à l'imprimeur.</p>`;

const combos = `<div class="combos">${BRAND_COMBOS.map((c) => `
  <div><div class="bar" style="color:${c.text.fg};background:${c.text.bg}">${c.colors.map((x) => `<i style="background:${x.hex};flex:${x.share}"></i>`).join("")}</div>
  <h3>N° ${c.n} · ${c.name}</h3><em style="color:${c.text.fg};background:${c.text.bg}">Votre fille progresse</em><p>${c.use}</p></div>`).join("")}</div>
  <p class="foot">On demande une combinaison par son numéro, jamais une couleur seule. À éviter : ${BRAND_FORBIDDEN_PAIRS.filter((p) => !p.why.includes("ancien")).map((p) => p.why.replace(/\.$/, "")).join(" ; ").toLowerCase()}.</p>`;

const types = TYPE_SCALE.filter((t) => t.font !== "Inter").map((t) => {
  const size = Math.min(t.size[0], 44);
  const sample = t.font === "Valkyria Rune" ? runeSvg("VALKYRIA", 40) : `<span style="font:${t.weight} ${size}px/1.15 '${t.font}';letter-spacing:${t.tracking}em;${t.uppercase ? "text-transform:uppercase" : ""}">${t.name === "Texte" || t.name === "Petit texte" ? "Des pratiques pensées pour les filles, le ballon au pied." : "Essai gratuit"}</span>`;
  return `<tr><td>${sample}</td><td><b>${t.name}</b><br>${t.font} ${t.weight}, ${t.size[0]} px (${t.size[1]} au téléphone)</td><td>${t.use}</td></tr>`;
}).join("");

const list = (items: string[]) => `<ul>${items.map((x) => `<li>${x}</li>`).join("")}</ul>`;
const pairs = (items: { a: string; b: string }[]) => `<dl>${items.map((x) => `<div><dt>${x.a}</dt><dd>${x.b}</dd></div>`).join("")}</dl>`;

const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Charte graphique New Valkyria</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@400;600&display=block"><style>
@font-face{font-family:Oswald;src:url("${url("scripts/brand/fonts/oswald-latin.woff2")}") format("woff2");font-weight:200 700}
@page{size:1600px 900px;margin:0}
*{margin:0;padding:0;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:400 19px/1.45 'Barlow Semi Condensed',sans-serif;color:#fff;background:#09070E}
section{position:relative;width:1600px;height:900px;padding:64px 80px;background:#09070E;overflow:hidden;break-after:page}
section:last-child{break-after:auto}
header{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:32px}
header span{color:#8E8D96;font-size:16px}
h2{font:600 44px/1.1 Oswald;text-transform:uppercase}
h3{font:500 24px/1.2 Oswald}
.foot{color:#C3C2C8;font-size:18px;margin-top:24px}
.cover{display:flex;align-items:center;justify-content:center;gap:110px;background:radial-gradient(circle at 28% 50%,#2a1640,#09070E 58%)}
.cover img{height:560px}.cover p{font-size:26px;color:#C3C2C8;margin-top:30px;max-width:680px}.cover h1{font:500 34px/1.2 Oswald;color:#C8AAE0;text-transform:uppercase;letter-spacing:.14em;margin-top:26px}
.logos{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin-bottom:32px}
.logos div{height:380px;border-radius:16px;display:grid;place-items:center;border:1px solid #2a2836}.logos img{height:300px}
.two{display:grid;grid-template-columns:1fr 1fr;gap:64px}
ul{list-style:none;display:grid;gap:11px}li{padding-left:28px;position:relative}li::before{content:"";position:absolute;left:4px;top:10px;width:9px;height:9px;background:#B090C8;transform:rotate(45deg)}
.two h3{color:#C8AAE0;margin-bottom:16px}
.colors{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
.sw{border-radius:14px;padding:16px 18px;height:212px;border:1px solid #2a2836}.sw b{font:500 21px Oswald;display:block}.sw strong{font-size:23px}.sw small{display:block;font-size:14px;line-height:1.35}.sw p{font-size:15px;line-height:1.3;margin-top:8px}
.combos{display:grid;grid-template-columns:repeat(3,1fr);gap:24px 32px}.bar{display:flex;height:62px;border-radius:10px;overflow:hidden;border:1px solid #2a2836;margin-bottom:10px}
.combos em{font:500 16px/1 Oswald;font-style:normal;display:inline-block;padding:7px 12px;border-radius:6px;margin:8px 0;border:1px solid #2a2836}.combos p{font-size:16px;line-height:1.35;color:#C3C2C8}
table{width:100%;border-collapse:collapse}td{padding:12px 24px 12px 0;border-top:1px solid #2a2836;vertical-align:middle;font-size:17px;line-height:1.35}td:first-child{width:44%}td:nth-child(2){width:24%;color:#C3C2C8}td b{color:#fff}
dl{display:grid;gap:14px}dt{font:500 21px/1.2 Oswald}dd{color:#C3C2C8;font-size:18px;line-height:1.38}
.digits{display:flex;justify-content:space-between;margin-bottom:26px}.nums{display:grid;grid-template-columns:760px 1fr;gap:56px;align-items:center}.nums h3{color:#C8AAE0;margin-bottom:16px}.shirts{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.shirts div{border:1px solid #3a3648;border-radius:16px;height:290px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px}
.quote{font:500 28px/1.35 Oswald;color:#C8AAE0;margin-bottom:32px}
</style></head><body>
<section class="cover">${LOGO}<div>${runeSvg("NEW VALKYRIA", 62)}<h1>Charte graphique</h1><p>${BRAND_SENTENCE}</p></div></section>
${sheet("L'écusson", `<div class="logos"><div style="background:#09070E">${LOGO}</div><div style="background:#fff">${LOGO}</div><div style="background:#E8D8F5">${LOGO}</div></div>
<div class="two"><div><h3>Toujours</h3>${list(["Entier, avec ses trois étoiles et son bandeau.", "Sur la nuit, le blanc ou la brume.", "Un espace libre autour, égal à la hauteur d'une étoile."])}</div>
<div><h3>Jamais</h3>${list(["Déformé, penché, recadré ou redessiné.", "Dans d'autres couleurs que les siennes.", "Posé sur une photo claire ou chargée."])}</div></div>`)}
${sheet("Les numéros du chandail", `<div class="digits">${[..."0123456789"].map((d) => runeSvg(d, 150)).join("")}</div>
<div class="nums"><div class="shirts">${[["LÉA", "10", "#FFFFFF", "#09070E"], ["JADE", "7", "#09070E", "#FFFFFF"], ["MARIE-ÈVE", "23", "#09070E", "#B090C8"]].map(([n, num, bg, fg]) => `<div style="background:${bg}">${runeSvg(n, n.length > 6 ? 22 : 30, fg, JERSEY_TRACKING)}${runeSvg(num, 112, fg, 2.6)}</div>`).join("")}</div><div><h3>La base de chaque chandail</h3>${list(JERSEY_NUMBER_RULES)}</div></div>`)}
${sheet("Les couleurs", colors)}
${sheet("Les combinaisons", combos)}
${sheet("Les lettres", `<table>${types}</table><p class="foot">Valkyria Rune est un dessin à nous : on le place en image, jamais tapé au clavier. Oswald et Barlow Semi Condensed sont gratuites sur Google Fonts. Jamais plus de deux polices sur une image.</p>`)}
${sheet("Les signes et les photos", `<div class="two"><div><h3>Ce qui dit New Valkyria</h3>${pairs(BRAND_ELEMENTS.map((e) => ({ a: e.name, b: e.rule })))}</div><div><h3>Nos photos sont…</h3>${pairs(BRAND_PHOTO.map((e) => ({ a: e.word, b: e.rule })))}
<p class="foot">Boutons : ${BRAND_LAYOUT.button.height} px de haut, coins de ${BRAND_LAYOUT.radius.bouton} px. Cartes : coins de ${BRAND_LAYOUT.radius.carte} px.</p></div></div>`)}
${sheet("La composition et la voix", `<p class="quote">${BRAND_VOICE.sentence}</p><div class="two"><div><h3>Chaque image</h3>${pairs(BRAND_PRINCIPLES.map((p) => ({ a: p.name, b: p.text.replace(/ ; la palette est vérifiée par un test/, "") })))}</div>
<div><h3>On dit</h3><p>${BRAND_VOICE.say.join(" · ")}</p><h3 style="margin-top:28px">On évite</h3><p>${BRAND_VOICE.avoid.join(" · ")}</p><h3 style="margin-top:28px">Le ton</h3><p>${BRAND_VOICE.attributes.join(" · ")}</p></div></div>`)}
${sheet("Les règles", list(BRAND_RULES).replace("<ul>", '<ul style="font-size:23px;gap:22px;max-width:1300px">'))}
</body></html>`;

const tmp = path.join(fs.mkdtempSync(path.join(process.env.TMPDIR ?? "/tmp", "nv-charte-")), "charte.html");
fs.writeFileSync(tmp, html);
execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--allow-file-access-from-files", "--no-pdf-header-footer", "--virtual-time-budget=8000", `--print-to-pdf=${OUT}`, `file://${tmp}`], { stdio: "ignore" });
console.log("✓", path.relative(ROOT, OUT));
