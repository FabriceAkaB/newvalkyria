import type { Metadata } from "next";
import { CalendarClock, ChevronRight, CircleCheck, Handshake, Package, MessageSquareHeart, MessageSquareQuote } from "lucide-react";
import Link from "next/link";

import { Container } from "@/components/container";
import { EmailCheckBanner } from "@/components/email-check-banner";
import { FamilyInviteCard } from "@/components/family-invite-card";
import { FamilyMaintenanceNote } from "@/components/family-maintenance";
import { ChampionFeed, GirlPointsCard } from "@/components/family-champions";
import { ChampionTitlesLink } from "@/components/family-champion-titles";
import type { ChampionTitle } from "@/lib/champion-titles";
import { getGirlPhotos } from "@/lib/family-photos";
import { getFamilyMaintenance } from "@/lib/family-maintenance-repo";
import { getFamilyTodos } from "@/lib/family-todo-repo";
import { requireParentUserId } from "@/lib/parent-auth";
import { progressOf } from "@/lib/player-points";
import { CLUB } from "@/lib/club";
import { familyBoxStatus } from "@/lib/jersey-box";
import { getFamilyBoxes } from "@/lib/uniform-kits-repo";
import { getFamilySchedule } from "@/lib/family-schedule";
import { fmtDay, fmtHours } from "@/lib/family-schedule-core";
import { getChampionTitles, getFamilyFeed, getPointsHistory, getPointsSummaries, getRewards } from "@/lib/player-points-repo";
import { getFamilyRegistrations, getParentAccount, isParentEmailVerified } from "@/lib/parent-repo";
import { getTrialInviteUrl } from "@/lib/referrals-repo";
import { isFreshWin } from "@/lib/trial-invite";

export const metadata: Metadata = { title: "Accueil | Espace famille", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Accueil de l'app famille : les points de chaque fille, puis le fil des championnes du jour (les pratiques de
 *  son groupe) et l'accès à ses titres de championne (/compte/championne). */
