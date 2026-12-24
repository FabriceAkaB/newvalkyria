/* eslint-disable @next/next/no-img-element -- image générée, pas une page */
import { readFile } from "node:fs/promises";
import path from "node:path";

import { ImageResponse } from "next/og";
import { toDataURL } from "qrcode";
import sharp from "sharp";

import { initials } from "@/lib/club-map-core";
import { env } from "@/lib/env";
import { rune, runeWidth } from "@/lib/valkyria-rune";

/** Image aux deux logos d'une académie partenaire (JP, 18 déc. 2026 : « avec les 2 logos ») : à envoyer avec le message
 *  aux familles (carrée), et aperçu du lien /avec/CODE dans les messageries (large). Couleurs de la charte. */

const uri = (type: string, data: Buffer | string) => `data:${type};base64,${Buffer.from(data).toString("base64")}`;

/** Le logo du club en PNG (WebP et SVG ne passent pas dans le générateur d'image). Notre stockage seulement. */
async function clubLogo(url: string | null): Promise<string | null> {
  if (!url || !env.supabaseUrl || !url.startsWith(`${env.supabaseUrl.replace(/\/$/, "")}/storage/`)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    return uri("image/png", await sharp(Buffer.from(await res.arrayBuffer())).resize(400, 400, { fit: "contain", background: "#ffffff" }).flatten({ background: "#ffffff" }).png().toBuffer());
  } catch {
    return null;
  }
}

function runeImage(text: string, size: number, color: string) {
  const pad = size * 0.2;
  // Un peu plus d'air que d'habitude : en petit dans un texto, les lettres ne doivent pas se toucher.
  const tracking = 2.8;
  const width = Math.ceil((runeWidth(text, { tracking }) * size) / 10 + pad * 2);
  const height = Math.ceil(size + pad * 2);
  return { width, height, src: uri("image/svg+xml", `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${rune(text, { x: pad, y: pad, size, color, tracking, weight: 0.13 })}</svg>`) };
}

/** La photo à publier ou à envoyer (JP, 24 déc. 2026) : toutes les filles, les deux blasons, et un code à scanner qui porte
 *  son propre lien, pour savoir si la photo amène des familles. */
export async function partnerPhoto(club: { name: string; logo: string | null }, link: string): Promise<Response> {
  const [ours, theirs, team, qr] = await Promise.all([
    readFile(path.join(process.cwd(), "public/logo.png")).then((b) => uri("image/png", b)),
    clubLogo(club.logo),
    readFile(path.join(process.cwd(), "public/brand/google/2-photo-toutes-les-filles.jpg")).then((b) => sharp(b).resize(1080, 538, { fit: "cover" }).jpeg({ quality: 84 }).toBuffer()).then((b) => uri("image/jpeg", b)),
    toDataURL(link, { margin: 1, width: 300, errorCorrectionLevel: "M", color: { dark: "#09070E", light: "#FFFFFF" } })
  ]);
  const box = { display: "flex", alignItems: "center", justifyContent: "center", width: 170, height: 170, borderRadius: 30, background: "#FFFFFF" } as const;
  const one = runeImage("JUSTE ENTRE FILLES", 72, "#FFFFFF");
  const times = runeImage("X", 34, "#B090C8");
  const image = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#09070E" }}>
        <img src={team} width={1080} height={538} alt="" />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 26, marginTop: -85 }}>
          <div style={box}>{theirs ? <img src={theirs} width={140} height={140} alt="" style={{ objectFit: "contain" }} /> : <span style={{ fontSize: 60, color: "#5B2A86" }}>{initials(club.name) || "?"}</span>}</div>
          <img src={times.src} width={times.width} height={times.height} alt="" />
          <div style={box}><img src={ours} width={116} height={140} alt="" /></div>
        </div>
        <div style={{ display: "flex", justifyContent: "center", marginTop: 26 }}><img src={one.src} width={one.width} height={one.height} alt="" /></div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between", padding: "0 70px 30px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 640 }}>
            <span style={{ fontSize: 58, color: "#FFFFFF" }}>Essai gratuit</span>
            <span style={{ fontSize: 40, color: "#C8AAE0" }}>Uniforme complet en cadeau</span>
            <span style={{ fontSize: 30, lineHeight: 1.3, color: "#FFFFFF" }}>{club.name} vous recommande New Valkyria</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <img src={qr} width={200} height={200} alt="" style={{ borderRadius: 16 }} />
            <span style={{ fontSize: 24, color: "#C8AAE0" }}>Choisir sa date</span>
          </div>
        </div>
      </div>
    ),
    { width: 1080, height: 1080 }
  );
  return new Response(await image.arrayBuffer(), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" } });
}

export async function partnerImage(club: { name: string; logo: string | null; partner?: { transfer: boolean } }, wide: boolean): Promise<Response> {
  const [ours, theirs] = await Promise.all([readFile(path.join(process.cwd(), "public/logo.png")).then((b) => uri("image/png", b)), clubLogo(club.logo)]);
  const tile = wide ? 220 : 340;
  const box = { display: "flex", alignItems: "center", justifyContent: "center", width: tile, height: tile, borderRadius: 36, background: "#FFFFFF" } as const;
  const art = tile - 44;
  const title = runeImage("PROGRAMME FILLES", wide ? 68 : 64, "#FFFFFF");
  const times = runeImage("X", wide ? 34 : 44, "#B090C8");
  const image = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: wide ? 30 : 60, background: "#09070E", padding: wide ? 40 : 64 }}>
        <div style={{ display: "flex", alignItems: "center", gap: wide ? 34 : 40 }}>
          <div style={box}>
            {theirs ? <img src={theirs} width={art} height={art} alt="" style={{ objectFit: "contain" }} /> : <span style={{ fontSize: tile / 3, color: "#5B2A86" }}>{initials(club.name) || "?"}</span>}
          </div>
          <img src={times.src} width={times.width} height={times.height} alt="" />
          <div style={box}><img src={ours} width={Math.round(art * 0.829)} height={art} alt="" /></div>
        </div>
        <img src={title.src} width={title.width} height={title.height} alt="" />
        <div style={{ display: "flex", fontSize: wide ? 36 : 44, lineHeight: 1.3, color: "#C8AAE0", textAlign: "center", maxWidth: "100%" }}>{club.partner?.transfer ? `${club.name} recommande New Valkyria` : `${club.name} avec New Valkyria`}</div>
        <div style={{ display: "flex", padding: wide ? "16px 38px" : "24px 52px", borderRadius: 999, background: "#5B2A86", color: "#FFFFFF", fontSize: wide ? 34 : 46 }}>Essai gratuit</div>
      </div>
    ),
    wide ? { width: 1200, height: 630 } : { width: 1080, height: 1080 }
  );
  // Rendue au complet ici : une erreur de dessin donne une vraie erreur, pas une image vide.
  return new Response(await image.arrayBuffer(), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" } });
}
