import { MatchBubbles } from "@/components/match-bubbles";
import { getLogoFinder } from "@/lib/club-logos";
import { getMatchFaces } from "@/lib/match-faces";
import type { Metadata } from "next";

import Link from "next/link";

import { Container } from "@/components/container";
import { EmailCheckBanner } from "@/components/email-check-banner";
import { MatchPlayer } from "@/components/match-player";
import { requireParentUserId } from "@/lib/parent-auth";
import { matchesForParent, videosForParent } from "@/lib/match-videos";
import { durationLabel } from "@/lib/match-videos-core";

export const metadata: Metadata = { title: "Nos matchs filmés | New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Les matchs filmés de l'équipe de sa fille (et ceux où elle a joué), dans l'espace parent. */
export default async function MatchsFilmesPage() {
  const userId = await requireParentUserId();
  const { verified, videos } = await videosForParent(userId);
  const matches = verified ? await matchesForParent(userId).catch(() => []) : [];
  const [faces, logoOf] = await Promise.all([getMatchFaces().catch(() => null), getLogoFinder().catch(() => () => null)]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const upcoming = matches.filter((m) => m.date >= today);
  const past = matches.filter((m) => m.date < today).reverse();
  return (
    <section className="insc-hero">
      <Container className="max-w-2xl">
        <div className="insc-hero-inner">
          <p className="text-xs uppercase tracking-[0.2em] text-accent-soft">Espace parent</p>
          <h1 className="insc-hero-title">Matchs</h1>
          <p className="insc-hero-sub">Le calendrier des matchs de votre fille, et ses matchs filmés en haute qualité : sautez directement aux buts, aux tirs et à chaque période. Vous voyez seulement les matchs de votre fille : ceux de son équipe et ceux où elle est invitée, d&apos;après MonClubSportif.</p>
        </div>
      </Container>
      <Container className="max-w-2xl">
        <div style={{ display: "grid", gap: "1rem", paddingBottom: "3rem" }}>
          {!verified ? <EmailCheckBanner /> : null}
          {verified && matches.length ? (
            <div className="parent-card">
              <h2>Calendrier de ses matchs</h2>
              {[...upcoming.map((m) => ({ m, next: true })), ...past.slice(0, 6).map((m) => ({ m, next: false }))].map(({ m, next }, i) => (
                <div key={`${m.date}-${i}`} className="parent-row" style={{ opacity: next ? 1 : 0.7 }}>
                  <MatchBubbles opponent={m.opponent} logo={logoOf(m.opponent)} size={44} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, textTransform: "capitalize" }}>
                      {day(m.date)}
                      {m.start ? ` · ${m.start.replace(":", " h ")}` : ""}
                    </div>
                    <div className="parent-muted" style={{ fontSize: "0.88rem" }}>
                      {m.teamName}
                      {m.opponent ? ` contre ${m.opponent}` : ""}
                      {m.location ? ` · ${m.location.split(",")[0]}` : ""}
                    </div>
                    <div className="parent-muted" style={{ fontSize: "0.8rem" }}>{m.because}</div>
                  </div>
                  <span className="parent-muted" style={{ fontSize: "0.82rem", whiteSpace: "nowrap" }}>{next ? "À venir" : "Joué"}</span>
                </div>
              ))}
            </div>
          ) : null}
          {verified && !videos.length ? <p style={{ color: "var(--adm-text-2, #b9a9cf)", margin: 0 }}>Aucun match filmé pour l&apos;instant. Ils apparaissent ici quelques jours après chaque match.</p> : null}
          {verified ? (
            <p style={{ color: "var(--adm-text-3, #9a8bb0)", margin: 0, fontSize: "0.85rem" }}>
              Un match qui n&apos;est pas le sien, ou un match qui manque ? <Link href="/compte/idees" className="parent-link">Dites-le-nous</Link>, on corrige le jour même.
            </p>
          ) : null}
          {videos.map((v) => {
            const face = faces?.byActivity(v.activityId) ?? faces?.byDay(v.date, v.teamName) ?? (v.opponent ? { opponent: v.opponent, logo: logoOf(v.opponent) } : null);
            return (
            <article key={v.id} style={{ background: "var(--adm-surface-2, rgba(255,255,255,0.04))", border: "1px solid var(--adm-line, rgba(255,255,255,0.1))", borderRadius: 14, padding: "1rem", display: "grid", gap: "0.6rem" }}>
              <div style={{ display: "flex", gap: "0.8rem", alignItems: "center" }}>
                {v.poster ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.poster} alt="" style={{ width: 120, aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 8, flex: "none", background: "#000" }} />
                ) : null}
                <div style={{ minWidth: 0 }}>
                  <div style={{ marginBottom: 6 }}><MatchBubbles opponent={face?.opponent ?? null} logo={face?.logo} size={36} /></div>
                  <p style={{ margin: 0, fontWeight: 700, color: "var(--adm-text, #fff)" }}>{face?.opponent && v.teamName ? `${v.teamName} contre ${face.opponent}` : v.title}</p>
                  <p style={{ margin: "2px 0 0", fontSize: "0.85rem", color: "var(--adm-text-2, #b9a9cf)" }}>
                    <span style={{ textTransform: "capitalize" }}>{v.date ? day(v.date) : ""}</span>
                    {v.duration_s ? ` · ${durationLabel(v.duration_s)}` : ""}
                    {v.goals ? ` · ${v.goals} but${v.goals > 1 ? "s" : ""}` : ""}
                  </p>
                  {v.because ? <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "var(--adm-text-3, #9a8bb0)" }}>{v.because}</p> : null}
                </div>
              </div>
              <MatchPlayer id={v.id} endpoint={`/api/compte/matchs/${v.id}`} label="Regarder le match" />
            </article>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
