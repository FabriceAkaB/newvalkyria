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

/* ── Reflets Instagram 1080 × 1920 (JP, 9 déc. 2026 : « un truc qui nous ressemble », pas les icônes de tout le
 *  monde). Chaque pictogramme est dessiné dans la langue du lettrage Valkyria Rune : traits droits, angles vifs,
 *  le O en losange, aucune courbe. Au-dessus, les trois étoiles de l'écusson ; derrière, la lueur mauve (n° 6). ── */
const ICONS: Record<string, string> = {
  // Ballon taillé comme le O du lettrage : l'essai gratuit
  essai: `<path d="M50,12 L82,31 L82,69 L50,88 L18,69 L18,31 Z"/><path d="M50,36 L63,50 L50,64 L37,50 Z"/><path d="M50,12 L50,36 M82,31 L63,50 M82,69 L63,50 M50,88 L50,64 M18,69 L37,50 M18,31 L37,50"/>`,
  // Étoile de l'écusson : les avis des parents
  avis: `<path d="M50,12 L60.6,36.4 L86,39.6 L67.2,57 L72,82 L50,69.5 L28,82 L32.8,57 L14,39.6 L39.4,36.4 Z"/>`,
  // Les marches qui montent : les progrès
  progres: `<path d="M14,84 L34,84 L34,64 L54,64 L54,44 L74,44 L74,24"/><path d="M62,30 L74,16 L86,30"/>`,
  // Cône : une pratique
  pratique: `<path d="M40,16 L60,16 L78,78 L22,78 Z"/><path d="M33,46 L67,46"/><path d="M12,88 L88,88"/>`,
  // Sifflet taillé : les coachs
  coachs: `<path d="M14,42 L58,42 L80,54 L80,72 L64,84 L46,84 L34,72 L34,56 L14,56 Z"/><path d="M57,58 L64,63 L57,68 L50,63 Z"/><path d="M26,30 L20,18 M40,28 L40,14 M54,30 L60,18"/>`,
  // Soleil en losange : l'été 2027
  ete: `<path d="M50,30 L70,50 L50,70 L30,50 Z"/><path d="M50,8 L50,20 M50,80 L50,92 M8,50 L20,50 M80,50 L92,50 M20,20 L29,29 M71,71 L80,80 M20,80 L29,71 M71,29 L80,20"/>`,
  // Point d'interrogation en lettrage : les questions
  faq: `<path d="M30,30 L50,14 L70,30 L70,44 L50,58 L50,68"/><path d="M50,80 L55,85 L50,90 L45,85 Z"/>`
};

const CREST_STARS = (() => {
  const star = (cx: number, cy: number, r: number) => {
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.42 : r; pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`); }
    return `<polygon points="${pts.join(" ")}"/>`;
  };
  return `<svg width="440" height="132" viewBox="0 0 300 90" style="position:absolute;left:320px;top:540px" fill="${C.douce}">${star(70, 54, 26)}${star(150, 36, 34)}${star(230, 54, 26)}</svg>`;
})();

async function highlight(file: string, icon: keyof typeof ICONS) {
  const W = 1080, H = 1920;
  const html = page(W, H, `
    <div class="bg" style="background:radial-gradient(circle at 50% 50%,${C.mauve} 0,#3F2361 30%,#100E21 58%,${C.nuit} 80%)"></div>
    ${CREST_STARS}
    <svg viewBox="0 0 100 100" width="540" height="540" style="position:absolute;left:270px;top:720px;overflow:visible" fill="none" stroke="${C.blanc}" stroke-width="5" stroke-linecap="square" stroke-linejoin="miter">${ICONS[icon]}</svg>`);
  await save(shoot(file, W, H, html), file);
}

/* ── Photo de profil 720 × 720 : le nouvel écusson (vectoriel, public/brand/logo-new-valkyria.svg) sur blanc,
 *  tenu dans le cercle que coupent Instagram, Facebook, YouTube, TikTok et Google. ── */
async function profile() {
  const W = 720, H = 720;
  const svg = `file://${path.join(ROOT, "public/brand/logo-new-valkyria.svg")}`;
  const html = page(W, H, `<div class="bg" style="background:#FFFFFF"></div>
    <img src="${svg}" style="position:absolute;left:50%;top:50%;height:520px;transform:translate(-50%,-50%)">`);
  const png = shoot("profil", W, H, html);
  await save(png, "photo-profil.png");
  fs.copyFileSync(path.join(OUT, "photo-profil.png"), path.join(ROOT, "public/logo-carre.png"));
  console.log("✓ public/logo-carre.png");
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


/* ── Couverture Google (JP, 10 déc. 2026 : « le logo de l'académie en premier ») 1200 × 675 : le logo
   au centre sur fond nuit, rien près des bords (Google recadre). Sortie dans public/brand/google. ── */
async function googleLogoCover() {
  const W = 1200, H = 675;
  const LOGO = `file://${path.join(ROOT, "public/logo.png")}`;
  const html = page(W, H, `
    <div class="bg" style="background:radial-gradient(circle at 50% 45%,${C.violet} 0%,${C.nuit} 62%)"></div>
    <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">
      <img src="${LOGO}" style="height:500px;width:auto;display:block;filter:drop-shadow(0 10px 30px rgba(0,0,0,.45))">
    </div>`);
  const png = shoot("google-cover", W, H, html);
  const { default: sharp } = await import(path.join(ROOT, "node_modules/sharp/lib/index.js"));
  await sharp(png).jpeg({ quality: 90, mozjpeg: true }).toFile(path.join(ROOT, "public/brand/google/0-couverture-logo.jpg"));
  console.log("✓ google/0-couverture-logo.jpg");
}

fs.mkdirSync(OUT, { recursive: true });
if (process.argv.includes("--google")) { await googleLogoCover(); process.exit(0); }
await facebookCover();
await youtubeBanner();
for (const [file, icon] of [["reflet-essai.png", "essai"], ["reflet-avis.png", "avis"], ["reflet-progres.png", "progres"], ["reflet-pratique.png", "pratique"], ["reflet-coachs.png", "coachs"], ["reflet-ete-2027.png", "ete"], ["reflet-faq.png", "faq"]] as const) {
  await highlight(file, icon);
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
await profile();
await specimen();
fs.rmSync(TMP, { recursive: true, force: true });

// Variables CSS de la charte, pour le site (même contenu que brandTokensCss, vérifié par le test).
const { brandTokensCss } = await import("../../src/lib/brand-identity.ts");
fs.writeFileSync(path.join(ROOT, "public/brand/valkyria-tokens.css"), brandTokensCss() + "\n");
console.log("✓ valkyria-tokens.css");