export default async function EspaceParentPage({ searchParams }: { searchParams: Promise<{ courriel?: string }> }) {
  const userId = await requireParentUserId();
  const [account, family, sp] = await Promise.all([getParentAccount(userId), getFamilyRegistrations(userId), searchParams]);
  const verified = account?.email ? await isParentEmailVerified(userId, account.email) : false;
  const ids = family.map((f) => f.registrationId);
  const [summaries, rewards, feed, histories, photos, schedules, todos, titles, maintenance, boxes] = await Promise.all([
    getPointsSummaries(ids),
    getRewards(),
    getFamilyFeed(ids),
    Promise.all(ids.map((id) => getPointsHistory(id).catch(() => []))),
    getGirlPhotos(ids).catch(() => new Map<string, string>()),
    getFamilySchedule(ids).catch(() => []),
    getFamilyTodos(family, verified ? account!.email : null).catch(() => []),
    getChampionTitles(ids).catch(() => new Map<string, ChampionTitle[]>()),
    getFamilyMaintenance(),
    getFamilyBoxes(ids).catch(() => new Map<string, never>())
  ]);
  const parcels = family.flatMap((f) => {
    const b = boxes.get(f.registrationId);
    const status = b ? familyBoxStatus(b.box, b.delivered) : null;
    return status ? [{ id: f.registrationId, firstName: f.firstName, ...status }] : [];
  });
  const pointsPaused = maintenance.has("points");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: CLUB.timezone });
  const active = rewards.filter((r) => r.active);
  const firstName = (account?.fullName ?? "").split(" ")[0];
  // « Invite une amie à l'essai » (P3.1.08) : juste après une victoire de sa fille (championne du jour, 14 jours).
  const champion = family.find((f, i) => histories[i].some((h) => (h.kind === "victoire" || h.kind === "attitude") && isFreshWin(h.date, today)));
  const inviteUrl = champion && verified ? await getTrialInviteUrl(account?.email, account?.fullName) : null;

  return (
    <section className="insc-hero">
      <Container className="max-w-2xl">
        <div className="fam-hello">
          <p>Bonjour{firstName ? ` ${firstName}` : ""}</p>
          <h1>{family.length ? (family.length === 1 ? `La saison de ${family[0].firstName}` : `La saison de ${family.map((f) => f.firstName).join(" et ")}`) : "Votre espace famille"}</h1>
        </div>
        <div style={{ display: "grid", gap: "0.75rem", marginBottom: "1.25rem" }}>
          {sp.courriel === "confirme" ? <p style={{ margin: 0, color: "var(--adm-good)", fontWeight: 600 }}>Merci, votre courriel est confirmé.</p> : null}
          {sp.courriel === "invalide" ? <p style={{ margin: 0, color: "var(--adm-bad)" }}>Ce lien de confirmation n&apos;est plus valide : demandez-en un nouveau ci-dessous.</p> : null}
          {!verified ? <EmailCheckBanner /> : null}
        </div>

        {todos.length ? (
          <>
            <h2 className="fam-h2" style={{ marginTop: 0 }}>À faire</h2>
            <ul className="fam-list" style={{ marginBottom: "1.25rem" }}>
              {todos.map((t) => (
                <li key={t.key}>
                  <CircleCheck aria-hidden strokeWidth={1.75} style={t.urgent ? { color: "var(--adm-bad)" } : undefined} />
                  <span>
                    <Link href={t.href} className="parent-link" style={{ whiteSpace: "normal" }}>{t.title}</Link>
                    <small>{t.text}</small>
                  </span>
                  <ChevronRight aria-hidden strokeWidth={1.75} />
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {parcels.length ? (
          <>
            <h2 className="fam-h2">Sa boîte New Valkyria</h2>
            <ul className="fam-list" style={{ marginBottom: "1.25rem" }}>
              {parcels.map((p) => (
                <li key={p.id}>
                  <Package aria-hidden strokeWidth={1.75} />
                  <span>
                    <strong>{family.length > 1 ? `${p.firstName} : ${p.title.toLowerCase()}` : p.title}</strong>
                    <small>{p.text}</small>
                    {p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="parent-link">Suivre le colis</a> : null}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {schedules.length ? (
          <>
            <h2 className="fam-h2">Prochaine pratique</h2>
            <ul className="fam-list">
              {schedules.map((s) => {
                const n = s.next;
                const hours = n ? fmtHours(n.start, n.end) : null;
                return (
                  <li key={s.registrationId}>
                    <CalendarClock aria-hidden strokeWidth={1.75} />
                    <span>
                      <Link href="/compte/horaire" className="parent-link" style={{ whiteSpace: "normal" }}>
                        {schedules.length > 1 ? `${s.firstName} : ` : ""}
                        {n ? `${fmtDay(n.date, today)}${hours ? ` · ${hours}` : ""}` : "Aucune pratique dans les 14 prochains jours"}
                      </Link>
                      {n ? <small>{[n.group, n.place ?? n.address].filter(Boolean).join(" · ")}</small> : <small>Voir son horaire</small>}
                    </span>
                    <ChevronRight aria-hidden strokeWidth={1.75} />
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}

        {family.length && pointsPaused ? (
          <FamilyMaintenanceNote section="points" />
        ) : family.length ? (
          <div style={{ display: "grid", gap: "0.75rem" }}>
            {family.map((f, i) => {
              const s = summaries.get(f.registrationId);
              if (!s) return null;
              return (
                <GirlPointsCard
                  key={f.registrationId}
                  firstName={f.firstName}
                  progress={progressOf(s.earned, active, s.balance)}
                  summary={s}
                  titles={histories[i].filter((h) => h.kind === "victoire" || h.kind === "attitude").length}
                  photoUrl={photos.get(f.registrationId) ?? null}
                />
              );
            })}
          </div>
        ) : (
          <div className="parent-card">
            <h2 style={{ marginTop: 0 }}>Bienvenue</h2>
            <p className="parent-muted" style={{ margin: 0 }}>
              {verified
                ? "Nous ne trouvons pas encore d'inscription à la saison pour votre famille. Si l'autre parent a inscrit votre fille, reliez son profil dans « Mes enfants »."
                : "Confirmez votre courriel ci-dessus : la saison de votre fille (points, championnes, bulletin) apparaîtra ici."}{" "}
              <Link href="/compte/enfants" className="parent-link">Mes enfants →</Link>
            </p>
          </div>
        )}

        <h2 className="fam-h2">Championnes du jour</h2>
        <ChampionFeed posts={feed} empty={family.length ? "Les championnes de ses pratiques apparaîtront ici dès que les éducatrices les publieront, après chaque pratique." : "Le fil des championnes s'ouvre dès l'inscription de votre fille."} />
        {champion && inviteUrl ? (
          <div style={{ marginTop: "1rem" }}>
            <FamilyInviteCard moment="championne" firstName={champion.firstName} url={inviteUrl} />
          </div>
        ) : null}

        {family.length && !pointsPaused ? (
          <>
            <h2 className="fam-h2">{family.length === 1 ? "Ses titres de championne" : "Leurs titres de championne"}</h2>
            <ul className="fam-list">
              {family.map((f) => (
                <ChampionTitlesLink key={f.registrationId} firstName={f.firstName} titles={titles.get(f.registrationId) ?? []} many={family.length > 1} />
              ))}
            </ul>
          </>
        ) : null}
        <h2 className="fam-h2">Parrainage et avis</h2>
        <ul className="fam-list">
          <li>
            <Handshake aria-hidden strokeWidth={1.75} />
            <span>
              <Link href="/compte/recommandations" className="parent-link">Parrainer une amie</Link>
              <small>Cet été : 25 % pour votre amie et 25 % pour vous quand elle s&apos;inscrit</small>
            </span>
            <ChevronRight aria-hidden strokeWidth={1.75} />
          </li>
          <li>
            <MessageSquareQuote aria-hidden strokeWidth={1.75} />
            <span>
              <Link href="/compte/avis" className="parent-link">Donner votre avis</Link>
              <small>Sur Google et Facebook en deux clics, et un témoignage vidéo récompensé</small>
            </span>
            <ChevronRight aria-hidden strokeWidth={1.75} />
          </li>
          <li>
            <MessageSquareHeart aria-hidden strokeWidth={1.75} />
            <span>
              <Link href="/compte/idees" className="parent-link">Boîte à suggestions</Link>
              <small>Une idée, ce que vous aimez, ce qui vous dérange : l&apos;équipe lit tout et vous répond</small>
            </span>
            <ChevronRight aria-hidden strokeWidth={1.75} />
          </li>
        </ul>
      </Container>
    </section>
  );
}
