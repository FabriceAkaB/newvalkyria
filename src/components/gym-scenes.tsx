/** Les scènes sans photo : échauffement, mobilité, repas, sommeil. Dessinées ici, aux couleurs de son avatar, et elles bougent. */

const SKIN = "#8d5a3c";
const HAIR = "#17131c";
const SHIRT = "#6a3fa8";
const SHORT = "#39343f";
const line = (d: string, stroke: string, w: number, key?: string) => <path key={key} d={d} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
const Head = ({ x, y }: { x: number; y: number }) => (
  <g>
    <circle cx={x} cy={y} r="15" fill={SKIN} />
    <path d={`M${x - 15.5} ${y - 1}C${x - 18} ${y - 22} ${x + 18} ${y - 22} ${x + 15.5} ${y - 1}C${x + 12} ${y - 9} ${x - 12} ${y - 9} ${x - 15.5} ${y - 1}Z`} fill={HAIR} />
  </g>
);
const Leg = ({ x, y, cls }: { x: number; y: number; cls: string }) => (
  <g className={cls} style={{ transformOrigin: `${x}px ${y}px` }}>
    {line(`M${x} ${y}L${x + 3} ${y + 34}L${x - 2} ${y + 66}`, SKIN, 13)}
    {line(`M${x} ${y}L${x + 2} ${y + 22}`, SHORT, 19)}
    {line(`M${x - 3} ${y + 70}L${x + 9} ${y + 71}`, "#fff", 9)}
  </g>
);

export type Scene = "marche" | "mobilite" | "repas" | "sommeil";
const LABEL: Record<Scene, string> = { marche: "Marche inclinée sur le tapis", mobilite: "Grands cercles de bras", repas: "Une assiette avec des protéines, du riz et des légumes", sommeil: "Une bonne nuit de sommeil" };

export function GymScene({ scene }: { scene: Scene }) {
  return (
    <svg className="gy-scene" viewBox="0 0 240 200" role="img" aria-label={LABEL[scene]}>
      <rect width="240" height="200" rx="16" fill={scene === "sommeil" ? "#1b1630" : "#f1eff5"} />
      {scene === "marche" ? (
        <>
          <path d="M44 186L196 158L198 170L46 196Z" fill="#2a2631" />
          <path d="M48 184L194 157" stroke="#7929e8" strokeWidth="4" strokeDasharray="14 10" className="gy-belt" />
          {line("M186 160L192 82L170 76", "#2a2631", 8)}
          <rect x="160" y="66" width="30" height="16" rx="4" fill="#7929e8" transform="rotate(12 175 74)" />
          <Leg x={114} y={104} cls="gy-swing-b" />
          <Leg x={114} y={104} cls="gy-swing-a" />
          <g className="gy-swing-b" style={{ transformOrigin: "120px 66px" }}>{line("M120 66L112 88L126 100", SKIN, 10)}</g>
          {line("M120 66L114 100", SHIRT, 28)}
          <g className="gy-swing-a" style={{ transformOrigin: "120px 66px" }}>{line("M120 66L114 88L130 98", SKIN, 10)}</g>
          <Head x={126} y={36} />
        </>
      ) : scene === "mobilite" ? (
        <>
          <ellipse cx="120" cy="188" rx="62" ry="7" fill="#d9d2e6" />
          {[62, 178].map((x) => <circle key={x} cx={x} cy="70" r="30" fill="none" stroke="#c69bff" strokeWidth="3" strokeDasharray="7 9" className="gy-spin" style={{ transformOrigin: `${x}px 70px` }} />)}
          {[-11, 11].map((k) => <g key={k}>{line(`M${120 + k} 116L${120 + k * 1.3} 180`, SKIN, 13)}{line(`M${120 + k} 116L${120 + k * 1.2} 140`, SHORT, 20)}{line(`M${120 + k * 1.3 - 4} 185L${120 + k * 1.3 + 5} 185`, "#fff", 8)}</g>)}
          <g className="gy-arm" style={{ transformOrigin: "106px 72px" }}>{line("M106 72L54 72", SKIN, 11)}</g>
          <g className="gy-arm gy-arm-b" style={{ transformOrigin: "134px 72px" }}>{line("M134 72L186 72", SKIN, 11)}</g>
          {line("M110 74L112 112M130 74L128 112M120 74L120 112", SHIRT, 20)}
          <Head x={120} y={40} />
        </>
      ) : scene === "repas" ? (
        <>
          <circle cx="104" cy="104" r="76" fill="#fff" stroke="#d9d2e6" strokeWidth="5" />
          <circle cx="104" cy="104" r="56" fill="#f7f4fb" />
          <path d="M62 92C62 68 92 58 106 72C118 84 110 106 92 110C76 114 62 108 62 92Z" fill="#c98a4b" />
          {line("M74 84L92 78M76 96L100 88", "#8f5a28", 4)}
          <path d="M108 128C98 146 126 160 144 146C158 134 150 112 134 114C122 115 114 118 108 128Z" fill="#fff" stroke="#e5dff0" strokeWidth="3" />
          {[[120, 132], [130, 126], [138, 134], [128, 142], [142, 124]].map(([x, y]) => <ellipse key={`${x}${y}`} cx={x} cy={y} rx="4" ry="2" fill="#e9e1c9" />)}
          {[[126, 80], [140, 88], [132, 96]].map(([x, y]) => <g key={x}><circle cx={x} cy={y} r="10" fill="#3f9b58" /><circle cx={x - 5} cy={y - 5} r="6" fill="#57b973" /></g>)}
          {line("M200 44L200 160", "#9b93a8", 6)}
          {line("M192 40L192 66M200 40L200 66M208 40L208 66M192 66Q200 78 208 66", "#9b93a8", 4)}
        </>
      ) : (
        <>
          <path d="M196 22A26 26 0 1 0 214 62A21 21 0 1 1 196 22Z" fill="#ffd98a" />
          {[[34, 30], [70, 52], [120, 24], [150, 58]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.5" fill="#fff" className="gy-star" />)}
          <rect x="20" y="96" width="10" height="84" rx="4" fill="#4a3f63" /><rect x="210" y="124" width="10" height="56" rx="4" fill="#4a3f63" />
          <rect x="26" y="140" width="188" height="24" rx="6" fill="#ece6f7" /><rect x="34" y="122" width="52" height="22" rx="10" fill="#fff" />
          <g transform="rotate(-90 66 120)"><Head x={66} y={120} /></g>
          <path d="M84 146C88 112 110 112 130 118C160 126 196 122 212 146Z" fill={SHIRT} className="gy-breath" style={{ transformOrigin: "150px 146px" }} />
          <text x="84" y="92" fill="#c69bff" fontSize="20" fontWeight="800" className="gy-z">z</text><text x="100" y="74" fill="#c69bff" fontSize="27" fontWeight="800" className="gy-z gy-z-b">z</text>
        </>
      )}
    </svg>
  );
}
