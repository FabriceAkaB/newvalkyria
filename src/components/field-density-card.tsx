import "./plan-maitre-annee.css";

import { areaOf, COMFORT_M2, comfortOf, occupancyOf, perPlayer, type FieldGroup, type FieldUse } from "@/lib/venue-dimensions";

const SCALE = 4;
const num = (n: number) => Math.round(n).toLocaleString("fr-CA");

function Drawing({ u }: { u: FieldUse }) {
  const { lengthM: L, widthM: W, kind } = u.size;
  if (kind === "inconnu") return <div className="fd-unknown">Terrain inconnu<small>Dimensions à confirmer · {u.players} sur place</small></div>;
  const w = L * SCALE, h = W * SCALE;
  const cols = Math.max(1, Math.ceil(Math.sqrt((u.players * L) / W)));
  const rows = Math.max(1, Math.ceil(u.players / cols));
  const occ = Math.min(1, occupancyOf(u));
  return (
    <svg className="fd-svg" data-kind={kind} viewBox={`-4 -4 ${w + 8} ${h + 8}`} style={{ width: `${((w + 8) / (58 * SCALE + 8)) * 100}%` }} role="img" aria-label={`${u.name}, ${L} sur ${W} mètres, ${u.players} joueurs`}>
      <rect className="fd-ground" width={w} height={h} rx={3} />
      <rect className="fd-occ" width={w * occ} height={h} />
      <line className="fd-line" x1={w / 2} x2={w / 2} y1={0} y2={h} />
      <circle className="fd-line" cx={w / 2} cy={h / 2} r={Math.min(h / 5, 18)} fill="none" />
      {Array.from({ length: u.players }, (_, i) => <circle key={i} className="fd-player" cx={((i % cols) + 0.5) * (w / cols)} cy={(Math.floor(i / cols) + 0.5) * (h / rows)} r={3} />)}
      {Array.from({ length: u.coaches }, (_, i) => <rect key={i} className="fd-coach" x={4 + i * 9} y={h - 10} width={6} height={6} />)}
    </svg>
  );
}

/** Chaque terrain d'un programme, à la même échelle, avec l'espace réel par joueuse au remplissage choisi. */
export function FieldDensityCard({ group }: { group: FieldGroup }) {
  return (
    <article className="pm-card fd-card">
      <header><h3>{group.title}</h3><small>{group.caption}</small></header>
      {group.fields.map((u) => {
        const m2 = perPlayer(u);
        const c = m2 === null ? null : comfortOf(m2);
        const occ = occupancyOf(u);
        return (
          <div key={u.name} className="fd-field">
            <div className="fd-stage"><Drawing u={u} /></div>
            <div className="fd-text">
              <strong>{u.name}</strong>
              <small>{u.size.kind === "inconnu" ? "Terrain inconnu" : `${u.size.label} · ~${u.size.lengthM} × ${u.size.widthM} m ≈ ${num(areaOf(u.size))} m²`}</small>
              <span>{u.players} sur place · {u.coaches} coach{u.coaches > 1 ? "s" : ""}</span>
              {m2 !== null && c ? <>
                <span data-tone={c.tone}><b>{num(m2)} m² par joueuse</b> · {c.label}</span>
                <span className="pm-track" aria-hidden><i style={{ width: `${Math.min(100, occ * 100)}%` }} /></span>
                <small>Occupation : {num(occ * 100)} % du terrain à {COMFORT_M2} m² chacun</small>
              </> : null}
              <small>{u.note}</small>
            </div>
          </div>
        );
      })}
    </article>
  );
}

export function FieldDensityGrid({ groups }: { groups: FieldGroup[] }) {
  return (
    <>
      <p className="pm-soft">Dimensions estimées, tous les terrains à la même échelle. Points : les joueurs présents en même temps. Carrés : les coachs. Zone teintée : l&apos;espace qu&apos;ils occupent à {COMFORT_M2} m² chacun.</p>
      <div className="fd-grid">{groups.map((g) => <FieldDensityCard key={g.id} group={g} />)}</div>
    </>
  );
}
