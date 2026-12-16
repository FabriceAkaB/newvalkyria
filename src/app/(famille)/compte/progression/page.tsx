import type { Metadata } from "next";
import Link from "next/link";

import { BulletinGateSurvey, BulletinGoogleReview, BulletinMeetingCard } from "@/components/bulletin-gate";
import { BulletinReport } from "@/components/bulletin-report";
import { getSessionAdminRole } from "@/lib/admin-auth";
import { recordBulletinViews } from "@/lib/bulletin-views-repo";
import { FamilyInviteCard } from "@/components/family-invite-card";
import { FamilyPassport } from "@/components/family-passport";
import { FamilyProgressVideos } from "@/components/family-progress-videos";
import { Container } from "@/components/container";
import { needsGate, reviewDraft, shareChoice, showGoogleButton } from "@/lib/bulletin-gate";
import { areBulletinsOpen, getEarlyAccess, getParentGate, getPendingGatePeriod, hasMeetingRequest } from "@/lib/bulletin-gate-repo";
import { LATE_BULLETIN_WHEN } from "@/lib/bulletin-report";
import { getReviewSettings } from "@/lib/family-reviews-repo";
import { getBulletinReport } from "@/lib/bulletin-repo";
import { getFamilyParcours, type FamilyParcours } from "@/lib/family-passport-repo";
import { requireParentUserId } from "@/lib/parent-auth";
import { getFamilyRegistrations, getParentAccount, getVerifiedParentEmail } from "@/lib/parent-repo";
import { getFamilyProgressVideos } from "@/lib/progress-videos-repo";
import { getGirlPhotos } from "@/lib/family-photos";
import { getTrialInviteUrl } from "@/lib/referrals-repo";

export const metadata: Metadata = { title: "Progression | New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Espace parent : où en est ma fille ? Le bulletin de sa saison en cours (présences, évaluations des éducateurs,
 *  évolution, objectifs), sans les notes internes des éducateurs. */
