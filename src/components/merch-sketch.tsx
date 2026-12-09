import { raincoatSvg, type SketchColors } from "@/lib/merch-sketch";
import { rune, runeWidth } from "@/lib/valkyria-rune";

/** Lettrage du dos : NEW VALKYRIA en Valkyria Rune, prénom de la joueuse dessous (même rendu que les planches). */
function backMark(c: SketchColors): string {
  const size = 100 / (runeWidth("NEW VALKYRIA", { tracking: 1.5 }) / 10);
  return (
    rune("NEW VALKYRIA", { x: 200, y: 158, size, color: c.ink === "#FFFFFF" ? "#FFFFFF" : c.accent, tracking: 1.5, anchor: "middle", weight: 0.2 }) +
    rune("PRÉNOM", { x: 200, y: 194, size: 11, color: c.accent, tracking: 1.6, anchor: "middle", weight: 0.2 })
  );
}

/** Dessin technique de l'imperméable (src/lib/merch-sketch.ts), de face ou de dos. */
export function RaincoatSketch({ c, side, callouts }: { c: SketchColors; side: "face" | "dos"; callouts?: boolean }) {
  return <div dangerouslySetInnerHTML={{ __html: raincoatSvg({ c, side, crestHref: "/logo-carre.png", backMark: backMark(c), callouts }) }} />;
}
