// Planches de présentation du marchandisage (JP, 9 déc. 2026) : l'imperméable New Valkyria, version Nuit et
// version Blanc, de face et de dos, avec les repères pour le fournisseur. Dessin : src/lib/merch-sketch.ts.
// Lancer : node scripts/brand/make-merch.ts   → public/brand/marchandisage/*.png
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { ballSvg, raincoatSvg, trainingMatSvg } from "../../src/lib/merch-sketch.ts";
import { rune, runeWidth } from "../../src/lib/valkyria-rune.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT = path.join(ROOT, "public/brand/marchandisage");
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR ?? "/tmp", "nv-merch-"));
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OSWALD = `file://${path.join(ROOT, "scripts/brand/fonts/oswald-latin.woff2")}`;
const CREST = `file://${path.join(ROOT, "public/logo-carre.png")}`;
const PHOTO = `file://${path.join(ROOT, "public/brand/marchandisage/impermeable-modele.jpg")}`;
const MAT_PHOTO = `file://${path.join(ROOT, "public/brand/marchandisage/tapis-modele.jpg")}`;

type C = { name: string; body: string; accent: string; ink: string; combo: number };
const NUIT: C = { name: "Nuit", body: "#09070E", accent: "#B090C8", ink: "#FFFFFF", combo: 2 };
const BLANC: C = { name: "Blanc", body: "#FFFFFF", accent: "#5B2A86", ink: "#09070E", combo: 9 };

export function backMark(c: { accent: string; ink: string }): string {
  const size = 100 / (runeWidth("NEW VALKYRIA", { tracking: 1.5 }) / 10);
  return (
    rune("NEW VALKYRIA", { x: 200, y: 158, size, color: c.ink === "#FFFFFF" ? "#FFFFFF" : c.accent, tracking: 1.5, anchor: "middle", weight: 0.2 }) +
    rune("PRÉNOM", { x: 200, y: 194, size: 11, color: c.accent, tracking: 1.6, anchor: "middle", weight: 0.2 })
  );
}

function runeSvg(text: string, size: number, color: string, weight = 0.16, tracking = 1.6) {
  const sw = size * weight;
  const w = runeWidth(text, { tracking }) * (size / 10) + sw * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(0)}" height="${(size * 1.5).toFixed(0)}" style="display:block;overflow:visible">${rune(text, { x: sw, y: sw + size * 0.25, size, color, weight, tracking })}</svg>`;
}

const LEGEND = [
  ["1", "Écusson brodé sur le cœur"],
  ["2", "NEW VALKYRIA en lettrage Valkyria Rune, prénom de la joueuse dessous"],
  ["3", "Panneaux de côté, bandes d'épaule et d'avant-bras en couleur d'accent"],
  ["4", "Cordon de serrage au bas, embouts couleur d'accent"],
  ["5", "Capuche doublée, cordons assortis"]
];

