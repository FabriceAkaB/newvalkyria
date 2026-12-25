import "@/components/social-board.css";
import "@/components/personal-brand.css";

import { BioCard, BrandSectionCard } from "@/components/personal-brand";
import { ScopeProvider } from "@/components/social-board";
import { requireAdmin } from "@/lib/admin-auth";
import { BRAND_SECTIONS, SECTION_GROUPS } from "@/lib/personal-brand";
import { getBrand } from "@/lib/personal-brand-repo";

export const metadata = { title: "Ma marque — Mon cahier", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Mon cahier de marque : ce que JP Coach est, à qui il parle et ce qu'il publie. En base seulement (dépôt public). */
export default async function MarqueCahierPage() {
  await requireAdmin({ roles: ["admin"] });
  const brand = await getBrand();
  return (
    <ScopeProvider scope="perso">
      <div className="admin-content">
        <div className="sb" style={{ maxWidth: 900 }}>
          <header className="sb-head">
            <div>
              <p className="sb-eyebrow">Ma marque · JP Coach</p>
              <h1>Mon cahier de marque</h1>
              <p className="sb-lead">Tes mots à toi. Relis-le avant d&apos;écrire une vidéo, et change-le quand tu changes d&apos;idée. Toi seul le vois.</p>
            </div>
          </header>
          <nav className="sb-jump" aria-label="Aller à">
            {SECTION_GROUPS.map((g) => (
              <a key={g.id} href={`#g-${g.id}`}>
                {g.label}
              </a>
            ))}
          </nav>
          <BioCard brand={brand} />
          {SECTION_GROUPS.map((g) => (
            <div key={g.id} id={`g-${g.id}`} style={{ display: "grid", gap: 16, scrollMarginTop: 16 }}>
              <p className="pb-group">{g.label}</p>
              {BRAND_SECTIONS.filter((s) => s.group === g.id).map((s) => (
                <BrandSectionCard key={s.id} section={s} value={brand.sections[s.id] ?? ""} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </ScopeProvider>
  );
}
