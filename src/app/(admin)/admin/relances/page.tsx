import { AdminTopbar } from "@/components/admin-topbar";
import { unpaidStartedRegistrations } from "@/lib/academy-history";
import { requireAdmin } from "@/lib/admin-auth";
import { getOutreachSummary, type OutreachStatus } from "@/lib/outreach";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

export const metadata = { title: "Relances — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const money = (c: number) => (c / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD" });
const day = (iso: string) => new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "short", timeZone: "America/Toronto" });
const CHIP: Record<OutreachStatus, { label: string; color: string; bg: string }> = {
  inscrite: { label: "Inscrite", color: "var(--adm-good)", bg: "rgba(143,206,159,0.12)" },
  "offre-ouverte": { label: "Offre ouverte", color: "var(--adm-warn)", bg: "rgba(240,200,120,0.12)" },
  "en-attente": { label: "Pas inscrite", color: "var(--adm-info)", bg: "rgba(160,200,255,0.12)" },
  "offre-expiree": { label: "Offre expirée", color: "var(--adm-bad)", bg: "var(--adm-bad-soft)" },
  "deja-inscrite": { label: "Erreur (déjà inscrite)", color: "var(--adm-text-2)", bg: "rgba(157,157,160,0.12)" },
  refus: { label: "A refusé", color: "var(--adm-bad)", bg: "var(--adm-bad-soft)" },
  "plus-tard": { label: "Plus tard (à rappeler)", color: "var(--adm-accent)", bg: "rgba(195,166,255,0.12)" }
};
const cell: React.CSSProperties = { padding: "0.55rem 0.5rem", borderBottom: "1px solid var(--adm-line)", fontSize: "0.8rem", color: "var(--adm-text-2)", verticalAlign: "top", textAlign: "left" };
const card: React.CSSProperties = { background: "var(--adm-surface)", border: "1px solid var(--adm-border)", borderRadius: 12, padding: "1rem", marginBottom: "1.25rem" };