function board(c: C) {
  const W = 1800, H = 1100;
  const dark = c.body !== "#FFFFFF";
  const flat = (side: "face" | "dos") => raincoatSvg({ c, side, crestHref: CREST, backMark: backMark(c), callouts: true });
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Oswald;src:url("${OSWALD}") format("woff2");font-weight:200 700}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;font-family:Oswald,sans-serif}
body{display:grid;grid-template-columns:560px 1fr;background:#F4F0F8}
.side{background:#09070E;color:#fff;padding:64px 56px;display:flex;flex-direction:column;gap:28px}
.eyebrow{font-size:15px;letter-spacing:.22em;text-transform:uppercase;color:#C8AAE0;font-weight:500}
.h{font-size:46px;font-weight:600;text-transform:uppercase;letter-spacing:.02em;line-height:1.18}
.p{font-family:Arial,sans-serif;font-size:17px;line-height:1.55;color:#C3C2C8}
.chips{display:flex;gap:14px}
.chip{display:flex;align-items:center;gap:10px;font-size:15px;letter-spacing:.12em;text-transform:uppercase}
.sw{width:34px;height:34px;border-radius:8px;border:1px solid rgba(255,255,255,.25)}
.leg{display:grid;gap:12px;margin-top:auto}
.li{display:grid;grid-template-columns:28px 1fr;gap:12px;align-items:start;font-family:Arial,sans-serif;font-size:15px;color:#E8D8F5;line-height:1.4}
.n{width:26px;height:26px;border-radius:50%;background:#fff;color:#09070E;font:700 13px/26px Arial,sans-serif;text-align:center}
.main{position:relative;padding:56px 56px 40px;display:flex;flex-direction:column}
.views{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:28px;align-items:center}
.view{display:flex;flex-direction:column;align-items:center;gap:8px}
.view svg{width:520px;filter:drop-shadow(0 18px 30px rgba(9,7,14,.18))}
.cap{font-size:15px;letter-spacing:.24em;text-transform:uppercase;color:#5B2A86;font-weight:600}
.top{display:flex;justify-content:space-between;align-items:baseline}
.combo{font-size:15px;letter-spacing:.18em;text-transform:uppercase;color:#72499A}
.foot{display:flex;justify-content:space-between;font-family:Arial,sans-serif;font-size:13px;color:#8E8D96;border-top:1px solid #E8D8F5;padding-top:14px}
</style></head><body>
<aside class="side">
  <p class="eyebrow">Marchandisage · cadeau de la prochaine saison</p>
  ${runeSvg("NEW VALKYRIA", 46, "#FFFFFF")}
  <h1 class="h">L'imperméable<br>de la joueuse</h1>
  <p class="p">Offert à chaque fille de l'académie, en plus de son maillot. Léger, déperlant, respirant, avec capuche. Il se porte à la pratique, au match et à l'école : notre nom voyage avec elle.</p>
  <div class="chips">
    <div class="chip"><span class="sw" style="background:${c.body}"></span>Corps</div>
    <div class="chip"><span class="sw" style="background:${c.accent}"></span>Accent</div>
    <div class="chip"><span class="sw" style="background:${c.ink}"></span>Lettrage</div>
  </div>
  <div class="leg">${LEGEND.map(([n, t]) => `<div class="li"><span class="n">${n}</span><span>${t}</span></div>`).join("")}</div>
</aside>
<main class="main">
  <div class="top"><span class="cap" style="font-size:22px;letter-spacing:.16em">Version ${c.name}</span><span class="combo">Combinaison n° ${c.combo} de la charte · tailles enfant 8 à 14 ans</span></div>
  <div class="views">
    <div class="view">${flat("face")}<span class="cap">Face</span></div>
    <div class="view">${flat("dos")}<span class="cap">Dos</span></div>
  </div>
  <div class="foot"><span>New Valkyria · École de soccer 100 % filles</span><span>Dessin technique · ${dark ? "corps #09070E, accent #B090C8" : "corps #FFFFFF, accent #5B2A86"}</span></div>
</main>
</body></html>`;
}

function compare() {
  const W = 1800, H = 740;
  const cell = (c: C, side: "face" | "dos") => `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><div style="width:360px">${raincoatSvg({ c, side, crestHref: CREST, backMark: backMark(c) })}</div><span style="font-size:14px;letter-spacing:.22em;text-transform:uppercase;color:#5B2A86;font-weight:600">${c.name} · ${side}</span></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>@font-face{font-family:Oswald;src:url("${OSWALD}") format("woff2");font-weight:200 700}*{margin:0;padding:0;box-sizing:border-box}html,body{width:${W}px;height:${H}px;overflow:hidden;font-family:Oswald,sans-serif;background:#F4F0F8}</style></head><body>
  <div style="padding:56px 64px 0;display:flex;justify-content:space-between;align-items:flex-end">
    <div><p style="font-size:15px;letter-spacing:.22em;text-transform:uppercase;color:#72499A;font-weight:500">Marchandisage · à choisir</p>
    <h1 style="font-size:52px;font-weight:600;text-transform:uppercase;color:#09070E;line-height:1.1">Nuit ou Blanc&nbsp;?</h1></div>
    <div style="display:flex;gap:20px;align-items:center"><img src="${PHOTO}" style="height:150px;border-radius:12px;opacity:.95"><p style="font-family:Arial,sans-serif;font-size:14px;color:#8E8D96;width:200px;line-height:1.45">Modèle de départ du fournisseur, redessiné aux couleurs de New Valkyria.</p></div>
  </div>
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;padding:20px 40px 0;align-items:center">${cell(NUIT, "face")}${cell(NUIT, "dos")}${cell(BLANC, "face")}${cell(BLANC, "dos")}</div>
  </body></html>`;
}

function matMarks(c: { accent: string; ink: string }) {
  const top = 380 / (runeWidth("NEW VALKYRIA", { tracking: 1.6 }) / 10);
  const bottom = 230 / (runeWidth("VALKYRIA LAB", { tracking: 1.6 }) / 10);
  return {
    topMark: rune("NEW VALKYRIA", { x: 450, y: 58, size: top, color: c.ink, tracking: 1.6, anchor: "middle", weight: 0.16 }),
    bottomMark: rune("VALKYRIA LAB", { x: 450, y: 510, size: bottom, color: c.accent, tracking: 1.6, anchor: "middle", weight: 0.16 })
  };
}

const VIOLET: C = { name: "Violet", body: "#5B2A86", accent: "#C8AAE0", ink: "#FFFFFF", combo: 4 };

function matBoard() {
  const W = 1800, H = 1100;
  const mat = (c: C) => `<figure style="display:flex;flex-direction:column;align-items:center;gap:12px"><div style="width:560px;filter:drop-shadow(0 18px 30px rgba(9,7,14,.22));transform:perspective(1400px) rotateX(18deg)">${trainingMatSvg({ c, ...matMarks(c) })}</div><figcaption style="font-size:15px;letter-spacing:.24em;text-transform:uppercase;color:#5B2A86;font-weight:600">Version ${c.name} · combinaison n° ${c.combo}</figcaption></figure>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Oswald;src:url("${OSWALD}") format("woff2");font-weight:200 700}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;font-family:Oswald,sans-serif}
body{display:grid;grid-template-columns:560px 1fr;background:#F4F0F8}
.side{background:#09070E;color:#fff;padding:64px 56px;display:flex;flex-direction:column;gap:26px}
.eyebrow{font-size:15px;letter-spacing:.22em;text-transform:uppercase;color:#C8AAE0;font-weight:500}
.h{font-size:46px;font-weight:600;text-transform:uppercase;line-height:1.18}
.p{font-family:Arial,sans-serif;font-size:17px;line-height:1.55;color:#C3C2C8}
.li{display:grid;grid-template-columns:28px 1fr;gap:12px;font-family:Arial,sans-serif;font-size:15px;color:#E8D8F5;line-height:1.4}
.n{width:26px;height:26px;border-radius:50%;background:#fff;color:#09070E;font:700 13px/26px Arial,sans-serif;text-align:center}
</style></head><body>
<aside class="side">
  <p class="eyebrow">Marchandisage · Valkyria Lab</p>
  ${runeSvg("NEW VALKYRIA", 46, "#FFFFFF")}
  <h1 class="h">Le tapis<br>d'entraînement</h1>
  <p class="p">Le terrain de la routine à la maison. Sept pastilles numérotées dans l'ordre des gestes, les flèches montrent le chemin du ballon. La joueuse travaille son ball mastery entre deux pratiques.</p>
  <div style="display:grid;gap:12px;margin-top:auto">
    ${[["1", "60 × 90 cm, polyester sur caoutchouc antidérapant, pliable"], ["2", "Impression pleine surface, fond Nuit ou Violet"], ["3", "Lignes et flèches lavande, pastilles blanches numérotées"], ["4", "NEW VALKYRIA en haut, VALKYRIA LAB en bas, terrain en filigrane"]].map(([n, t]) => `<div class="li"><span class="n">${n}</span><span>${t}</span></div>`).join("")}
    <div style="display:flex;gap:14px;align-items:center;margin-top:10px"><img src="${MAT_PHOTO}" style="width:120px;height:120px;object-fit:cover;border-radius:10px;opacity:.9"><p style="font-family:Arial,sans-serif;font-size:13px;color:#8E8D96;line-height:1.45">Modèle de départ du fournisseur, redessiné aux couleurs de New Valkyria.</p></div>
  </div>
</aside>
<main style="padding:56px;display:flex;flex-direction:column;justify-content:center;gap:56px;align-items:center">
  ${mat(NUIT)}${mat(VIOLET)}
</main>
</body></html>`;
}

const ECLAIR: C = { name: "Éclair", body: "#FFFFFF", accent: "#F2B53A", ink: "#09070E", combo: 8 };
const OR: C = { name: "Or", body: "#F2B53A", accent: "#FFFFFF", ink: "#09070E", combo: 8 };
const TURF = `file://${path.join(ROOT, "src/content/image/photos/inscription-cta-547.jpg")}`;

function ball(c: C) {
  const size = 150 / (runeWidth("NEW VALKYRIA", { tracking: 1.5 }) / 10);
  const mark = rune("NEW VALKYRIA", { x: 200, y: 232, size, color: c.ink, tracking: 1.5, anchor: "middle", weight: 0.2 });
  return ballSvg({ c, crestHref: CREST, mark });
}

function ballBoard() {
  const W = 1800, H = 1100;
  const tests = [
    { label: "Gazon", bg: "#2F6B2F" },
    { label: "Nos maillots", bg: "#5B2A86" },
    { label: "Nuit, gymnase sombre", bg: "#09070E" },
    { label: "Lumière du jour", bg: "#E8E6EC" }
  ];
  const big = (c: C) => `<figure style="display:flex;flex-direction:column;align-items:center;gap:14px"><div style="width:400px;filter:drop-shadow(0 26px 30px rgba(9,7,14,.28))">${ball(c)}</div><figcaption style="font-size:16px;letter-spacing:.24em;text-transform:uppercase;color:#5B2A86;font-weight:600">Version ${c.name}</figcaption></figure>`;
  const row = (c: C) => `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px">${tests.map((t) => `<div style="background:${t.bg};border-radius:12px;height:150px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px"><div style="width:96px">${ball(c)}</div><span style="font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:${t.bg === "#E8E6EC" ? "#09070E" : "#FFFFFF"}">${t.label}</span></div>`).join("")}</div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Oswald;src:url("${OSWALD}") format("woff2");font-weight:200 700}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;font-family:Oswald,sans-serif}
body{display:grid;grid-template-columns:560px 1fr;background:#F4F0F8}
.side{background:#09070E;color:#fff;padding:64px 56px;display:flex;flex-direction:column;gap:26px}
.eyebrow{font-size:15px;letter-spacing:.22em;text-transform:uppercase;color:#C8AAE0;font-weight:500}
.h{font-size:46px;font-weight:600;text-transform:uppercase;line-height:1.18}
.p{font-family:Arial,sans-serif;font-size:17px;line-height:1.55;color:#C3C2C8}
.li{display:grid;grid-template-columns:28px 1fr;gap:12px;font-family:Arial,sans-serif;font-size:15px;color:#E8D8F5;line-height:1.4}
.n{width:26px;height:26px;border-radius:50%;background:#F2B53A;color:#09070E;font:700 13px/26px Arial,sans-serif;text-align:center}
.wheel{display:flex;align-items:center;gap:14px;font-size:15px;letter-spacing:.14em;text-transform:uppercase}
.dot{width:44px;height:44px;border-radius:50%}
</style></head><body>
<aside class="side">
  <p class="eyebrow">Marchandisage · le ballon</p>
  ${runeSvg("NEW VALKYRIA", 46, "#FFFFFF")}
  <h1 class="h">Le ballon<br>de l'académie</h1>
  <p class="p">Une couleur contraire à la nôtre : sur le cercle des couleurs, l'opposé du violet, c'est l'or. Le ballon ressort sur le gazon, devant nos maillots et dans chaque photo ou vidéo.</p>
  <div class="wheel"><span class="dot" style="background:#5B2A86"></span>Violet de l'académie<span style="color:#8E8D96">↔</span><span class="dot" style="background:#F2B53A"></span>Or du ballon</div>
  <div style="display:grid;gap:12px;margin-top:auto">
    ${[["1", "Éclats anguleux dans l'esprit du lettrage Valkyria Rune"], ["2", "Écusson au centre, NEW VALKYRIA dessous"], ["3", "Filets nuit : on lit la rotation du ballon à la vidéo"], ["4", "Taille 4 (8 à 12 ans) et taille 5, cousu thermiquement"]].map(([n, t]) => `<div class="li"><span class="n">${n}</span><span>${t}</span></div>`).join("")}
  </div>
</aside>
<main style="padding:48px 56px;display:flex;flex-direction:column;gap:28px;justify-content:center">
  <div style="display:grid;grid-template-columns:1fr 1fr;align-items:center">${big(ECLAIR)}${big(OR)}</div>
  <p style="font-size:15px;letter-spacing:.22em;text-transform:uppercase;color:#72499A;font-weight:600">Test de contraste : est-ce qu'il ressort ?</p>
  ${row(ECLAIR)}${row(OR)}
</main>
</body></html>`;
}

async function shoot(name: string, w: number, h: number, html: string) {
  const file = path.join(TMP, `${name}.html`);
  fs.writeFileSync(file, html);
  const png = path.join(TMP, `${name}.png`);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "--force-device-scale-factor=1", `--window-size=${w},${h}`, "--virtual-time-budget=4000", `--screenshot=${png}`, `file://${file}`], { stdio: "ignore" });
  const { default: sharp } = await import(path.join(ROOT, "node_modules/sharp/lib/index.js"));
  await sharp(png).jpeg({ quality: 90, mozjpeg: true }).toFile(path.join(OUT, `${name}.jpg`));
  console.log("✓", name);
}

if (import.meta.main ?? true) {
  fs.mkdirSync(OUT, { recursive: true });
  await shoot("impermeable-nuit", 1800, 1100, board(NUIT));
  await shoot("impermeable-blanc", 1800, 1100, board(BLANC));
  await shoot("impermeable-choix", 1800, 740, compare());
  await shoot("tapis-choix", 1800, 1100, matBoard());
  await shoot("ballon-choix", 1800, 1100, ballBoard());
}
