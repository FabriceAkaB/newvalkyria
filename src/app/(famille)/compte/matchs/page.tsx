import type { Metadata } from "next";

import { VideoOff } from "lucide-react";
import Link from "next/link";

import { Container } from "@/components/container";
import { EmailCheckBanner } from "@/components/email-check-banner";
import { MatchBubbles } from "@/components/match-bubbles";
import { MatchPlayer } from "@/components/match-player";
import { fmtTime } from "@/lib/family-schedule-core";
import { matchesForParent } from "@/lib/match-videos";
import { durationLabel } from "@/lib/match-videos-core";
import { requireParentUserId } from "@/lib/parent-auth";
import { getVerifiedParentEmail } from "@/lib/parent-repo";

export const metadata: Metadata = { title: "Ses matchs | New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Les matchs de sa fille et leurs vidéos (JP, 1er déc. 2026) : joués, ou à venir avec un adversaire confirmé (les autres
 *  peuvent changer ; MonClubSportif fait foi) ; jamais le pointage. */
export default async function MatchsPage() {
  const userId = await requireParentUserId();
  const verified = Boolean(await getVerifiedParentEmail(userId));
  const matches = verified ? await matchesForParent(userId).catch(() => []) : [];
  const coming = matches.filter((m) => m.upcoming).reverse();
  const played = matches.filter((m) => !m.upcoming);
  const card = (m: (typeof matches)[number]) => (
            <article key={m.id} style={{ background: "var(--adm-surface)", border: "1px solid var(--adm-line)", borderRadius: 14, padding: "1rem", display: "grid", gap: "0.75rem" }}>
              <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                <MatchBubbles opponent={m.opponent} logo={m.logo} size={44} />
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, fontWeight: 700, color: "var(--adm-text)", overflowWrap: "anywhere" }}>
                    {m.teamName}
                    {m.opponent ? ` contre ${m.opponent}` : ""}
                  </p>
                  <p style={{ margin: "2px 0 0", fontSize: "0.85rem", color: "var(--adm-text-2)" }}>
                    {day(m.date).replace(/^./, (c) => c.toUpperCase())}
                    {m.start ? `, ${fmtTime(m.start)}` : ""}
                    {m.location ? ` · ${m.location.split(/[,–]/)[0].trim()}` : ""}
                  </p>
                  <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "var(--adm-text-3)" }}>{m.because}</p>
                </div>
              </div>
              {m.videos.map((v) => (
                <div key={v.id} style={{ display: "grid", gap: 4 }}>
                  <MatchPlayer id={v.id} endpoint={`/api/compte/matchs/${v.id}`} label="Regarder le match" poster={v.poster} />
                  {v.duration_s ? <span style={{ fontSize: "0.8rem", color: "var(--adm-text-3)" }}>{durationLabel(v.duration_s)}</span> : null}
                </div>
              ))}
              {!m.videos.length && !m.upcoming ? (
                <p style={{ margin: 0, display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.85rem", color: "var(--adm-text-3)" }}>
                  <VideoOff size={15} aria-hidden /> Pas de vidéo pour ce match
                </p>
              ) : null}
            </article>
  );
  return (
    <section className="insc-hero">
      <Container className="max-w-2xl">
        <div className="insc-hero-inner">
          <p className="text-xs uppercase tracking-[0.2em] text-accent-soft">Espace famille</p>
          <h1 className="insc-hero-title">Ses matchs</h1>
          <p className="insc-hero-sub">Les matchs de votre fille, leurs vidéos quand ils ont été filmés, et les prochains dont l&apos;adversaire est confirmé. Tout le reste de son calendrier est dans MonClubSportif.</p>
        </div>
      </Container>
      <Container className="max-w-2xl">
        <div style={{ display: "grid", gap: "1rem", paddingBottom: "3rem" }}>
          {!verified ? <EmailCheckBanner /> : null}
          {verified && !matches.length ? <p style={{ color: "var(--adm-text-2)", margin: 0 }}>Aucun match joué pour l&apos;instant. Ils apparaissent ici après chaque match.</p> : null}
          {coming.length ? <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 600, color: "var(--adm-text)" }}>À venir, adversaire confirmé</h2> : null}
          {coming.map(card)}
          {coming.length && played.length ? <h2 style={{ margin: "0.5rem 0 0", fontSize: "1.1rem", fontWeight: 600, color: "var(--adm-text)" }}>Matchs joués</h2> : null}
          {played.map(card)}
          {verified ? (
            <p style={{ color: "var(--adm-text-3)", margin: 0, fontSize: "0.85rem" }}>
              Un match qui n&apos;est pas le sien, ou un match qui manque ? <Link href="/compte/idees" className="parent-link">Dites-le-nous</Link>, on corrige le jour même.
            </p>
          ) : null}
        </div>
      </Container>
    </section>
  );
}
