import { MethodGuideView } from "@/components/method-guide";
import { VenueMethod } from "@/components/venue-method";
import { requireAdmin } from "@/lib/admin-auth";
import { getComponents, getStructure } from "@/lib/coaching-method-repo";
import { buildGuide } from "@/lib/method-guide";
import { getIrritantState } from "@/lib/parent-irritants-repo";
import { getMethod, listBooks } from "@/lib/venue-launch-repo";

export const metadata = { title: "La méthode de lancement — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** La méthode commune, nourrie par tous les livres : ce qu'on refait à chaque lieu, et si ça se répète. */
export default async function VenueMethodPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const [method, books, voices, structure] = await Promise.all([getMethod(), listBooks(), getIrritantState().catch(() => null), Promise.all([getStructure(), getComponents()]).then(([s, c]) => ({ blocks: s.blocks, rules: c.items })).catch(() => null)]);
  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <VenueMethod first={method} books={books} />
        <section id="facon" style={{ marginTop: 28, display: "grid", gap: 16 }}>
          <div>
            <h2 className="mda-h1">Notre façon de faire, dans chaque lieu</h2>
            <p className="mda-lead">Ce qu&apos;un nouveau lieu applique dès le premier jour. Le même guide que dans le lancement, sans ce qui est propre à un endroit ou au voyage.</p>
          </div>
          {voices ? <MethodGuideView guide={buildGuide(voices, { venue: true })} structure={structure} /> : <p className="mda-muted">Le guide ne se lit pas pour l&apos;instant. Recharge la page dans un moment.</p>}
        </section>
      </div>
    </div>
  );
}
