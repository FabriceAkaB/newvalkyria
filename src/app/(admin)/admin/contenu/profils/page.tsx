import "@/components/social-board.css";
import "@/components/social-profiles.css";

import { SocialProfiles } from "@/components/social-profiles";
import { requireAdmin } from "@/lib/admin-auth";
import { getProfileCards } from "@/lib/social-profiles-repo";

export const metadata = { title: "Nos pages, Création de contenu", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Nos pages (JP, 25 déc. 2026) : à quoi ressemble chaque profil, l'académie pour tous, JP Coach pour JP seulement. */
export default async function ProfilsPage() {
  const role = await requireAdmin();
  const mine = role === "admin";
  const [academy, perso] = await Promise.all([getProfileCards("academie"), mine ? getProfileCards("perso") : null]);
  return (
    <div className="admin-content">
      <div className="sb">
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">Notre marque</p>
            <h1>Nos pages</h1>
            <p className="sb-lead">
              À quoi ressemble chaque profil, comme les gens le voient.{mine ? " Pour JP Coach, rien ne se met en place avant que tu l'aies approuvé." : ""}
            </p>
          </div>
        </header>
        <SocialProfiles academy={academy.cards} perso={perso?.cards ?? null} proposal={perso?.proposal ?? null} />
      </div>
    </div>
  );
}
