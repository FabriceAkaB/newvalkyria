import { AdminTopbar } from "@/components/admin-topbar";
import { InboxAgentSettings, InboxList, InboxReport, KnowledgeBase, ThemeCounts } from "@/components/admin-inbox-agent";
import { requireAdmin } from "@/lib/admin-auth";
import { getInboxBoard, type InboxRow } from "@/lib/inbox-agent-repo";

export const metadata = { title: "Courriels à répondre — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** L'agent administratif des courriels (JP, 16 déc. 2026 ; Mandalart P8.5.01, agent A01, AU16) : chaque heure il lit
 *  info@, garde les courriels de nos familles, éducateurs et partenaires sans réponse, prépare la réponse avec la base
 *  de connaissances et la relit. Mode assistant d'abord : JP (ou Christine pour une information) approuve d'un clic. */
export default async function InboxAgentPage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const board = await getInboxBoard(30);
  const by = (statuses: string[]) => board.rows.filter((r) => statuses.includes(r.status));
  const waitingJp = board.rows.filter((r) => r.status === "attend_jp" || (r.route === "jp" && ["a_rediger", "nouveau"].includes(r.status)));
  const toApprove = by(["a_approuver", "pret"]);
  const inPrep = board.rows.filter((r) => ["a_rediger", "nouveau", "erreur"].includes(r.status) && r.route !== "jp");
  const sent = by(["envoye"]);
  const read = by(["sans_reponse", "repondu_ailleurs", "remplace", "ignore"]);
  const isAdmin = role === "admin";
  const block = (title: string, rows: InboxRow[], empty: string, openFirst = false) => (
    <section style={{ display: "grid", gap: 10 }}>
      <h2 className="mda-h2">
        {title} <span style={{ color: "var(--adm-text-3)", fontWeight: 400 }}>({rows.length})</span>
      </h2>
      {rows.length ? <InboxList rows={rows} isAdmin={isAdmin} openFirst={openFirst} /> : <p className="mda-muted" style={{ margin: 0 }}>{empty}</p>}
    </section>
  );

  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda">
          <header>
            <p className="mda-eyebrow">Messages aux familles · lu toutes les 2 minutes</p>
            <h1 className="mda-h1">Courriels à répondre</h1>
            <p className="mda-lead">
              L&apos;agent lit info@ toutes les 2 minutes, range chaque courriel par type (étiquette « NV/… » dans Gmail) et garde ceux de nos familles, éducateurs et partenaires qui n&apos;ont pas eu de réponse. Il prépare la réponse avec la base de
              connaissances, la relit, puis l&apos;envoie seul 2 minutes après le message. Les partenaires attendent votre clic ; la sécurité, les annulations, les remboursements et les rabais restent toujours pour JP.
            </p>
          </header>

          <InboxAgentSettings settings={board.settings} isAdmin={isAdmin} ai={board.ai} lastRun={board.lastRun} />

          <section className="mda-cols-4">
            <div className="mda-card">
              <p className="mda-num">{waitingJp.length}</p>
              <p className="mda-label">Attendent JP</p>
            </div>
            <div className="mda-card">
              <p className="mda-num">{toApprove.length}</p>
              <p className="mda-label">Réponses à approuver</p>
            </div>
            <div className="mda-card">
              <p className="mda-num">{inPrep.length}</p>
              <p className="mda-label">En préparation</p>
            </div>
            <div className="mda-card">
              <p className="mda-num">{sent.length}</p>
              <p className="mda-label">Réponses parties (30 jours)</p>
            </div>
          </section>

          <ThemeCounts rows={board.rows} />

          {block("Attendent JP : sécurité, annulation, remboursement ou réponse pas certaine", waitingJp, "Rien n'attend JP.", true)}
          {block("Réponses à approuver", toApprove, "Aucune réponse à approuver.", true)}
          {inPrep.length ? block("En préparation (brouillon au prochain passage)", inPrep, "") : null}
          <InboxReport rows={[...sent].sort((a, b) => String(b.sent_at ?? "").localeCompare(String(a.sent_at ?? "")))} isAdmin={isAdmin} />
          <details>
            <summary className="mda-h2" style={{ cursor: "pointer" }}>
              Courriels lus sans réponse à faire ({read.length})
            </summary>
            <p className="mda-muted" style={{ margin: "6px 0 10px" }}>
              Un simple merci, déjà répondu dans Gmail, regroupé dans un fil, ou d&apos;une personne hors clientèle. Les infolettres et avis automatiques ne sont même pas gardés.
            </p>
            <InboxList rows={read} isAdmin={isAdmin} />
          </details>

          <KnowledgeBase sections={board.knowledge.sections} entries={board.knowledge.entries} />
        </div>
      </div>
    </>
  );
}
