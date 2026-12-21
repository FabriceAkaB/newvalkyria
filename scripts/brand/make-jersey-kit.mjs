// Planches du dossier docs/marketing/chandail-2027 : les 3 logos sur fond nuit, et le style de chandail retenu par JP.
import path from "node:path";
import sharp from "sharp";
const M = path.resolve(import.meta.dirname, "../../docs/marketing"), D = path.join(M, "chandail-2027");
const label = (t, x) => ({ input: Buffer.from(`<svg width="700" height="60"><text x="350" y="42" font-family="Arial" font-size="32" fill="#C8AAE0" text-anchor="middle">${t}</text></svg>`), left: x, top: 590 });
const logo = async (f, x, w, h) => { const b = await sharp(path.join(M, "commanditaires", f)).resize(w, h, { fit: "inside" }).png().toBuffer({ resolveWithObject: true }); return { input: b.data, left: Math.round(x + 350 - b.info.width / 2), top: Math.round(300 - b.info.height / 2) }; };
await sharp({ create: { width: 2200, height: 700, channels: 3, background: "#09070E" } })
  .composite([await logo("giard-cpa-blanc.png", 40, 620, 420), await logo("anoble-blanc.png", 760, 460, 340), await logo("cabane-damours.png", 1460, 400, 400), label("GIARD CPA : centre de la poitrine", 40), label("ANOBLE : manche à gauche de l'image", 760), label("CABANE D'AMOURS : manche à droite", 1460)])
  .png().toFile(path.join(D, "5-logos-commanditaires.png"));
if (process.argv[2]) await sharp(process.argv[2]).extract({ left: 0, top: 590, width: 745, height: 515 }).png().toFile(path.join(D, "6-style-que-jaime.png"));
