import "@/components/social-board.css";
import "@/components/content-agents.css";

import Link from "next/link";

import { CycleForm, MontageStudio } from "@/components/before-after-studio";
import { requireAdmin } from "@/lib/admin-auth";
import { BA_AD_ANGLE, BA_HOOKS, cycleLabel, frDay, frRange, gesturesText, MIN_WEEKS_APART } from "@/lib/before-after";
import { listMontageGirls } from "@/lib/before-after-repo";

export const metadata = { title: "Avant-après", robots: "noindex" };
export const dynamic = "force-dynamic";

/** L'avant-après, l'arme n°1 (JP, 10 déc. 2026) : chaque fille filmée sur le ball mastery à la semaine 0 et à la fin
 *  du cycle de 10 semaines, montée en reel vertical sans visage (pieds et ballon), rangée dans la file de publication. */
export default async function BeforeAfterPage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const { cycle, today, girls } = await listMontageGirls();
  const ready = girls.filter((g) => g.pair);
  const withBefore = girls.filter((g) => g.hasBefore).length;
  return (
    <div className="admin-content">
      <div className="sb">
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">On vise {cycle.weeks} semaines en interne, on promet 20 · semaine 0 le {frDay(cycle.start)}</p>
            <h1>Avant-après</h1>
            <p className="sb-lead">
              La même fille, le même geste, le même angle, des pieds aux genoux, 30 secondes chrono et ses touches comptées, à chaque prise. Pieds et ballon seulement : sans visage, sans nom, sans numéro, il n&apos;y a pas besoin de l&apos;autorisation photo. Will filme, le studio monte, tu approuves.
            </p>
          </div>
          <Link className="sb-btn" href="/admin/coaching/progression-video/demandes">
            Demandes de vidéos du jour
          </Link>
        </header>

        <p className="sb-callout">{cycleLabel(cycle, today)}</p>

        <div className="sb-grid">
          <section className="sb-card">
            <div className="sb-card-head">
              <h2>Où on en est</h2>
            </div>
            <ul className="sb-list">
              <li>{girls.length ? `${girls.length} filles ont au moins une vidéo de progression.` : "Aucune vidéo de progression pour l'instant : la semaine 0 se filme à la semaine test de Will."}</li>
              <li>{withBefore} {withBefore > 1 ? "ont leur avant" : "a son avant"} (semaine 0 ou 1).</li>
              <li>{ready.length} {ready.length > 1 ? "montages possibles" : "montage possible"} (au moins {MIN_WEEKS_APART} semaines d&apos;écart).</li>
              <li>Gestes signature : {gesturesText(cycle)}.</li>
            </ul>
            <h3 style={{ margin: "14px 0 6px", fontSize: "0.9rem" }}>Les prises de la saison</h3>
            <ul className="sb-list">
              {cycle.captures.map((c) => (
                <li key={c.id}>
                  {c.label} : du {frRange(c.from, c.to)}
                </li>
              ))}
            </ul>
            {role === "admin" ? (
              <div style={{ marginTop: 14 }}>
                <CycleForm start={cycle.start} weeks={cycle.weeks} gestures={cycle.gestures} />
              </div>
            ) : null}
          </section>
          <section className="sb-card">
            <div className="sb-card-head">
              <h2>Crochets et angle pub</h2>
            </div>
            <ul className="sb-list">
              {BA_HOOKS.slice(0, 5).map((h) => (
                <li key={h}>{h.replace("{w}", String(cycle.weeks))}</li>
              ))}
            </ul>
            <p className="sb-muted" style={{ marginTop: 10 }}>
              {BA_AD_ANGLE.replace("{w}", String(cycle.weeks))}
            </p>
          </section>
        </div>

        <section className="sb-card">
          <div className="sb-card-head">
            <h2>Montages prêts</h2>
            <span className="sb-muted">{ready.length}</span>
          </div>
          {ready.length ? (
            <ul className="ba-girls">
              {ready.map((g) => (
                <li key={g.registrationId}>
                  <div className="sb-row" style={{ justifyContent: "space-between" }}>
                    <strong>{g.name}</strong>
                    <span className="sb-muted">
                      {g.group} · {g.pair!.weeksApart} semaines d&apos;écart{g.pair!.sameGesture ? "" : " · geste à vérifier"}
                    </span>
                  </div>
                  <MontageStudio registrationId={g.registrationId} beforeId={g.pair!.before.id} afterId={g.pair!.after.id} weeksApart={g.pair!.weeksApart} gesture={g.pair!.after.gesture ?? g.pair!.before.gesture} scriptId={g.scriptId} touchesBefore={g.pair!.before.touches} touchesAfter={g.pair!.after.touches} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="sb-empty">Pas encore de paire : il faut l&apos;avant d&apos;une fille et une vidéo du même geste au moins {MIN_WEEKS_APART} semaines plus tard.</p>
          )}
        </section>
      </div>
    </div>
  );
}
