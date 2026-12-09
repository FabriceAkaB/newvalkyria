// Fabrique les images de marque des réseaux (JP, 9 déc. 2026) dans public/brand/reseaux, à partir de
// src/lib/brand-identity.ts (couleurs) et src/lib/valkyria-rune.ts (lettrage). Rendu par Chrome sans fenêtre.
// Lancer : node scripts/brand/make-social.ts   (Node 24 lit le TypeScript directement)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { rune, runeWidth } from "../../src/lib/valkyria-rune.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT = path.join(ROOT, "public/brand/reseaux");
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR ?? "/tmp", "nv-brand-"));
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PHOTO = (f: string) => `file://${path.join(ROOT, "src/content/image/photos", f)}`;
const OSWALD = `file://${path.join(ROOT, "scripts/brand/fonts/oswald-latin.woff2")}`;

const C = { nuit: "#09070E", violet: "#5B2A86", mauve: "#72499A", lavande: "#B090C8", douce: "#C8AAE0", blanc: "#FFFFFF" };

/** Un titre en lettrage, dans son propre <svg> (taille exacte), pour le placer en HTML. */
function runeSvg(text: string, size: number, color: string = C.blanc, weight = 0.15, tracking = 1.7): string {
  const sw = size * weight;
  const w = runeWidth(text, { tracking }) * (size / 10) + sw * 2;
  const h = size + sw * 2 + size * 0.35;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(0)}" height="${h.toFixed(0)}" style="display:block;overflow:visible">${rune(text, { x: sw, y: sw + size * 0.3, size, color, weight, tracking })}</svg>`;
}

const page = (w: number, h: number, body: string) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Oswald;src:url("${OSWALD}") format("woff2");font-weight:200 700}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${w}px;height:${h}px;overflow:hidden;background:${C.nuit};font-family:Oswald,sans-serif;color:#fff}
.bg{position:absolute;inset:0;background-size:cover;background-position:center}
.sub{font-weight:500;text-transform:uppercase;letter-spacing:.14em}
.pill{display:inline-block;background:${C.lavande};color:${C.nuit};font-weight:600;text-transform:uppercase;letter-spacing:.12em;border-radius:999px}
</style></head><body>${body}</body></html>`;

function shoot(name: string, w: number, h: number, html: string) {
  const file = path.join(TMP, `${name}.html`);
  fs.writeFileSync(file, html);
  const png = path.join(TMP, `${name}.png`);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "--force-device-scale-factor=1", `--window-size=${w},${h}`, "--virtual-time-budget=4000", `--screenshot=${png}`, `file://${file}`], { stdio: "ignore" });
  return png;
}

async function save(png: string, out: string) {
  const { default: sharp } = await import(path.join(ROOT, "node_modules/sharp/lib/index.js"));
  const dest = path.join(OUT, out);
  if (out.endsWith(".jpg")) await sharp(png).jpeg({ quality: 88, mozjpeg: true }).toFile(dest);
  else await sharp(png).png({ compressionLevel: 9 }).toFile(dest);
  console.log("✓", out);
}

/* ── Couverture Facebook 1640 × 624 : tout le texte au centre (le téléphone coupe les côtés). ── */
async function facebookCover() {
  const W = 1640, H = 624;
  const html = page(W, H, `
    <div class="bg" style="background-image:url('${PHOTO("inscription-cta-547.jpg")}');background-position:center 40%"></div>
    <div class="bg" style="background:linear-gradient(180deg,rgba(9,7,14,.55),rgba(9,7,14,.82) 60%,rgba(9,7,14,.92))"></div>
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding-bottom:30px">
      ${runeSvg("NEW VALKYRIA", 104)}
      <p class="sub" style="font-size:34px;color:${C.douce}">École de soccer 100 % filles · 8 à 14 ans</p>
      <p class="sub" style="font-size:24px;color:rgba(255,255,255,.75);letter-spacing:.22em">Sainte-Thérèse · Prévost · Terrebonne</p>
      <span class="pill" style="font-size:22px;padding:12px 28px;margin-top:8px">Essai gratuit · newvalkyria.com</span>
    </div>`);
  await save(shoot("fb", W, H, html), "facebook-couverture.jpg");
}

