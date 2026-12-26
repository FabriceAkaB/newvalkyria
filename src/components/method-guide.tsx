import { Check, Circle } from "lucide-react";

import { GuideDone } from "@/components/method-guide-done";
import { structureTotal, type Principle, type StructureBlock } from "@/lib/coaching-method";
import { GUIDE_MOMENTS, type GuideItem, type MethodGuide } from "@/lib/method-guide";

const list: React.CSSProperties = { listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 };

function Row({ item, action }: { item: GuideItem; action?: boolean }) {
  const start = item.moment !== null;
  const Icon = start ? Circle : Check;
  return (
    <li style={{ display: "grid", gridTemplateColumns: "18px minmax(0, 1fr)", gap: 10, alignItems: "start", breakInside: "avoid" }}>
      <Icon size={16} aria-hidden style={{ marginTop: 3, color: start ? "var(--adm-accent)" : "var(--adm-good)" }} />
      <span style={{ color: "var(--adm-text)", lineHeight: 1.5 }}>
        {item.text}
        {start ? <strong style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, color: "var(--adm-text-2)" }}>{GUIDE_MOMENTS.find((m) => m.key === item.moment)!.label}</strong> : null}
        {action && start && item.id ? <GuideDone id={item.id} /> : null}
      </span>
    </li>
  );
}

/** La pratique d'aujourd'hui, bloc par bloc : lue dans la méthode de coaching, jamais recopiée. */
function Structure({ blocks, rules }: { blocks: StructureBlock[]; rules: Principle[] }) {
  return (
    <section id="structure" className="mda-card" style={{ display: "grid", gap: 14 }}>
      <div>
        <h2 className="mda-h2" style={{ margin: 0 }}>La structure de la pratique</h2>
        <p className="mda-muted" style={{ margin: "4px 0 0" }}>La même à chaque pratique, dans chaque lieu : {structureTotal(blocks)} minutes. Les nouveautés entrent dans ces blocs, elles ne s&apos;ajoutent pas à côté.</p>
      </div>
      <ol style={{ ...list, gap: 0 }}>
        {blocks.map((b, n) => (
          <li key={`${b.label}-${n}`} style={{ display: "grid", gridTemplateColumns: "64px minmax(0, 1fr)", gap: 12, padding: "12px 0", borderTop: n ? "1px solid var(--adm-line)" : undefined, breakInside: "avoid" }}>
            <strong style={{ color: "var(--adm-accent)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{b.minutes} min</strong>
            <span style={{ color: "var(--adm-text)", lineHeight: 1.5 }}>
              <strong style={{ display: "block" }}>{b.label}</strong>
              {b.objective}
              {b.rules ? <span style={{ display: "block", color: "var(--adm-text-2)", fontSize: "0.9rem" }}>{b.rules}</span> : null}
            </span>
          </li>
        ))}
      </ol>
      {rules.length ? (
        <div>
          <h3 style={{ margin: "0 0 10px", fontSize: "0.95rem", fontWeight: 600, color: "var(--adm-good)" }}>Les règles de chaque pratique</h3>
          <ul style={list}>{rules.map((r) => <li key={r.title} style={{ color: "var(--adm-text)", lineHeight: 1.5, breakInside: "avoid" }}><strong>{r.title}.</strong> <span style={{ color: "var(--adm-text-2)" }}>{r.text}</span></li>)}</ul>
        </div>
      ) : null}
    </section>
  );
}

/** « Notre façon de faire » : la structure de la pratique, puis par thème, ce qu'on continue puis ce qu'on commence. Lancement et méthode des lieux. */
export function MethodGuideView({ guide, structure, action = false }: { guide: MethodGuide; structure: { blocks: StructureBlock[]; rules: Principle[] } | null; action?: boolean }) {
  return (
    <div style={{ display: "grid", gap: 16 }}>
      {structure?.blocks.length ? <Structure {...structure} /> : <p className="mda-muted">La structure de la pratique ne se lit pas pour l&apos;instant.</p>}
      {guide.sections.map((s) => (
        <section key={s.key} id={s.key} className="mda-card" style={{ display: "grid", gap: 16 }}>
          <h2 className="mda-h2" style={{ margin: 0 }}>{s.label}</h2>
          <div style={{ display: "grid", gap: 20, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))" }}>
            <div>
              <h3 style={{ margin: "0 0 10px", fontSize: "0.95rem", fontWeight: 600, color: "var(--adm-good)" }}>On continue</h3>
              <ul style={list}>{s.keep.map((i) => <Row key={i.id ?? i.text} item={i} />)}</ul>
            </div>
            {s.start.length ? (
              <div>
                <h3 style={{ margin: "0 0 10px", fontSize: "0.95rem", fontWeight: 600, color: "var(--adm-accent)" }}>On commence</h3>
                <ul style={list}>{s.start.map((i) => <Row key={i.id} item={i} action={action} />)}</ul>
              </div>
            ) : null}
          </div>
        </section>
      ))}
    </div>
  );
}
