import Link from "next/link";

import { AdminTopbar } from "@/components/admin-topbar";
import { InboxAgentSettings, InboxList, InboxReport, ThemeCounts } from "@/components/admin-inbox-agent";
import { requireAdmin } from "@/lib/admin-auth";
import { RESERVED } from "@/lib/inbox-agent";
import { getInboxBoard, type InboxRow } from "@/lib/inbox-agent-repo";

export const metadata = { title: "Annie, courriels — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** L'agent administratif des courriels (JP, 16 déc. 2026 ; Mandalart P8.5.01, agent A01, AU16) : chaque heure il lit
 *  info@, garde les courriels de nos familles, éducateurs et partenaires sans réponse, prépare la réponse avec la base
 *  de connaissances et la relit. Mode assistant d'abord : JP (ou Christine pour une information) approuve d'un clic. */
export default async function InboxAgentPage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const board = await getInboxBoard(30, { decisions: role === "admin" });
  const by = (statuses: string[]) => board.rows.filter((r) => statuses.includes(r.status));
  const waitingJp = board.rows.filter((r) => r.status === "attend_jp" || (r.route === "jp" && ["a_rediger", "nouveau"].includes(r.status)))
    // Les sujets réservés (sécurité, confidentiel, annulation, argent) d'abord, puis les réponses pas certaines.
    .sort((a, b) => Number(RESERVED.includes(b.category ?? "autre")) - Number(RESERVED.includes(a.category ?? "autre")));
  const toApprove = by(["a_approuver", "pret"]);
  const inPrep = board.rows.filter((r) => ["a_rediger", "nouveau", "erreur"].includes(r.status) && r.route !== "jp");
  const sent = by(["envoye"]);
  const read = by(["sans_reponse", "repondu_ailleurs", "remplace", "ignore"]);
  const isAdmin = role === "admin";
  const block = (title: string, rows: InboxRow[], empty: string, openFirst = false) => (
    <section style={{ display: "grid", gap: 10, gridTemplateColumns: "minmax(0, 1fr)" }}>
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
            <p className="mda-eyebrow">info@newvalkyria.com · de 5 h à minuit, 7 jours sur 7</p>
            <h1 className="mda-h1">Annie</h1>
            <p className="mda-lead">
              Elle règle seule les petits problèmes : connexion, horaire, vidéos, bulletin. L&apos;argent, le confidentiel, les annulations et la sécurité arrivent ici, dans les urgences, et rien ne part sans JP.{" "}
              <Link href="/admin/communications/courriels/contexte" style={{ color: "var(--adm-accent-text, var(--adm-accent))" }}>Ce qu&apos;elle sait et a le droit de dire</Link>
              {board.knowledge.entries.some((e) => e.state === "propose") ? ` · ${board.knowledge.entries.filter((e) => e.state === "propose").length} à accepter` : ""}
            </p>
          </header>

          <section className="mda-cols-4">
            <div className="mda-card">
              <p className="mda-num">{waitingJp.length}</p>
              <p className="mda-label">Urgences à décider</p>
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

          {block("Urgences : JP décide si on répond", waitingJp, "Aucune urgence.", true)}
          {block("Réponses à approuver", toApprove, "Aucune réponse à approuver.", true)}
          {inPrep.length ? block("En préparation (brouillon au prochain passage)", inPrep, "") : null}
          <InboxAgentSettings settings={board.settings} isAdmin={isAdmin} ai={board.ai} lastRun={board.lastRun} />

          <ThemeCounts rows={board.rows} />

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
        </div>
      </div>
    </>
  );
}
