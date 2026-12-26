import type { Muscle } from "@/lib/gym";

/** Le corps qui s'allume, devant et derrière : dessiné pour cette page (aucune image de banque). `heat` : 0 = éteint, 1 = plein mauve. */

type Shape = [d: string, muscle?: Muscle];
const FOREARM = "M146 137C152 131 158 139 160 151C162 165 161 176 159 186L152 186C148 170 144 153 146 137Z";
const HAND = "M152 189L160 189C164 198 163 208 158 212C153 210 151 200 152 189Z";
const FOOT = "M114 374L124 374L131 389L113 389Z";
const FRONT: Shape[] = [
  ["M101 49L109 48L112 58L128 66L101 67Z"],
  ["M102 72C112 68 126 70 132 76C133 90 124 100 112 100C106 100 102 97 102 94Z", "pecs"],
  ["M130 69C143 68 152 78 151 95C146 97 140 92 136 86C135 80 133 74 130 69Z", "epaules"],
  ["M137 92C143 96 149 99 151 100C154 114 151 126 147 133C140 130 136 116 137 92Z", "biceps"],
  [FOREARM],
  [HAND],
  ["M102 104L113 104Q115 104 115 107L115 118L102 118Z", "abdos"],
  ["M102 121L115 121L115 135L102 135Z", "abdos"],
  ["M102 138L115 138L115 152L102 152Z", "abdos"],
  ["M102 155L115 155L109 180L102 186Z", "abdos"],
  ["M118 102C126 100 130 96 131 93C130 116 127 138 131 158L118 152Z", "abdos"],
  ["M118 156L132 162L136 177L119 169Z"],
  ["M118 173C134 177 141 200 139 232C138 252 133 264 129 269L118 263C112 236 110 200 118 173Z", "quadriceps"],
  ["M103 191C108 190 110 196 111 210C113 232 115 250 114 262C106 250 102 222 103 191Z", "quadriceps"],
  ["M114 271L128 273L127 285L114 285Z"],
  ["M114 290C124 284 134 292 133 312C132 336 126 356 123 370L115 370C112 340 110 312 114 290Z"],
  [FOOT]
];
const BACK: Shape[] = [
  ["M101 47L108 48L112 60L129 67L110 83L101 112Z", "dos"],
  ["M131 69C144 69 152 80 151 95C144 97 138 90 134 84Z", "arriere-epaules"],
  ["M111 86L133 86C136 102 130 126 118 143L103 132C104 118 106 102 111 86Z", "dos"],
  ["M101 137L116 147L118 165L101 169Z", "lombaires"],
  ["M136 91C142 96 149 98 151 99C154 114 151 126 147 133C140 130 135 112 136 91Z", "triceps"],
  [FOREARM],
  [HAND],
  ["M101 173C116 165 135 170 137 188C138 204 124 212 112 210C104 209 101 204 101 198Z", "fessiers"],
  ["M105 214C118 216 130 212 137 206C139 228 135 252 130 269L112 269C107 250 104 230 105 214Z", "ischios"],
  ["M113 273L129 273L128 281L112 281Z"],
  ["M112 285C122 279 134 288 134 306C134 326 128 336 124 341L114 339C109 320 108 298 112 285Z", "mollets"],
  ["M115 345L123 345L122 370L115 370Z"],
  [FOOT]
];

function Side({ shapes, heat, x }: { shapes: Shape[]; heat: Partial<Record<Muscle, number>>; x: number }) {
  const half = shapes.map(([d, m], n) => {
    const h = m ? Math.min(1, heat[m] ?? 0) : 0;
    return <path key={n} d={d} fill={h > 0 ? `color-mix(in srgb, #b06bff ${Math.round(35 + h * 65)}%, #3a3348)` : "#3a3348"} />;
  });
  return (
    <g transform={`translate(${x} 0)`}>
      <path d="M100 8C110 8 115 17 114 28C113 39 107 46 100 46C93 46 87 39 86 28C85 17 90 8 100 8Z" fill="#3a3348" />
      <g>{half}</g>
      <g transform="translate(200 0) scale(-1 1)">{half}</g>
    </g>
  );
}

export function GymBody({ heat, label }: { heat: Partial<Record<Muscle, number>>; label: string }) {
  return (
    <svg className="gy-body" viewBox="30 0 290 396" role="img" aria-label={label}>
      <Side shapes={FRONT} heat={heat} x={0} />
      <Side shapes={BACK} heat={heat} x={150} />
    </svg>
  );
}
