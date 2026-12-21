import type { JerseyDesign } from "@/lib/season-launch";
import { rune } from "@/lib/valkyria-rune";

/** Le chandail de la saison, devant et derrière, avec short et bas : dessin d'après les choix de JP. Le nom et le numéro
 *  sont ceux qu'on imprime nous-mêmes ; le logo et les commanditaires arrivent déjà sur le chandail. */

const FAMILY: Record<JerseyDesign["font"], string> = { oswald: "Oswald, 'Arial Narrow', sans-serif", rune: "", inter: "Inter, Arial, sans-serif", bloc: "'Arial Black', Impact, sans-serif" };
const BODY = "M70 40 L105 24 Q125 38 145 24 L180 40 L212 84 L186 104 L176 90 L176 232 L74 232 L74 90 L64 104 L38 84 Z";
const clean = (s: string) => s.toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Z0-9 -]/g, "");

function Word({ text, y, size, d }: { text: string; y: number; size: number; d: JerseyDesign }) {
  const t = clean(text);
  if (!t) return null;
  if (d.font === "rune") return <g dangerouslySetInnerHTML={{ __html: rune(t, { x: 125, y: y - size * 0.8, size: size * 0.8, color: d.ink, anchor: "middle" }) }} />;
  return (
    <text x={125} y={y} textAnchor="middle" fontFamily={FAMILY[d.font]} fontWeight={700} fontSize={size} fill={d.ink} letterSpacing={size > 40 ? 0 : 1} textLength={t.length > 9 ? 88 : undefined} lengthAdjust="spacingAndGlyphs">
      {t}
    </text>
  );
}

/** Une des 5 places de commanditaire : son nom, sinon une zone vide numérotée comme dans le dossier. */
function Place({ n, name, x, y, w, d }: { n: number; name?: string; x: number; y: number; w: number; d: JerseyDesign }) {
  const t = clean(name ?? "").trim();
  // Une manche est étroite : le nom s'écrit sur plusieurs lignes.
  const lines = !t ? [String(n)] : w < 40 ? t.split(/\s+/).reduce<string[]>((l, word) => (l.length && (l[l.length - 1] + word).length < 9 ? [...l.slice(0, -1), `${l[l.length - 1]} ${word}`] : [...l, word]), []) : [t];
  const size = t ? Math.min(10, ...lines.map((l) => (w * 1.5) / l.length)) : 9;
  return (
    <g>
      {t ? null : <rect x={x - w / 2} y={y - 7} width={w} height={14} rx={3} fill="none" stroke={d.ink} strokeOpacity={0.55} strokeDasharray="3 2" strokeWidth={1} />}
      <text textAnchor="middle" fontSize={size} fontWeight={700} fill={d.ink} fontFamily="Inter, Arial, sans-serif">
        {lines.map((l, i) => (
          <tspan key={i} x={x} y={y + size * 0.36 + (i - (lines.length - 1) / 2) * size * 1.1}>{l}</tspan>
        ))}
      </text>
    </g>
  );
}

function Shirt({ d, back, label }: { d: JerseyDesign; back?: boolean; label: string }) {
  const id = back ? "dos" : "face";
  return (
    <figure style={{ margin: 0, textAlign: "center", flex: "1 1 200px", minWidth: 0 }}>
      <svg viewBox="20 10 210 236" role="img" aria-label={`Chandail, ${label}`} style={{ width: "100%", maxWidth: 280, height: "auto" }}>
        <defs>
          <clipPath id={`clip-${id}`}>
            <path d={BODY} />
          </clipPath>
        </defs>
        <path d={BODY} fill={d.body} stroke="var(--adm-text-3)" strokeWidth={1.2} />
        <g clipPath={`url(#clip-${id})`}>
          {d.pattern === "cotes" ? (
            <>
              <path d="M74 90 L86 100 L82 232 L70 232 Z" fill={d.accent} />
              <path d="M176 90 L164 100 L168 232 L180 232 Z" fill={d.accent} />
            </>
          ) : null}
          {d.pattern === "pointes" ? <path d="M60 232 L82 176 L104 222 L125 164 L146 222 L168 176 L190 232 Z" fill={d.accent} /> : null}
          <path d="M34 80 L64 108 L70 100 L42 74 Z M216 80 L186 108 L180 100 L208 74 Z" fill={d.accent} />
        </g>
        <path d={back ? "M105 24 Q125 32 145 24" : "M105 24 Q125 46 145 24"} fill="none" stroke={d.accent} strokeWidth={5} />
        {back ? (
          <>
            <Place n={2} name={d.sponsors[1]} x={125} y={49} w={62} d={d} />
            <Word text={d.name} y={78} size={15} d={d} />
            <Word text={d.number} y={150} size={62} d={d} />
            <Place n={5} name={d.sponsors[4]} x={125} y={178} w={72} d={d} />
          </>
        ) : (
          <>
            <image href="/logo-carre.png" x={140} y={62} width={24} height={24} />
            <Place n={1} name={d.sponsors[0]} x={125} y={116} w={74} d={d} />
            <Place n={3} name={d.sponsors[2]} x={60} y={72} w={26} d={d} />
            <Place n={4} name={d.sponsors[3]} x={190} y={72} w={26} d={d} />
          </>
        )}
      </svg>
      <figcaption style={{ fontSize: "0.8rem", color: "var(--adm-text-3)" }}>{label}</figcaption>
    </figure>
  );
}

export function JerseyPreview({ design: d }: { design: JerseyDesign }) {
  return (
    <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-end", background: "var(--adm-surface-2)", border: "1px solid var(--adm-line)", borderRadius: 12, padding: 16 }}>
      <Shirt d={d} label="Devant" />
      <Shirt d={d} back label="Dos" />
      <figure style={{ margin: 0, textAlign: "center", flex: "0 1 110px" }}>
        <svg viewBox="0 0 110 190" role="img" aria-label="Short et bas" style={{ width: "100%", maxWidth: 130, height: "auto" }}>
          <path d="M14 8 H96 L104 78 L62 82 L55 40 L48 82 L6 78 Z" fill={d.shorts} stroke="var(--adm-text-3)" strokeWidth={1.2} />
          <path d="M14 8 L6 78 L14 79 L22 8 Z M96 8 L104 78 L96 79 L88 8 Z" fill={d.accent} />
          {[18, 66].map((x) => (
            <g key={x}>
              <path d={`M${x} 98 H${x + 24} V160 Q${x + 24} 172 ${x + 34} 176 Q${x + 34} 186 ${x + 20} 186 H${x + 8} Q${x} 184 ${x} 170 Z`} fill={d.socks} stroke="var(--adm-text-3)" strokeWidth={1.2} />
              <rect x={x} y={102} width={24} height={6} fill={d.accent} />
            </g>
          ))}
        </svg>
        <figcaption style={{ fontSize: "0.8rem", color: "var(--adm-text-3)" }}>Short et bas</figcaption>
      </figure>
    </div>
  );
}
