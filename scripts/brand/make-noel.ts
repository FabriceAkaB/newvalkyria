// Cartes de Noël et de la nouvelle année (JP, 24 déc. 2026) : un sapin taillé dans la langue du lettrage Valkyria Rune, des ballons en
// guise de boules, l'écusson au sommet. Aucune photo de fille. Deux formats : publication / courriel et story.
// Lancer : node --experimental-strip-types scripts/brand/make-noel.ts (Playwright et Chromium requis)
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { rune } from "../../src/lib/valkyria-rune.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const { chromium } = createRequire(import.meta.url)("playwright");
const C = { nuit: "#09070E", violet: "#5B2A86", mauve: "#72499A", lavande: "#B090C8", douce: "#C8AAE0", blanc: "#FFFFFF" };
const logo = `data:image/svg+xml;base64,${fs.readFileSync(path.join(ROOT, "public/brand/logo-new-valkyria.svg")).toString("base64")}`;
const oswald = `data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, "scripts/brand/fonts/oswald-latin.woff2")).toString("base64")}`;

/** Hasard fixe : la même image à chaque passage. */
function random(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

const ball = (x: number, y: number, r: number) => {
  const pt = (a: number, d: number) => [r * d * Math.sin((a * Math.PI) / 180), -r * d * Math.cos((a * Math.PI) / 180)];
  const poly = (l: number[][]) => l.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");
  const five = [0, 72, 144, 216, 288];
  const edge = five.map((a) => `<polygon points="${poly([pt(a, 0.7), pt(a - 17, 0.86), pt(a - 13, 1), pt(a + 13, 1), pt(a + 17, 0.86)])}" fill="${C.violet}"/><path d="M${pt(a, 0.38).join(" ")}L${pt(a, 0.7).join(" ")}M${pt(a + 17, 0.86).join(" ")}L${pt(a + 55, 0.86).join(" ")}" stroke="${C.violet}" stroke-width="${r * 0.07}"/>`).join("");
  return `<g transform="translate(${x} ${y})"><circle r="${r * 2.1}" fill="url(#glow)"/><circle r="${r}" fill="#fff"/>${edge}<polygon points="${poly(five.map((a) => pt(a, 0.38)))}" fill="${C.violet}"/><circle r="${r}" fill="url(#shade)"/></g>`;
};

function card(W: number, H: number, top: number, foot: number) {
  const cx = W / 2, rnd = random(24122026);
  // Cinq étages en V renversé ; les balles pendent aux pointes.
  const tiers = [0, 1, 2, 3, 4].map((i) => ({ apex: top + 128 + i * 88, half: 120 + i * 58, drop: 128 + i * 15 }));
  const tree = [...tiers].reverse().map((t) => {
    const y = t.apex + t.drop, n = t.half;
    return `<path d="M${cx} ${t.apex}L${cx + n} ${y}L${cx + n * 0.5} ${y - 16}L${cx} ${y + 24}L${cx - n * 0.5} ${y - 16}L${cx - n} ${y}Z" fill="url(#tree)"/>
      <path d="M${cx} ${t.apex}L${cx + n} ${y}L${cx + n * 0.5} ${y - 16}L${cx} ${y + 24}Z" fill="${C.nuit}" opacity=".24"/>
      <path d="M${cx - n} ${y}L${cx} ${t.apex}L${cx + n} ${y}" fill="none" stroke="#fff" stroke-width="9" stroke-linejoin="miter"/>`;
  }).join("");
  const balls = tiers.map((t, i) => [ball(cx - t.half, t.apex + t.drop + 14, 19 + i * 1.5), ball(cx + t.half, t.apex + t.drop + 14, 19 + i * 1.5)].join("")).join("");
  const last = tiers[4], ground = last.apex + last.drop + 62;
  const snow = Array.from({ length: Math.round((W * H) / 7500) }, () => {
    const x = rnd() * W, y = rnd() * H, r = 1.5 + rnd() ** 3 * 6;
    return `<path d="M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z" fill="#fff" opacity="${(0.25 + rnd() * 0.55).toFixed(2)}"/>`;
  }).join("");
  const rays = Array.from({ length: 15 }, (_, i) => { const x = (i / 14) * W * 1.3 - W * 0.15; return `<path d="M${cx} ${top + 40}L${x - 26} ${ground}L${x + 26} ${ground}Z" fill="${C.lavande}" opacity="${i % 2 ? 0.05 : 0.09}"/>`; }).join("");
  const crestH = 188, crestW = (crestH * 707.52) / 771.16;
  const title = ground + 92;
  return `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Oswald;src:url(${oswald});font-weight:200 700}*{margin:0}svg{display:block}text{font-family:Oswald;text-anchor:middle}</style>
  <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><radialGradient id="sky" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${top + 330}" r="${W * 0.85}"><stop offset="0" stop-color="${C.mauve}"/><stop offset=".45" stop-color="#3F2361"/><stop offset="1" stop-color="${C.nuit}"/></radialGradient>
  <linearGradient id="tree" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.lavande}"/><stop offset="1" stop-color="${C.violet}"/></linearGradient>
  <radialGradient id="glow"><stop offset=".4" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <radialGradient id="shade" cx=".35" cy=".3" r=".8"><stop offset=".5" stop-color="${C.nuit}" stop-opacity="0"/><stop offset="1" stop-color="${C.nuit}" stop-opacity=".4"/></radialGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>${rays}${snow}
  <path d="M0 ${ground - 4}L${W * 0.28} ${ground - 26}L${cx} ${ground - 8}L${W * 0.74} ${ground - 30}L${W} ${ground - 6}V${H}H0Z" fill="${C.nuit}"/>
  <path d="M0 ${ground - 4}L${W * 0.28} ${ground - 26}L${cx} ${ground - 8}L${W * 0.74} ${ground - 30}L${W} ${ground - 6}" fill="none" stroke="#fff" stroke-width="8"/>
  <rect x="${cx - 26}" y="${last.apex + last.drop}" width="52" height="${ground - last.apex - last.drop - 12}" fill="${C.lavande}"/>
  ${tree}${balls}
  <circle cx="${cx}" cy="${top + 94}" r="215" fill="url(#glow)" opacity=".95"/>
  <image href="${logo}" x="${cx - crestW / 2}" y="${top}" width="${crestW}" height="${crestH}"/>
  ${rune("JOYEUX NOËL", { x: cx, y: title, size: 112, weight: 0.13, tracking: 2.6, anchor: "middle", color: C.blanc })}
  <text x="${cx}" y="${title + 206}" font-size="42" font-weight="500" fill="${C.douce}">De toute l’équipe New Valkyria</text>
  <text x="${cx}" y="${title + 262}" font-size="32" font-weight="400" fill="#fff">À nos joueuses, à nos familles et à notre staff</text>
  ${foot ? `<text x="${cx}" y="${H - foot}" font-size="30" fill="${C.lavande}">newvalkyria.com</text>` : ""}</svg>`;
}

/** Bonne année : 2027 en lettrage, un ballon à la place du zéro, des feux d'artifice en traits droits. */
function yearCard(W: number, H: number, top: number, foot: number) {
  const cx = W / 2, rnd = random(1012027), mid = top + 560;
  const burst = (x: number, y: number, r: number, n: number, color: string) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, k = i % 2 ? 0.68 : 1, c = Math.cos(a), s = Math.sin(a);
    const ex = x + c * r * k, ey = y + s * r * k, d = i % 2 ? 6 : 9;
    return `<path d="M${x + c * r * 0.26} ${y + s * r * 0.26}L${x + c * r * k * 0.86} ${y + s * r * k * 0.86}" stroke="${color}" stroke-width="${i % 2 ? 4 : 6}"/><path d="M${ex} ${ey - d}L${ex + d} ${ey}L${ex} ${ey + d}L${ex - d} ${ey}Z" fill="#fff"/>`;
  }).join("");
  const dust = Array.from({ length: Math.round((W * H) / 9000) }, () => {
    const x = rnd() * W, y = rnd() * H, r = 1.5 + rnd() ** 3 * 5;
    return `<path d="M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z" fill="${rnd() > 0.5 ? "#fff" : C.lavande}" opacity="${(0.2 + rnd() * 0.5).toFixed(2)}"/>`;
  }).join("");
  const S = 300, digit = (t: string, x: number) => rune(t, { x, y: mid - S / 2, size: S, weight: 0.15, anchor: "middle" });
  const title = mid + 245, crestH = 210, crestW = (crestH * 707.52) / 771.16;
  return `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Oswald;src:url(${oswald});font-weight:200 700}*{margin:0}svg{display:block}text{font-family:Oswald;text-anchor:middle}</style>
  <svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><radialGradient id="sky" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${mid - 60}" r="${W * 0.8}"><stop offset="0" stop-color="${C.mauve}"/><stop offset=".45" stop-color="#3F2361"/><stop offset="1" stop-color="${C.nuit}"/></radialGradient>
  <radialGradient id="glow"><stop offset=".4" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <radialGradient id="shade" cx=".35" cy=".3" r=".8"><stop offset=".5" stop-color="${C.nuit}" stop-opacity="0"/><stop offset="1" stop-color="${C.nuit}" stop-opacity=".4"/></radialGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>${dust}
  ${burst(205, top + 190, 165, 20, C.lavande)}${burst(W - 205, top + 170, 185, 20, C.douce)}
  <circle cx="${cx}" cy="${top + 130}" r="225" fill="url(#glow)" opacity=".95"/>
  <image href="${logo}" x="${cx - crestW / 2}" y="${top + 20}" width="${crestW}" height="${crestH}"/>
  ${digit("2", cx - 375)}${ball(cx - 118, mid, 138)}${digit("2", cx + 145)}${digit("7", cx + 385)}
  ${rune("BONNE ANNÉE", { x: cx, y: title, size: 100, weight: 0.13, tracking: 2.6, anchor: "middle" })}
  <text x="${cx}" y="${title + 188}" font-size="42" font-weight="500" fill="${C.douce}">De toute l’équipe New Valkyria</text>
  <text x="${cx}" y="${title + 244}" font-size="32" fill="#fff">À nos joueuses, à nos familles et à notre staff</text>
  ${foot ? `<text x="${cx}" y="${H - foot}" font-size="30" fill="${C.lavande}">newvalkyria.com</text>` : ""}</svg>`;
}

const browser = await chromium.launch();
for (const [file, W, H, top, foot, draw] of [["noel-2026.jpg", 1080, 1350, 118, 0, card], ["noel-2026-story.jpg", 1080, 1920, 380, 290, card], ["bonne-annee-2027.jpg", 1080, 1350, 90, 0, yearCard], ["bonne-annee-2027-story.jpg", 1080, 1920, 340, 290, yearCard]] as const) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(draw(W, H, top, foot));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(ROOT, "public/brand/reseaux", file), type: "jpeg", quality: 90 });
  console.log("✓", file);
}
await browser.close();
