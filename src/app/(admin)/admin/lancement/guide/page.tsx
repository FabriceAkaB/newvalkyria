import Link from "next/link";

import { MethodGuideView } from "@/components/method-guide";
import { PrintButton } from "@/components/print-button";
import { requireAdmin } from "@/lib/admin-auth";
import { getComponents, getStructure } from "@/lib/coaching-method-repo";
import { buildGuide, GUIDE_MOMENTS } from "@/lib/method-guide";
import { getIrritantState } from "@/lib/parent-irritants-repo";

export const metadata = { title: "Notre façon de faire — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Le guide du lancement (JP, 26 déc. 2026) : ce qu'on continue, ce qu'on commence et quand. Se met à jour tout seul. */
export default async function GuidePage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const [state, structure] = await Promise.all([getIrritantState(), Promise.all([getStructure(), getComponents()]).then(([s, c]) => ({ blocks: s.blocks, rules: c.items })).catch(() => null)]);
  const g = buildGuide(state);
  const small = (title: string, items: typeof g.later) =>
    items.length ? (
      <section className="mda-card">
        <h2 className="mda-h2" style={{ marginTop: 0 }}>{title}</h2>
        <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, color: "var(--adm-text-2)" }}>{items.map((i) => <li key={i.id}>{i.text}</li>)}</ul>
      </section>
    ) : null;
  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ display: "grid", gap: 16 }}>
        <div>
          <p className="mda-eyebrow">Lancement · notre façon de faire</p>
          <h1 className="mda-h1">{g.counts.start} choses à commencer, {g.counts.keep} à continuer</h1>
          <p className="mda-lead">
            {GUIDE_MOMENTS.filter((m) => g.counts.byMoment[m.key]).map((m) => `${m.label} : ${g.counts.byMoment[m.key]}`).join(" · ")}. Tiré de tes décisions sur les problèmes des parents : change une décision, le guide suit.
          </p>
          <div className="no-print" style={{ display: "flex", gap: "12px 20px", alignItems: "center", flexWrap: "wrap", marginTop: 14 }}>
            <PrintButton />
            <Link href="/admin/coaching/methode">Changer la structure</Link>
            <Link href="/admin/avis/solutions">Changer une décision</Link>
            <Link href="/admin/methode-lieux/methode#facon">Dans la méthode des lieux</Link>
          </div>
        </div>
        <MethodGuideView guide={g} structure={structure} action />
        {small("En option, rien de décidé", g.later)}
        {small("On ne le fait pas", g.never)}
      </div>
    </div>
  );
}
