// Le tableau du chandail 2027 dans nos couleurs : « Valkyrjen », Peter Nicolai Arbo, 1869, Nasjonalmuseet d'Oslo
// (domaine public, Wikimedia Commons). node scripts/brand/make-jersey-painting.mjs <tableau.jpg>
import path from "node:path";
import sharp from "sharp";
const D = path.resolve(import.meta.dirname, "../../docs/marketing/chandail-2027");
const { data, info } = await sharp(process.argv[2]).resize({ width: 1700 }).greyscale().normalise().blur(0.6).raw().toBuffer({ resolveWithObject: true });
// Nuit -> violet nuit -> violet : jamais plus clair, pour que les logos blancs restent lisibles dessus.
const stops = [[0, [9, 7, 14]], [0.5, [19, 12, 30]], [0.82, [48, 26, 73]], [1, [88, 55, 126]]];
const out = Buffer.alloc(info.width * info.height * 3);
for (let i = 0; i < info.width * info.height; i++) {
  const t = data[i * info.channels] / 255; const k = stops.findIndex(([p], j) => j && t <= p); const [p0, a] = stops[k - 1], [p1, b] = stops[k]; const f = (t - p0) / (p1 - p0);
  for (let c = 0; c < 3; c++) out[i * 3 + c] = a[c] + (b[c] - a[c]) * f;
}
await sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).jpeg({ quality: 92 }).toFile(path.join(D, "8-tableau-valkyrie-violet.jpg"));
