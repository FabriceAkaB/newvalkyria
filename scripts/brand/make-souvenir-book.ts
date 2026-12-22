// Livre souvenir de la saison (JP, 22 déc. 2026) : un livre A5 de 20 pages par joueuse, imprimé et remis dans sa boîte.
// Lancer : node scripts/brand/make-souvenir-book.ts <fiche.json> <sortie.pdf>
// fiche.json : { prenom, numero, saison, groupe, chiffres: [[valeur, libellé]…], motJP, motCoach, photos: { couverture: "/chemin.jpg", … } }
// Sans photo, le cadre reste vide avec son étiquette : un modèle à montrer, jamais une fausse photo ni un faux chiffre.
// Photos : seulement une joueuse dont la famille a donné l'autorisation. Fiches et photos restent HORS du dépôt.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { rune, runeWidth } from "../../src/lib/valkyria-rune.ts";

interface Fiche { prenom: string; numero: string; saison: string; groupe?: string; chiffres?: [string, string][]; motJP?: string; motCoach?: string; photos?: Record<string, string> }
const ROOT = path.resolve(import.meta.dirname, "../..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const f: Fiche = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const OUT = path.resolve(process.argv[3]);
const url = (p: string) => `file://${path.isAbsolute(p) ? p : path.join(ROOT, p)}`;
const CREST = url("docs/marketing/ecusson-new-valkyria.png");
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Mot en Valkyria Rune, ramené à la largeur voulue (en mm). */
function mot(text: string, wmm: number, color: string, extra: { weight?: number; max?: number; style?: string } = {}): string {
  const tr = 2.4, w = runeWidth(text, { tracking: tr }) + 3, h = 16;
  const width = Math.min(wmm, extra.max ? (extra.max * w) / h : wmm);
  return `<svg viewBox="-1.5 -4.5 ${w} ${h}" style="width:${width}mm;display:block;overflow:visible;${extra.style ?? ""}">${rune(text, { x: 0, y: 0, size: 10, color, tracking: tr, ...(extra.weight ? { weight: extra.weight } : {}) })}</svg>`;
}
const photo = (key: string, label: string, style: string) => {
  const p = f.photos?.[key];
  return p && fs.existsSync(p)
    ? `<div class="ph" style="${style};background-image:url('${url(p)}')"></div>`
    : `<div class="ph vide" style="${style}"><span>${esc(label)}</span></div>`;
};
const N = esc(f.numero);
/** Le décor de l'affiche de JP : numéro géant au trait, bandes de lumière en biais, brume violette. */
const decor = (flip = false) => `<svg class="decor" viewBox="0 0 148 210" preserveAspectRatio="none" ${flip ? 'style="transform:scaleX(-1)"' : ""}><defs><linearGradient id="b" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#B090C8" stop-opacity="0"/><stop offset=".55" stop-color="#B090C8" stop-opacity=".34"/><stop offset="1" stop-color="#D9C8E8" stop-opacity=".62"/></linearGradient><radialGradient id="m" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#5B2A86" stop-opacity=".75"/><stop offset="1" stop-color="#5B2A86" stop-opacity="0"/></radialGradient></defs><ellipse cx="40" cy="120" rx="110" ry="80" fill="url(#m)"/><path d="M-5 150 L153 62 L153 84 L-5 160Z" fill="url(#b)"/><path d="M30 192 L153 118 L153 146 L52 194Z" fill="url(#b)" opacity=".75"/></svg>`;
const geant = (op = 0.45) => `<div class="geant" style="opacity:${op}">${mot(N, 150, "#A878D0", { weight: 0.016 })}</div>`;
const titre = (t: string, dark = true) => `<div class="titre">${mot(t, 104, dark ? "#fff" : "#2A1244", { max: 15 })}</div>`;
const lignes = (n: number) => `<div class="lignes">${"<i></i>".repeat(n)}</div>`;
const page = (body: string, cls = "nuit") => `<section class="${cls}">${body}</section>`;
const chiffres = f.chiffres ?? [["—", "pratiques"], ["—", "matchs"], ["—", "fois championne du jour"], ["—", "nouvelles amies"]];

const pages = [
  // couverture
  page(`${decor()}${geant()}${photo("couverture", "Son portrait", "right:-1mm;top:16mm;width:80mm;height:140mm")}
    <div style="position:absolute;left:11mm;top:18mm">${mot(f.prenom.toUpperCase(), 52, "#F3ECE2", { max: 21, weight: 0.17 })}${mot(N, 56, "#F3ECE2", { max: 62, weight: 0.2, style: "margin-top:-2mm" })}</div>
    <img src="${CREST}" style="position:absolute;right:10mm;bottom:10mm;height:34mm"><div style="position:absolute;left:11mm;bottom:12mm">${mot("MA SAISON", 56, "#fff")}<p class="petit">${esc(f.saison)}</p></div>`),
  page(`<div class="centre"><p class="note">Ce livre appartient à</p>${mot(f.prenom.toUpperCase(), 70, "#5B2A86", { max: 20 })}<p class="note">${f.groupe ? `${esc(f.groupe)} · ` : ""}Saison ${esc(f.saison)}</p></div>`, "creme"),
  page(`${titre("LE MOT DE JP", false)}<div class="texte">${f.motJP ? `<p>${esc(f.motJP)}</p>` : `<p class="aecrire">Le mot de JP, écrit pour elle.</p>${lignes(12)}`}</div>`, "creme"),
  page(`${photo("equipe", "La photo de son équipe", "inset:-1mm")}`),
  page(`${decor(true)}${titre("MON ÉQUIPE")}<div class="bas"><p class="petit">Les prénoms de mes coéquipières</p>${lignes(9)}</div>`),
  page(`${photo("action1", "En action, pleine page", "inset:-1mm")}`),
  page(`${decor()}${photo("action2", "En action", "left:12mm;top:14mm;width:124mm;height:86mm")}${photo("action3", "Un sourire", "left:12mm;top:106mm;width:59mm;height:78mm")}${photo("action4", "Avec le ballon", "left:77mm;top:106mm;width:59mm;height:78mm")}`),
  page(`${decor(true)}${geant(0.22)}${titre("MA SAISON EN CHIFFRES")}<div class="chiffres">${chiffres.slice(0, 4).map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join("")}</div>`),
  page(`${photo("dos", "De dos, son prénom et son numéro", "inset:-1mm")}`),
  page(`${titre("MON PROGRÈS", false)}${photo("avant", "Début de saison", "left:12mm;top:44mm;width:59mm;height:100mm")}${photo("apres", "Fin de saison", "left:77mm;top:44mm;width:59mm;height:100mm")}<div class="bas"><p class="note">Le geste que je réussis maintenant</p>${lignes(3)}</div>`, "creme"),
  page(`${titre("MON SUPER POUVOIR", false)}<div class="texte"><p class="note">Ce que ma coach a vu en moi cette saison</p>${lignes(11)}</div>`, "creme"),
  page(`${photo("match", "Un jour de match", "inset:-1mm")}`),
  page(`${decor()}${titre("MON PLUS BEAU MATCH")}<div class="bas"><p class="petit">Contre qui, et ce que je n'oublierai jamais</p>${lignes(11)}</div>`),
  page(`${decor(true)}${photo("champ1", "Championne du jour", "left:12mm;top:14mm;width:124mm;height:90mm")}${photo("champ2", "Avec son groupe", "left:12mm;top:110mm;width:124mm;height:76mm")}`),
  page(`${titre("LE MOT DE MA COACH", false)}<div class="texte">${f.motCoach ? `<p>${esc(f.motCoach)}</p>` : `<p class="aecrire">Écrit à la main par sa coach.</p>${lignes(12)}`}</div>`, "creme"),
  page(`${titre("SIGNATURES", false)}<p class="note" style="margin:0 12mm">Fais signer tes coéquipières le dernier jour.</p>`, "creme"),
  page(`<div style="height:100%"></div>`, "creme"),
  page(`${titre("MES RÊVES", false)}<div class="texte"><p class="note">L'an prochain, je veux…</p>${lignes(5)}<p class="note" style="margin-top:9mm">Dans dix ans, je me vois…</p>${lignes(5)}</div>`, "creme"),
  page(`${photo("finale", "La plus belle photo de sa saison", "inset:-1mm")}`),
  // dos du livre
  page(`${decor()}${geant(0.22)}<div class="centre"><img src="${CREST}" style="height:62mm"><p class="petit" style="margin-top:9mm;font-size:12pt">La suite s'écrit avec toi.</p></div>`)
];
const font = url("scripts/brand/fonts/oswald-latin.woff2");
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Oswald;src:url('${font}');font-weight:200 700}
@page{size:148mm 210mm;margin:0}*{box-sizing:border-box}body{margin:0;font-family:Oswald,sans-serif;-webkit-print-color-adjust:exact}
section{position:relative;width:148.4mm;height:210mm;overflow:hidden;break-after:page}section:last-child{break-after:auto}
.nuit{background:#120B1E;color:#fff}.creme{background:#F5F0E8;color:#2A1244}
.decor{position:absolute;inset:0;width:100%;height:100%}.geant{position:absolute;left:-8mm;top:4mm}.geant svg{width:170mm!important}
.ph{position:absolute;background-size:cover;background-position:center 25%}
.vide{background:linear-gradient(150deg,#4a2a6b,#2b1842 60%,#3b2158);border:.35mm dashed #B090C8;display:grid;place-items:center}
.vide span{font-size:12pt;color:#E3D6EF;letter-spacing:.04em;text-align:center;padding:4mm}
.creme .vide{background:#E6DCEC}.creme .vide span{color:#5B2A86}
.titre{position:absolute;left:12mm;top:16mm}.creme .titre{position:static;padding:16mm 12mm 6mm}
.centre{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5mm;text-align:center}
.petit{margin:1mm 0 0;font-size:11pt;color:#D9C8E8;letter-spacing:.05em}.note{margin:0;font-size:12pt;color:#5B2A86}
.texte{padding:0 12mm}.texte p{font-size:12pt;line-height:1.6}.aecrire{color:#7d5a9c}.bas{position:absolute;left:12mm;right:12mm;bottom:16mm}
.lignes i{display:block;height:11mm;border-bottom:.25mm solid #B090C8}
.chiffres{position:absolute;left:12mm;right:12mm;top:62mm;display:grid;grid-template-columns:1fr 1fr;gap:14mm 8mm}.chiffres b{display:block;font-size:46pt;line-height:1;font-weight:600}.chiffres span{font-size:12pt;color:#D9C8E8}
</style>${pages.join("")}`;
const tmp = path.join(os.tmpdir(), `livre-${process.pid}.html`);
fs.writeFileSync(tmp, html);
execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--allow-file-access-from-files", "--no-pdf-header-footer", "--virtual-time-budget=6000", `--print-to-pdf=${OUT}`, `file://${tmp}`], { stdio: "ignore" });
fs.rmSync(tmp);
console.log(`${pages.length} pages → ${OUT}`);