export default async function ProgressionPage({ searchParams }: { searchParams: Promise<{ bulletin?: string }> }) {
  const sp = await searchParams;
  const period = sp.bulletin === "mi-saison" || sp.bulletin === "fin-saison" ? sp.bulletin : null;
  const userId = await requireParentUserId();
  const [family, email, account] = await Promise.all([getFamilyRegistrations(userId), getVerifiedParentEmail(userId), getParentAccount(userId)]);
  const earlyAccess = await getEarlyAccess(account?.email).catch(() => false);
  const regIds = new Map(family.map((f) => [`${f.firstName} ${f.lastName}`.toLowerCase(), f.registrationId]));
  const [bulletins, progress, photos, parcours] = await Promise.all([
    // Programme 2013-2012 : pas de bulletin tout court (JP, 16 déc. 2026), rien ne s'affiche pour cette fille.
    Promise.all([...regIds.entries()].map(async ([k, id]) => {
      const d = await getBulletinReport(id, { period, audience: "parent", earlyAccess }).catch(() => null);
      return { key: k, data: d?.readiness?.none ? null : d, none: !!d?.readiness?.none };
    })),
    // Seulement les inscriptions de cette famille : les vidéos des autres filles ne sont jamais lues ici (Loi 25).
    getFamilyProgressVideos(family.map((f) => f.registrationId)).catch(() => new Map()),
    getGirlPhotos(family.map((f) => f.registrationId)).catch(() => new Map<string, string>()),
    // Passeport et parcours : seulement les filles de cette famille, chacune comparée à elle-même (P1.5.03).
    getFamilyParcours(family.map((f) => f.registrationId)).catch(() => new Map<string, FamilyParcours>())
  ]);
  // Famille dont toutes les filles sont au 2013-2012 : aucune carte « Pas encore de bulletin ».
  const noBulletinOnly = bulletins.length > 0 && bulletins.every((b) => b.none);
  // Bulletin remis : d'abord le sondage de 3 minutes (P4.8.18), une fois par parent ; à 9 ou 10, le bouton d'avis Google (P3.8.19).
  const shown = bulletins.filter((b) => b.data);
  const released = shown.find((b) => b.data!.released)?.data ?? null;
  // Arrivées tardives (JP, 15 déc. 2026) : pas de bulletin cette fois, mais le sondage de satisfaction quand même, dès
  // l'ouverture des bulletins ; ensuite, la famille lit que son bulletin sera disponible à la fin de janvier.
  const lateGirls = shown.filter((b) => !b.data!.released && b.data!.readiness?.late).map((b) => b.data!);
  const lateOpen = !released && lateGirls.length ? await areBulletinsOpen().catch(() => false) : false;
  // Tout le monde (sauf le 2013-2012) répond avant d'ouvrir son espace, même sans bulletin à lire cette fois (JP, 16 déc. 2026).
  const pendingPeriod = !released && !lateOpen ? await getPendingGatePeriod(userId).catch(() => null) : null;
  const gatePeriod = released?.range.period ?? (lateOpen ? lateGirls[0].range.period : null) ?? pendingPeriod;
  const gate = gatePeriod ? await getParentGate(userId, gatePeriod).catch(() => null) : null;
  const locked = !!gate && needsGate({ released: true, surveyStatus: gate.survey.status, respondedAt: gate.invite.responded_at });
  // Bulletin consulté (JP, 16 déc. 2026) : noté quand le parent le voit, jamais pendant un aperçu de l'admin.
  if (released && !locked && !(await getSessionAdminRole().catch(() => null))) {
    const openIds = shown.filter((b) => b.data!.released).map((b) => regIds.get(b.key)).filter((id): id is string => !!id);
    await recordBulletinViews({ userId, email: account?.email ?? null, registrationIds: openIds, period: released.range.period }).catch(() => undefined);
  }
  // Avis public sur Facebook seulement (JP, 16 déc. 2026 : « enlève Google, laisse Facebook »).
  const googleUrl: string | null = null;
  // Facebook aussi (JP, 15 déc. 2026) : même carte, le parent recommande la page Facebook lui-même.
  const facebookUrl = gate?.response && !locked ? (await getReviewSettings().catch(() => null))?.facebookUrl ?? null : null;
  const askGoogle =
    !!gate?.response && !gate.response.google_clicked_at && ["reseaux", null].includes(shareChoice(gate.response.answers as Record<string, unknown>)) && (showGoogleButton(gate.response.recommend_score, googleUrl) || showGoogleButton(gate.response.recommend_score, facebookUrl));
  const names = (released ? shown.filter((b) => b.data!.released).map((b) => b.data!) : lateGirls).map((d) => d.player.firstName).filter(Boolean);
  const namesText = names.length > 1 ? `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}` : names[0] || "votre fille";
  // « Invite une amie à l'essai » (P3.1.08) : après le bulletin remis (jamais avant le sondage), sinon après la vidéo de progrès.
  const withVideo = family.find((f) => (progress.get(f.registrationId)?.videos?.length ?? 0) > 0);
  const inviteMoment = released && !locked ? "bulletin" : withVideo ? "video" : null;
  const inviteName = inviteMoment === "bulletin" ? released!.player.firstName : withVideo?.firstName ?? "";
  const inviteUrl = inviteMoment ? await getTrialInviteUrl(email, account?.fullName) : null;
  // Demande de rencontre (JP, 16 déc. 2026) : rubrique en haut et en bas du bulletin remis.
  const meetingPeriod = released && !locked ? released.range.period : null;
  const meetingAsked = meetingPeriod ? await hasMeetingRequest(meetingPeriod, gate?.email ?? account?.email).catch(() => false) : false;
  const meeting = meetingPeriod ? <BulletinMeetingCard period={meetingPeriod} names={namesText} requested={meetingAsked} /> : null;
  const invite = inviteMoment && inviteUrl ? <FamilyInviteCard moment={inviteMoment} firstName={inviteName} url={inviteUrl} /> : null;
  return (
    <section className="insc-hero">
      <Container className="max-w-2xl">
        <div className="insc-hero-inner">
          <p className="text-xs uppercase tracking-[0.2em] text-accent-soft">Espace famille</p>
          <h1 className="insc-hero-title">Progression</h1>
          <p className="insc-hero-sub">Sa progression en vidéo (filmée au fil de la saison, avec un avant / après), son passeport et son parcours, puis son bulletin deux fois par saison : ses présences, ce que les éducatrices observent après chaque pratique, son bien-être, son leadership et ses objectifs.</p>
        </div>
      </Container>
      <Container className="max-w-2xl">
        <div style={{ display: "grid", gap: "1.5rem" }}>
          {family.map((f) => {
            const p = progress.get(f.registrationId);
            const pc = parcours.get(f.registrationId);
            return (
              <div key={`g-${f.registrationId}`} style={{ display: "grid", gap: "1.5rem" }}>
                {p ? <FamilyProgressVideos firstName={f.firstName} checkpoints={p.checkpoints} videos={p.videos} photoUrl={photos.get(f.registrationId) ?? null} /> : null}
                {pc ? <FamilyPassport registrationId={f.registrationId} firstName={f.firstName} photoUrl={photos.get(f.registrationId) ?? null} data={pc} /> : null}
              </div>
            );
          })}
          {locked && gate && gatePeriod ? (
            <BulletinGateSurvey
              period={gatePeriod}
              names={namesText}
              label={(released ?? lateGirls[0])?.range.label ?? (gatePeriod === "fin-saison" ? "Bulletin de fin de saison" : "Bulletin de mi-saison")}
              intro={gate.survey.intro}
              questions={gate.survey.questions}
              {...(released
                ? {}
                : !lateGirls.length
                ? { title: "Votre avis avant d'ouvrir votre espace famille", sub: "3 minutes pour nous dire franchement comment ça se passe. Ensuite, tout votre espace s'ouvre : horaire, matchs, progression." }
                : {
                    title: `Votre avis sur les débuts de ${namesText}`,
                    sub: `${names.length > 1 ? "Leur bulletin sera disponible" : "Son bulletin sera disponible"} ${LATE_BULLETIN_WHEN}. En attendant, votre avis nous aide beaucoup : 3 minutes.`
                  })}
            />
          ) : (
            <>
              {askGoogle && gate?.response ? (
                <BulletinGoogleReview period={gatePeriod!} url={googleUrl} facebookUrl={facebookUrl} draft={reviewDraft(gate.response.answers)} clicked={false} />
              ) : null}
              {meeting}
              {shown.map((b) => (
                <BulletinReport key={b.key} data={b.data!} periodHref={(p) => `/compte/progression?bulletin=${p}`} />
              ))}
              {meeting}
              {invite}
            </>
          )}
          {!bulletins.some((b) => b.data) && !noBulletinOnly ? (
            <div className="parent-card">
              <h2>Pas encore de bulletin</h2>
              <p className="parent-muted" style={{ margin: 0 }}>
                {regIds.size
                  ? "Le bulletin apparaît dès les premières évaluations de la saison."
                  : email
                    ? "Nous ne trouvons pas d'inscription à votre courriel : si l'autre parent a inscrit votre fille, reliez son profil dans « Mes enfants »."
                    : "Confirmez d'abord votre courriel (onglet Accueil) : le bulletin de votre fille apparaîtra ici."}{" "}
                {!regIds.size ? <Link href="/compte/espace" className="parent-link">Aller à l&apos;accueil →</Link> : null}
              </p>
            </div>
          ) : null}
        </div>
      </Container>
    </section>
  );
}
