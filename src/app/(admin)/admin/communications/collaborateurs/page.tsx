import { SendAllWishes, ThanksPhoto, VenueContactForm, WishCard } from "@/components/admin-courtesy";
import { requireAdmin } from "@/lib/admin-auth";
import { thanksEmail } from "@/lib/courtesy";
import { getThanksPhoto, getWishBoards, listVenues } from "@/lib/courtesy-repo";

export const metadata = { title: "Collaborateurs et vœux — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Courtoisie (JP, 20 déc. 2026) : les vœux des Fêtes et de la nouvelle année (préparés, validés par JP) et le merci
 *  automatique aux gestionnaires de terrain, le lendemain de la fin du contrat. */
export default async function CourtesyPage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const [boards, venues, photo] = await Promise.all([getWishBoards(), listVenues(), getThanksPhoto()]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const sample = thanksEmail({ venue: "nom du gymnase", contactName: "Prénom" }, Boolean(photo));
  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ maxWidth: 1000 }}>
        <header>
          <p className="mda-eyebrow">Ceux qui font vivre l&apos;académie</p>
          <h1 className="mda-h1">Collaborateurs et vœux</h1>
          <p className="mda-lead">Un mot aux bons moments : les Fêtes, la nouvelle année, la fin d&apos;un contrat de terrain.</p>
        </header>

        <h2 className="mda-h" style={{ marginTop: 24 }}>Vœux</h2>
        <p className="mda-muted" style={{ marginTop: 0 }}>Les textes sont prêts. Ouvrir, relire, vérifier la liste, puis valider : rien ne part avant.</p>
        {role === "admin" ? <SendAllWishes boards={boards.filter((b) => b.kind === "fetes" && b.date.slice(5) === "12-24" && b.proposedAt.slice(0, 10) === today)} /> : null}
        <div style={{ display: "grid", gap: 12 }}>
          {[...boards].sort((a, b) => a.date.localeCompare(b.date)).map((b) => (
            <WishCard key={b.campaign} board={b} canSend={role === "admin"} />
          ))}
        </div>

        <h2 className="mda-h" style={{ marginTop: 32 }}>Merci aux terrains et gymnases</h2>
        <p className="mda-muted" style={{ marginTop: 0 }}>Le lendemain de la fin du contrat, à 10 h, le merci part tout seul au responsable, une seule fois. Il faut son courriel.</p>
        <div style={{ display: "grid", gap: 12 }}>
          {venues.map((v) => (
            <VenueContactForm key={v.id} venue={v} />
          ))}
        </div>
        <div className="mda-cols-2" style={{ marginTop: 12 }}>
          <section className="mda-card">
            <h3 style={{ margin: "0 0 8px", fontSize: "1rem" }}>La photo du groupe</h3>
            <ThanksPhoto url={photo?.url ?? null} />
          </section>
          <section className="mda-card">
            <h3 style={{ margin: "0 0 8px", fontSize: "1rem" }}>Le courriel qui part</h3>
            <p style={{ margin: 0, fontWeight: 600 }}>{sample.subject}</p>
            <p style={{ whiteSpace: "pre-line", margin: "8px 0 0", color: "var(--adm-text-2)" }}>{sample.text}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