/* ── Bannière YouTube 2560 × 1440 : zone sûre 1546 × 423 au centre (vue sur tous les appareils). ── */
async function youtubeBanner() {
  const W = 2560, H = 1440;
  const html = page(W, H, `
    <div class="bg" style="background-image:url('${PHOTO("inscription-year-2016.jpg")}');background-position:center 35%"></div>
    <div class="bg" style="background:radial-gradient(ellipse 70% 45% at 50% 50%,rgba(9,7,14,.82),rgba(9,7,14,.55) 70%,rgba(9,7,14,.7))"></div>
    <div style="position:absolute;left:${(W - 1546) / 2}px;top:${(H - 423) / 2}px;width:1546px;height:423px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px">
      ${runeSvg("NEW VALKYRIA", 128)}
      <p class="sub" style="font-size:40px;color:${C.douce}">École de soccer 100 % filles · 8 à 14 ans</p>
      <p class="sub" style="font-size:28px;color:rgba(255,255,255,.78);letter-spacing:.22em">Pratiques · Matchs · Progression · Conseils aux parents</p>
    </div>`);
  await save(shoot("yt", W, H, html), "youtube-banniere.jpg");
}

/* ── Reflets Instagram 1080 × 1920 : le mot au centre du cercle. ── */
async function highlight(file: string, word: string) {
  const W = 1080, H = 1920;
  // Le mot tient dans le cercle visible (environ 520 px de large).
  const size = Math.min(140, Math.floor(500 / (runeWidth(word) / 10)));
  const html = page(W, H, `
    <div class="bg" style="background:radial-gradient(circle at 50% 50%,${C.mauve} 0,${C.violet} 22%,${C.nuit} 46%)"></div>
    <div style="position:absolute;left:50%;top:50%;width:620px;height:620px;transform:translate(-50%,-50%);border:6px solid ${C.lavande};border-radius:50%"></div>
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px">
      ${runeSvg("O", 70, C.douce, 0.16)}
      ${runeSvg(word, size)}
    </div>`);
  await save(shoot(file, W, H, html), file);
}

/* ── Publications épinglées 1080 × 1350 : photo sombre, gros titre en lettrage, une ligne en lavande. ── */
async function pinned(file: string, photo: string, pos: string, lines: string[], sub: string, tag: string, quote?: { text: string; who: string }) {
  const W = 1080, H = 1350;
  const big = lines.map((l) => runeSvg(l, 150)).join("");
  const html = page(W, H, `
    <div class="bg" style="background-image:url('${PHOTO(photo)}');background-position:${pos}"></div>
    <div class="bg" style="background:linear-gradient(180deg,rgba(9,7,14,.35) 0%,rgba(9,7,14,.15) 30%,rgba(9,7,14,.88) 66%,rgba(9,7,14,.97))"></div>
    <div style="position:absolute;left:64px;right:64px;top:56px;display:flex;justify-content:space-between;align-items:center">
      ${runeSvg("NEW VALKYRIA", 30)}
      <p class="sub" style="font-size:22px;color:rgba(255,255,255,.8)">newvalkyria.com</p>
    </div>
    <div style="position:absolute;left:64px;right:64px;bottom:70px;display:flex;flex-direction:column;gap:14px">
      <div style="display:flex;flex-direction:column;gap:2px">${big}</div>
      <p class="sub" style="font-size:34px;color:${C.douce};letter-spacing:.08em">${sub}</p>
      ${quote ? `<p style="font-size:34px;line-height:1.3;font-weight:400;color:#fff;margin-top:8px">« ${quote.text} »</p><p class="sub" style="font-size:20px;color:rgba(255,255,255,.7)">${quote.who}</p>` : ""}
      <div style="display:flex;align-items:center;gap:18px;margin-top:10px"><span style="width:64px;height:5px;background:${C.lavande}"></span><p class="sub" style="font-size:24px;color:rgba(255,255,255,.85)">${tag}</p></div>
    </div>`);
  await save(shoot(file, W, H, html), file);
}

/* ── Couverture de reel 1080 × 1920 (comme la grille de Footie Elite) : titre en bande lavande en haut, lisible
   dans la grille carrée (zone 1080 × 1350 au centre), photo sombre dessous. ── */
