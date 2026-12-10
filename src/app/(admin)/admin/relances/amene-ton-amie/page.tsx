import { EditionAnnouncement, EditionFriends, EditionSettings } from "@/components/admin-bring-a-friend";
import { requireAdmin } from "@/lib/admin-auth";
import { editionPhase, frPeriod } from "@/lib/bring-a-friend";
import { editionAudience, editionFriends, editionPractices, getEditions } from "@/lib/bring-a-friend-repo";
import { getRules } from "@/lib/player-points-repo";

export const metadata = { title: "Amène ton amie — Admin", robots: "noindex" };
export const dynamic = "force-dynamic";

const PHASE = { "a-preparer": "À préparer", validee: "Annonce programmée", "en-cours": "En cours", terminee: "Terminée" } as const;

/** « Amène ton amie » (stratégie avant-après, section 7) : chaque édition, ses pratiques ouvertes et leurs places,
 *  l'annonce aux familles inscrites (validée par JP), les amies venues et les points. Admin et gérante. */
export default async function BringAFriendPage() {
  const role = await requireAdmin();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const [editions, audience, rules] = await Promise.all([getEditions(), editionAudience(), getRules()]);
  const views = await Promise.all(editions.map(async (e) => ({ e, practices: await editionPractices(e), friends: await editionFriends(e) })));
  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ maxWidth: 1000 }}>
        <header>
          <p className="mda-eyebrow">Stratégie avant-après · section 7</p>
          <h1 className="mda-h1">Amène ton amie</h1>
          <p className="mda-lead">
            Pendant une semaine, chaque joueuse peut amener une amie essayer gratuitement dans son groupe. Le lien de parrainage de sa famille réserve l&apos;essai ; l&apos;amie repart avec un souvenir et sa vidéo « semaine 0 ».
            La joueuse gagne {rules.amieEssai} points quand son amie vient, et {rules.amieInscrite} de plus si elle s&apos;inscrit (barème dans Points Valkyria).
          </p>
        </header>
        {views.map(({ e, practices, friends }) => {
          const open = practices.filter((p) => p.open);
          return (
            <section key={e.n} className="mda-card" style={{ display: "grid", gap: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <h2 className="mda-h2" style={{ margin: 0, textTransform: "none" }}>
                  N°{e.n} · {e.label} : {frPeriod(e.from, e.to)}
                </h2>
                <span className="mda-pill" data-tone={e.validatedAt ? "good" : "warn"}>
                  {PHASE[editionPhase(e, today)]}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--adm-text-2)" }}>
                Annonce aux familles le {e.announce} à 8 h. {open.length} pratique{open.length > 1 ? "s" : ""} ouverte{open.length > 1 ? "s" : ""}, {open.reduce((t, p) => t + p.places, 0)} places d&apos;amies au total.
                {practices.length === 0 ? " Les pratiques de cette semaine ne sont pas encore dans le site : elles apparaîtront ici." : ""}
              </p>
              <EditionSettings edition={e} practices={practices} />
              <h3 style={{ margin: 0, fontSize: "0.95rem" }}>L&apos;annonce</h3>
              <EditionAnnouncement edition={e} isAdmin={role === "admin"} families={audience.length} />
              <h3 style={{ margin: 0, fontSize: "0.95rem" }}>Les amies venues</h3>
              <EditionFriends n={e.n} friends={friends} points={{ essai: rules.amieEssai, inscrite: rules.amieInscrite }} />
            </section>
          );
        })}
      </div>
    </div>
  );
}
