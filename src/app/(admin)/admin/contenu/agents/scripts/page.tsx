import "@/components/social-board.css";
import "@/components/content-agents.css";

import Link from "next/link";

import { CopyButton, ReelPrep, RunButton, ScriptStatus } from "@/components/content-agents";
import { requireAdmin } from "@/lib/admin-auth";
import { targetOf, themeOf } from "@/lib/avatar-core";
import { familyOf, funnelLabel } from "@/lib/content-plan-90";
import { CONSENT_SHOTS, ctaOf, formatLabel, nextGoodSlot, publishBlockers, PUBLISH_STATE_LABEL, type PublishState } from "@/lib/content-machine";
import { getMachineSettings, getPhotoConsentCount, listScripts, type ScriptRow } from "@/lib/content-machine-repo";
import { connectionStatuses } from "@/lib/social-connect";

export const metadata = { title: "Scripts et reels d'essai", robots: "noindex" };
export const dynamic = "force-dynamic";

const longDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const atTime = (iso: string) => new Date(iso).toLocaleString("fr-CA", { timeZone: "America/Toronto", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const stateTone = (s: string | null) => (s === "publie" ? "good" : s === "erreur" ? "warn" : s === "approuve" || s === "en_traitement" ? "good" : "off");

/** Le scénariste et le publicateur : les scripts du jour (accroche, corps, appel, plans, légende), puis la file des
 *  reels d'essai à préparer, approuver et publier. */
export default async function ScriptsPage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const [scripts, settings, statuses, consent] = await Promise.all([listScripts(21), getMachineSettings(), connectionStatuses(), getPhotoConsentCount()]);
  const metaConnected = statuses.some((s) => s.id === "meta" && s.connected);
  const now = new Date();
  const taken = scripts.map((s) => s.publishAt).filter((x): x is string => !!x);
  const queue = scripts.filter((s) => s.publishState).sort((a, b) => (a.publishAt ?? "").localeCompare(b.publishAt ?? ""));
  const ideas = scripts.filter((s) => !s.publishState);
  const byDay = new Map<string, ScriptRow[]>();
  for (const s of ideas) {
    const d = s.inspiration?.day ?? s.createdAt.slice(0, 10);
    byDay.set(d, [...(byDay.get(d) ?? []), s]);
  }

  const card = (s: ScriptRow) => {
    const blockers = publishBlockers({ now, publishEnabled: settings.publish, metaConnected, videoPath: s.videoPath, caption: s.caption, publishAt: s.publishAt, approvedAt: s.approvedAt, consentCheckedAt: s.consentCheckedAt, state: s.publishState });
    const fam = familyOf(s.family);
    const insp = s.inspiration;
    // Ce que le script vise dans l'avatar vivant (/admin/acquisition/avatar).
    const vise = themeOf(insp?.avatar) ?? targetOf([s.angle, s.hook, s.message].filter(Boolean).join("\n"), s.angle);
    const scriptText = [`ACCROCHE : ${s.hook ?? ""}`, "", s.message ?? "", "", `APPEL : ${ctaOf(s.cta).text}`, "", "PLANS :", s.shots ?? ""].join("\n");
    return (
      <article key={s.id} className="sb-card ca-script">
        <div className="ca-script-head">
          <div>
            <h3>{s.title}</h3>
            <div className="ca-meta">
              <span>{formatLabel(insp?.faceless)}</span>
              {fam ? <span>· {fam.label}</span> : null}
              {s.funnel ? <span>· {funnelLabel(s.funnel)}</span> : null}
              {s.shootOn ? <span>· à filmer le {longDay(s.shootOn)}</span> : null}
              {insp?.by ? <span>· {insp.by}</span> : null}
            </div>
            <p className="sb-muted" style={{ marginTop: 4 }}>
              Vise :{" "}
              {vise ? (
                <Link className="sb-link" href={`/admin/acquisition/avatar#theme-${vise.id}`}>
                  {vise.label}
                </Link>
              ) : (
                "— (aucune douleur de l'avatar reconnue)"
              )}
            </p>
          </div>
          {s.publishState ? (
            <span className="sb-status" data-tone={stateTone(s.publishState)}>
              {PUBLISH_STATE_LABEL[s.publishState as PublishState] ?? s.publishState}
            </span>
          ) : null}
        </div>
        <div>
          <p className="ca-label">Accroche (3 premières secondes)</p>
          <p className="ca-hook">{s.hook}</p>
        </div>
        <div>
          <p className="ca-label">Corps</p>
          <p className="ca-block">{s.message}</p>
        </div>
        <div>
          <p className="ca-label">Appel</p>
          <p className="ca-block">{ctaOf(s.cta).text}</p>
        </div>
        <details>
          <summary className="sb-link">Plans à filmer et pourquoi ce script</summary>
          <p className="ca-block" style={{ marginTop: 8 }}>
            {s.shots}
          </p>
          <p className="sb-muted" style={{ marginTop: 8 }}>
            {s.angle}{" "}
            {insp?.permalink ? (
              <a className="sb-link" href={insp.permalink} target="_blank" rel="noreferrer">
                Voir l&apos;original
              </a>
            ) : null}
          </p>
        </details>
        <div className="sb-row">
          <CopyButton text={scriptText} label="Copier le script" />
          <ScriptStatus id={s.id} status={s.status} />
        </div>
        {s.publishState === "publie" ? (
          <p className="sb-muted">
            Publié le {s.publishedAt ? atTime(s.publishedAt) : ""} en {s.trialReel ? "reel d'essai" : "reel"}. Ses vues et sa rétention arrivent avec la lecture de 7 h et la leçon de 21 h.
          </p>
        ) : s.publishState === "erreur" ? (
          <p className="sb-msg" data-tone="bad">
            {s.publishError}
          </p>
        ) : null}
        {s.publishState && s.networks.some((n) => n !== "instagram") ? (
          <p className="sb-muted">
            Aussi :{" "}
            {s.networks
              .filter((n) => n !== "instagram")
              .map((n) => {
                const p = s.networkPosts[n];
                const label = n === "facebook" ? "Facebook" : n === "youtube" ? "YouTube" : "TikTok";
                const state = !p ? "en attente de ton clic et de l'heure" : p.state === "publie" ? `publié${p.privateOnly ? " en privé (app pas encore vérifiée : le rendre public)" : ""}` : p.state === "brouillon" ? "en brouillon dans l'appli TikTok (touche « Publier »)" : p.state === "erreur" ? `erreur : ${p.error ?? ""}` : p.state;
                return `${label} ${state}`;
              })
              .join(" · ")}
          </p>
        ) : null}
        {s.publishState !== "publie" && s.publishState !== "en_traitement" ? (
          <details className="ca-details" open={!!s.publishState}>
            <summary>Préparer le reel d&apos;essai (vidéo, légende, heure)</summary>
            <ReelPrep
              id={s.id}
              caption={s.caption ?? ""}
              publishAt={s.publishAt}
              suggestedAt={nextGoodSlot(now, taken)}
              hasVideo={!!s.videoPath}
              trialReel={s.trialReel}
              trialStrategy={s.trialStrategy}
              state={s.publishState}
              approved={!!s.approvedAt}
              isAdmin={role === "admin"}
              blockers={blockers.filter((b) => b !== "Pas encore approuvé par JP.")}
            />
          </details>
        ) : null}
      </article>
    );
  };

  return (
    <div className="admin-content">
      <div className="sb">
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">Scénariste chaque matin à 7 h · publicateur toutes les heures, après ton clic</p>
            <h1>Scripts et reels d&apos;essai</h1>
            <p className="sb-lead">
              3 scripts par jour, écrits pour le parent d&apos;une fille de 8 à 14 ans dans les Laurentides, sans visage d&apos;abord. Tu filmes, tu déposes la vidéo montée, tu approuves : Instagram la montre aux gens qui ne te suivent pas encore.
            </p>
          </div>
          <RunButton action="scenariste" label="Écrire les scripts du jour" />
        </header>

        <p className="sb-callout">
          Autorisation photo : {consent ? `${consent.withConsent} filles sur ${consent.total}` : "presque aucune fille"} l&apos;ont. Aucune fille sans autorisation ne doit être reconnaissable : {CONSENT_SHOTS}. Tu le confirmes en cochant la case avant d&apos;approuver chaque reel.
        </p>

        {!settings.publish || !metaConnected ? (
          <p className="sb-callout">
            {!metaConnected ? "Instagram n'est pas branché" : "La permission de publier n'est pas activée"} : tu peux déjà préparer et approuver, rien ne partira avant que ce soit fait.{" "}
            <Link href="/admin/contenu/agents#reglages">Réglages des agents</Link>
          </p>
        ) : null}

        <section className="sb-card" id="file">
          <div className="sb-card-head">
            <h2>La file de publication</h2>
            <span className="sb-muted">{queue.length ? `${queue.length} reel${queue.length > 1 ? "s" : ""}` : ""}</span>
          </div>
          {queue.length ? <div className="ca-scripts">{queue.map(card)}</div> : <p className="sb-empty">Aucun reel en préparation : ouvre « Préparer le reel d&apos;essai » sous un script une fois la vidéo montée.</p>}
        </section>

        <section className="ca-scripts" aria-label="Scripts par jour">
          {byDay.size ? (
            [...byDay.entries()].map(([day, list]) => (
              <div key={day} className="ca-scripts">
                <h2 className="sb-day">Scripts du {longDay(day)}</h2>
                {list.map(card)}
              </div>
            ))
          ) : (
            <p className="sb-empty">Pas encore de script : le scénariste écrit chaque matin à 7 h, ou clique « Écrire les scripts du jour ».</p>
          )}
        </section>
      </div>
    </div>
  );
}