async function reelCover(file: string, photo: string, pos: string, title: string, kicker: string) {
  const W = 1080, H = 1920;
  const html = page(W, H, `
    <div class="bg" style="background-image:url('${PHOTO(photo)}');background-position:${pos}"></div>
    <div class="bg" style="background:linear-gradient(180deg,rgba(9,7,14,.55),rgba(9,7,14,.1) 45%,rgba(9,7,14,.75))"></div>
    <div style="position:absolute;left:60px;right:60px;top:330px;display:flex;flex-direction:column;align-items:flex-start;gap:0">
      <div style="background:${C.lavande};padding:22px 30px 14px">${runeSvg(title, 92, C.nuit, 0.16)}</div>
      <p class="sub" style="background:${C.nuit};color:#fff;font-size:34px;padding:10px 30px">${kicker}</p>
    </div>
    <div style="position:absolute;left:60px;bottom:330px">${runeSvg("NEW VALKYRIA", 30)}</div>`);
  await save(shoot(file, W, H, html), file);
}

/* ── Planche du lettrage. ── */
async function specimen() {
  const W = 1600, H = 1100;
  const html = page(W, H, `
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px">
      ${runeSvg("NEW VALKYRIA", 130)}
      ${runeSvg("2027", 170, C.douce)}
      ${runeSvg("ABCDEFGHIJKLMNO", 78)}
      ${runeSvg("PQRSTUVWXYZ ÉÈÀÇ", 78)}
      ${runeSvg("0123456789 %-+!?", 78)}
      <p class="sub" style="font-size:26px;color:${C.lavande}">Lettrage Valkyria Rune · dessiné pour New Valkyria</p>
    </div>`);
  await save(shoot("spec", W, H, html), "lettrage-valkyria-rune.png");
}

fs.mkdirSync(OUT, { recursive: true });
await facebookCover();
await youtubeBanner();
for (const [file, word] of [["reflet-resultats.png", "RÉSULTATS"], ["reflet-essai.png", "ESSAI"], ["reflet-programmes.png", "PROGRAMMES"], ["reflet-matchs.png", "MATCHS"], ["reflet-parents.png", "PARENTS"], ["reflet-ete-2027.png", "ÉTÉ 2027"], ["reflet-equipe.png", "ÉQUIPE"]] as const) {
  await highlight(file, word);
}
await pinned("instagram-epingle-1-essai.jpg", "DSC05480.jpg", "45% 30%", ["ESSAI", "GRATUIT"], "Une vraie pratique avec son groupe d'âge", "Sans engagement · lien en bio");
await pinned("instagram-epingle-2-filles.jpg", "DSC02229.jpg", "50% 20%", ["100 %", "FILLES"], "Un soccer pensé pour elles · 8 à 14 ans", "Sainte-Thérèse · Prévost · Terrebonne");
await pinned("instagram-epingle-3-parents.jpg", "HLT-mental.jpg", "40% 5%", ["ILS EN", "PARLENT"], "Ce que disent les familles", "Essai gratuit · lien en bio", {
  text: "Vous faites plus que former des joueuses de soccer, vous formez des futures femmes.",
  who: "Benoit Cousineau, père d'une joueuse"
});
await reelCover("couverture-reel-geste.jpg", "inscription-year-2015.jpg", "55% 50%", "LE GESTE", "Ball mastery · le geste du jour");
await reelCover("couverture-reel-match.jpg", "inscription-year-2014-2013.jpg", "50% 40%", "JOUR DE MATCH", "On ne lâche rien");
await reelCover("couverture-reel-progres.jpg", "DSC03078.jpg", "50% 45%", "AVANT / APRÈS", "Sa progression en une saison");
fs.copyFileSync(path.join(ROOT, "public/logo-carre.png"), path.join(OUT, "photo-profil.png"));
console.log("✓ photo-profil.png");
await specimen();
fs.rmSync(TMP, { recursive: true, force: true });

// Variables CSS de la charte, pour le site (même contenu que brandTokensCss, vérifié par le test).
const { brandTokensCss } = await import("../../src/lib/brand-identity.ts");
fs.writeFileSync(path.join(ROOT, "public/brand/valkyria-tokens.css"), brandTokensCss() + "\n");
console.log("✓ valkyria-tokens.css");
