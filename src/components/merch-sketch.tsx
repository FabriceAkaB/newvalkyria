import { ballSvg, raincoatSvg, trainingMatSvg, type SketchColors } from "@/lib/merch-sketch";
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

/** Lettrages du tapis : NEW VALKYRIA en haut, VALKYRIA LAB en bas (même rendu que la planche). */
export function matMarks(c: SketchColors): { topMark: string; bottomMark: string } {
  const top = 380 / (runeWidth("NEW VALKYRIA", { tracking: 1.6 }) / 10);
  const bottom = 230 / (runeWidth("VALKYRIA LAB", { tracking: 1.6 }) / 10);
  return {
    topMark: rune("NEW VALKYRIA", { x: 450, y: 58, size: top, color: c.ink, tracking: 1.6, anchor: "middle", weight: 0.16 }),
    bottomMark: rune("VALKYRIA LAB", { x: 450, y: 510, size: bottom, color: c.accent, tracking: 1.6, anchor: "middle", weight: 0.16 })
  };
}

/** Tapis d'entraînement vu de haut (src/lib/merch-sketch.ts). */
export function MatSketch({ c }: { c: SketchColors }) {
  return <div dangerouslySetInnerHTML={{ __html: trainingMatSvg({ c, ...matMarks(c) }) }} />;
}

/** NEW VALKYRIA sous l'écusson du ballon. */
export function ballMark(c: SketchColors): string {
  const size = 150 / (runeWidth("NEW VALKYRIA", { tracking: 1.5 }) / 10);
  return rune("NEW VALKYRIA", { x: 200, y: 232, size, color: c.ink, tracking: 1.5, anchor: "middle", weight: 0.2 });
}

/** Ballon de l'académie (src/lib/merch-sketch.ts). */
export function BallSketch({ c }: { c: SketchColors }) {
  return <div dangerouslySetInnerHTML={{ __html: ballSvg({ c, crestHref: "/logo-carre.png", mark: ballMark(c) }) }} />;
}
