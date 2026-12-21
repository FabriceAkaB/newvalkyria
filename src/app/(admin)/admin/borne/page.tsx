import { MatchBubbles } from "@/components/match-bubbles";
import { AdminTopbar } from "@/components/admin-topbar";
import { BirthdayCorner } from "@/components/birthday-corner";
import { requireAdmin } from "@/lib/admin-auth";
import { getPartyBoard } from "@/lib/birthday-party-repo";
import { getKioskPractices } from "@/lib/kiosk-practice-repo";
import { getKioskMatches } from "@/lib/match-game-repo";
import { kioskPath } from "@/lib/survey-kiosk";

export const metadata = { title: "Borne du terrain", robots: "noindex" };
export const dynamic = "force-dynamic";

const openHref = (p: { key: string; activityId: string | null }, vue: "pratique" | "sondage" | "tournoi") =>
  p.activityId ? `${kioskPath(p.activityId)}&vue=${vue}` : `/admin/borne/ouvrir?pratique=${encodeURIComponent(p.key)}&vue=${vue}`;

/** Accueil de la borne (code 180180) : les pratiques du jour, chacune avec son plan et son sondage. Ouvrir une
 *  pratique avec du réseau ; ensuite elle reste lisible hors réseau tant que la page reste ouverte. */
export default async function KioskHome() {
  await requireAdmin({ roles: ["admin", "gerante", "borne"] });
  const [practices, matches, parties] = await Promise.all([getKioskPractices(), getKioskMatches().catch(() => []), getPartyBoard({ horizon: 10 }).catch(() => null)]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" });
  const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  // L'en-tête montre toujours aujourd'hui (JP, 6 déc. 2026) ; les pratiques d'un autre jour sont sous leur propre titre.
  const practicesDay = practices[0]?.date ?? today;
  const later = practicesDay !== today;
  const laterTitle = practicesDay === tomorrow ? `Demain · ${longDay(practicesDay)}` : longDay(practicesDay).replace(/^./, (c) => c.toUpperCase());

  return (
    <>
      <AdminTopbar />
      <div className="admin-content">
        <div className="admin-section mda" style={{ maxWidth: 720 }}>
          <header>
            <p className="mda-eyebrow" style={{ textTransform: "none" }}>Aujourd&apos;hui · {longDay(today)}</p>
            <h1 className="mda-h1">{matches.length > 0 && (later || practices.length === 0) ? "Match du jour" : "Pratiques du jour"}</h1>
            <p className="mda-lead">Ouvre la pratique pendant que tu as du réseau. Ensuite, le plan, les diapos, le sondage des filles et le tournoi restent dans la page, même hors réseau : ne la ferme pas.</p>
          </header>
          {parties ? <BirthdayCorner people={parties.people} today={parties.today} /> : null}
          {matches.length > 0 && (
            <div style={{ display: "grid", gap: 12, marginBottom: 20 }}>
              <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 600, color: "var(--adm-text)" }}>Match du jour</h2>
              {matches.map((m) => (
                <div key={m.activityId} className="admin-stat-card" style={{ display: "grid", gap: 12 }}>
                  <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                    <MatchBubbles opponent={m.opponent} logo={m.opponentLogo} size={48} />
                    <div>
                    <p style={{ margin: 0, fontSize: "1.15rem", fontWeight: 600, color: "var(--adm-text)" }}>
                      {m.start.replace(":", " h ")}{m.end ? ` à ${m.end.replace(":", " h ")}` : ""} · {m.team}{m.opponent ? ` contre ${m.opponent}` : ""}
                    </p>
                    <p style={{ margin: "2px 0 0", color: "var(--adm-text-2)" }}>{m.location || "Lieu à confirmer"}</p>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <a href={`${kioskPath(m.activityId)}&vue=gestion`} className="admin-btn-primary" style={{ textDecoration: "none", minHeight: 44, display: "inline-flex", alignItems: "center" }}>
                      Gestion du match
                    </a>
                    <a href={`${kioskPath(m.activityId)}&vue=evaluation`} className="admin-btn-ghost" style={{ textDecoration: "none", minHeight: 44, display: "inline-flex", alignItems: "center" }}>
                      Évaluation du match
                    </a>
                  </div>
                </div>
              ))}
              {practices.length > 0 && !later && <h2 style={{ margin: "8px 0 0", fontSize: "1.05rem", fontWeight: 600, color: "var(--adm-text)" }}>Pratiques</h2>}
            </div>
          )}
          {practices.length > 0 && later && (
            <div style={{ borderTop: "1px solid var(--adm-line)", paddingTop: 16, marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 600, color: "var(--adm-text)" }}>{laterTitle}</h2>
              <p style={{ margin: "2px 0 0", color: "var(--adm-text-2)" }}>Aucune pratique aujourd&apos;hui : voici les prochaines.</p>
            </div>
          )}
          {practices.length === 0 && matches.length > 0 ? null : practices.length === 0 ? (
            <div className="admin-stat-card"><p style={{ margin: 0 }}>Aucune pratique de l&apos;Académie aujourd&apos;hui ni dans les 3 prochains jours.</p></div>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              {practices.map((p) => (
                <div key={p.key} className="admin-stat-card" style={{ display: "grid", gap: 12 }}>
                  <div>
                    <p style={{ margin: 0, fontSize: "1.15rem", fontWeight: 600, color: "var(--adm-text)" }}>
                      {p.start.slice(0, 5).replace(":", " h ")}{p.end ? ` à ${p.end.slice(0, 5).replace(":", " h ")}` : ""} · {p.label}
                    </p>
                    <p style={{ margin: "2px 0 0", color: "var(--adm-text-2)" }}>
                      {p.location || "Lieu à confirmer"} · {p.ready ? "plan prêt" : "plan pas encore prêt"}
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <a href={openHref(p, "pratique")} className="admin-btn-primary" style={{ textDecoration: "none", minHeight: 44, display: "inline-flex", alignItems: "center" }}>
                      La pratique
                    </a>
                    <a href={openHref(p, "sondage")} className="admin-btn-ghost" style={{ textDecoration: "none", minHeight: 44, display: "inline-flex", alignItems: "center" }}>
                      Sondage des filles
                    </a>
                    <a href={openHref(p, "tournoi")} className="admin-btn-ghost" style={{ textDecoration: "none", minHeight: 44, display: "inline-flex", alignItems: "center" }}>
                      Tournoi
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