export default async function OutreachPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const s = await getOutreachSummary();
  // Inscriptions commencées non payées, pas encore approchées : rangées ici plutôt que dans « Aujourd'hui » (JP, 2 nov. 2026).
  const db = getSupabaseAdminClient() as any;
  const [{ data: seasons }, { data: regs }] = await Promise.all([
    db.from("seasons").select("id, is_active"),
    db.from("registrations").select("id, season_id, status, is_trial, parent_name, parent_email, player_first_name, player_last_name, created_at")
  ]);
  const activeSeason = (seasons ?? []).find((x: any) => x.is_active)?.id ?? "automne-hiver-2026";
  const relanced = new Set(s.people.map((p) => String(p.playerName ?? "").toLowerCase().trim()));
  const unpaid = unpaidStartedRegistrations(regs ?? [], activeSeason)
    .map((r: any) => ({ ...r, name: `${r.player_first_name ?? ""} ${r.player_last_name ?? ""}`.replace(/\s+/g, " ").trim() }))
    .sort((a: any, b: any) => b.created_at.localeCompare(a.created_at));
  const notApproached = unpaid.filter((r: any) => !relanced.has(r.name.toLowerCase()));
  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section">
          <p className="admin-section-title" style={{ marginBottom: "0.3rem" }}>Relances et suivi</p>
          <p style={{ fontSize: "0.78rem", color: "var(--adm-text-3)", marginBottom: "1rem" }}>
            Chaque relance envoyée aux familles (courriels, offres, réponses) est notée ici. Le statut se met à jour tout seul : dès qu&apos;une joueuse relancée s&apos;inscrit, elle passe à « Inscrite ».
          </p>
          <div className="admin-stats" style={{ marginBottom: "1.2rem" }}>
            <div className="admin-stat-card admin-stat-card-accent"><p className="admin-stat-value">{s.totals.inscrites} / {s.totals.people}</p><p className="admin-stat-label">Joueuses inscrites après relance ({s.totals.conversionPct.toLocaleString("fr-CA")} %)</p></div>
            <div className="admin-stat-card"><p className="admin-stat-value">{s.totals.relances}</p><p className="admin-stat-label">Relances envoyées</p></div>
            <div className="admin-stat-card admin-stat-card-warn"><p className="admin-stat-value">{s.totals.ouvertes}</p><p className="admin-stat-label">Offres encore ouvertes</p></div>
            <div className="admin-stat-card"><p className="admin-stat-value">{money(s.totals.revenueCents)}</p><p className="admin-stat-label">Revenus des offres payées</p></div>
            <div className="admin-stat-card"><p className="admin-stat-value">{s.totals.erreurs}</p><p className="admin-stat-label">Relancées par erreur (excuses envoyées)</p></div>
          </div>

          <div style={card}>
            <p style={{ fontWeight: 700, color: "var(--adm-text)", margin: "0 0 0.6rem" }}>Par campagne</p>
            <div className="admin-table-wrap">
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 520 }}>
                <thead><tr>{["Campagne", "Relances", "Joueuses", "Inscrites"].map((h) => <th key={h} style={{ ...cell, color: "var(--adm-text-3)" }}>{h}</th>)}</tr></thead>
                <tbody>
                  {s.campaigns.map((c) => (
                    <tr key={c.campaign}><td style={{ ...cell, color: "var(--adm-text)" }}>{c.campaign}</td><td style={cell}>{c.relances}</td><td style={cell}>{c.people}</td><td style={cell}>{c.inscrites}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div style={card}>
            <p style={{ fontWeight: 700, color: "var(--adm-text)", margin: "0 0 0.6rem" }}>Par joueuse ({s.people.length})</p>
            <div className="admin-table-wrap">
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }}>
                <thead><tr>{["Joueuse", "Parent", "Relances", "Dernière", "Historique", "Statut"].map((h) => <th key={h} style={{ ...cell, color: "var(--adm-text-3)" }}>{h}</th>)}</tr></thead>
                <tbody>
                  {s.people.map((p) => {
                    const chip = CHIP[p.status];
                    return (
                      <tr key={p.key}>
                        <td style={{ ...cell, color: "var(--adm-text)", fontWeight: 600 }}>{p.playerName ?? "—"}</td>
                        <td style={cell}>{p.parentName}<span style={{ display: "block", color: "var(--adm-text-3)" }}>{p.parentEmail}</span></td>
                        <td style={{ ...cell, color: "var(--adm-text)", fontWeight: 700 }}>{p.relances}{p.excuses ? <span style={{ color: "var(--adm-text-3)", fontWeight: 400 }}> + {p.excuses} excuse</span> : null}</td>
                        <td style={cell}>{day(p.lastAt)}</td>
                        <td style={cell}>
                          {p.history.map((h, i) => (
                            <span key={i} style={{ display: "block" }}>{day(h.at)} · {h.campaign}{h.kind === "excuse" ? " (excuse)" : h.kind === "reponse" ? " (réponse)" : h.kind === "refus" ? " (refus)" : h.kind === "plus-tard" ? " (plus tard)" : ""}</span>
                          ))}
                        </td>
                        <td style={cell}>
                          <span style={{ display: "inline-block", padding: "0.15rem 0.5rem", borderRadius: 999, fontSize: "0.72rem", fontWeight: 700, color: chip.color, background: chip.bg }}>{chip.label}</span>
                          <span style={{ display: "block", color: "var(--adm-text-3)", marginTop: 4 }}>{p.statusDetail}</span>
                          {p.offerUrl ? <a href={p.offerUrl} target="_blank" rel="noreferrer" style={{ color: "var(--adm-accent)", fontSize: "0.75rem" }}>Voir l&apos;offre</a> : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <details style={card}>
            <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--adm-text)" }}>
              Inscriptions commencées non payées, pas encore approchées · {notApproached.length}
              <span style={{ display: "block", fontWeight: 400, fontSize: "0.78rem", color: "var(--adm-text-3)", marginTop: 4 }}>
                Familles qui ont commencé une inscription sans payer ({unpaid.length} au total, dont {unpaid.length - notApproached.length} déjà relancées ci-dessus). À relancer seulement quand on le décide (skill relance : vérifier le nom de la joueuse avant).
              </span>
            </summary>
            <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "0.8rem" }}>
              <tbody>
                {notApproached.map((r: any) => (
                  <tr key={r.id}>
                    <td style={{ ...cell, color: "var(--adm-text)", fontWeight: 600 }}>{r.name || "—"}</td>
                    <td style={cell}>{r.parent_name}<span style={{ display: "block", color: "var(--adm-text-3)" }}>{r.parent_email}</span></td>
                    <td style={cell}>Commencée le {day(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </div>
      </div>
    </>
  );
}
