import "@/components/social-board.css";

import { DisconnectButton, KeysForm, RefreshButton } from "@/components/social-board";
import { requireAdmin } from "@/lib/admin-auth";
import { callbackUrl, CONNECTIONS } from "@/lib/social-board-core";
import { connectionStatuses } from "@/lib/social-connect";

export const metadata = { title: "Création de contenu — Branchements", robots: "noindex" };
export const dynamic = "force-dynamic";

const atTime = (iso: string) => new Date(iso).toLocaleString("fr-CA", { timeZone: "America/Toronto", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Branchements du tableau de bord (admin seulement : clés d'app et jetons, chiffrés) : pour chaque réseau, ce que
 *  JP fait lui-même chez le réseau, les deux clés de l'app, puis « Brancher » (il se connecte lui-même ; aucun mot de
 *  passe ne passe par le site). */
export default async function BranchementsPage({ searchParams }: { searchParams: Promise<{ ok?: string; erreur?: string }> }) {
  await requireAdmin({ roles: ["admin"] });
  const [statuses, sp] = await Promise.all([connectionStatuses(), searchParams]);
  const any = statuses.some((s) => s.connected);

  return (
    <div className="admin-content">
      <div className="sb" style={{ maxWidth: 900 }}>
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">Tableau de bord du contenu</p>
            <h1>Brancher tes réseaux</h1>
            <p className="sb-lead">
              Une fois branché, le site lit chaque matin à 7 h tes abonnés, tes publications, leurs vues, le % de gens qui restent et les enregistrements. Il lit seulement : il ne publie jamais
              rien. Tu te connectes toi-même chez chaque réseau ; les clés et les jetons sont gardés chiffrés.
            </p>
          </div>
          {any ? <RefreshButton /> : null}
        </header>

        {sp.ok ? (
          <p className="sb-msg" data-tone="good" role="status">
            {sp.ok}
          </p>
        ) : null}
        {sp.erreur ? (
          <p className="sb-msg" data-tone="bad" role="alert">
            {sp.erreur}
          </p>
        ) : null}

        {CONNECTIONS.map((c) => {
          const s = statuses.find((x) => x.id === c.id)!;
          const tone = s.connected ? (s.lastError ? "warn" : "good") : "off";
          return (
            <section key={c.id} className="sb-card">
              <div className="sb-card-head">
                <h2>{c.label}</h2>
                <span className="sb-status" data-tone={tone}>
                  {s.connected ? (s.lastError ? "Branché, à vérifier" : "Branché") : s.hasKeys ? "Clés entrées, pas branché" : "Pas branché"}
                </span>
              </div>
              <p className="sb-muted" style={{ marginBottom: 12 }}>
                {c.account}
                {s.account ? ` · branché sur ${s.account}` : ""}
                {s.lastSyncAt ? ` · dernière lecture le ${atTime(s.lastSyncAt)}` : ""}
              </p>
              {s.lastError ? (
                <p className="sb-msg" data-tone="bad" style={{ marginBottom: 12 }}>
                  {s.lastError}
                </p>
              ) : null}
              {!s.connected ? (
                <ol className="sb-steps">
                  {c.steps.map((step, i) => (
                    <li key={i}>
                      {step.includes(callbackUrl(c.id)) ? (
                        <>
                          {step.replace(callbackUrl(c.id), "")}
                          <code>{callbackUrl(c.id)}</code>
                        </>
                      ) : (
                        step
                      )}
                    </li>
                  ))}
                </ol>
              ) : null}
              <KeysForm id={c.id} labels={c.keyLabels} hasKeys={s.hasKeys} />
              <div className="sb-row" style={{ marginTop: 12 }}>
                {s.hasKeys ? (
                  <a className="sb-btn sb-btn-primary" href={`/api/admin/reseaux/connexion/${c.id}`}>
                    {s.connected ? "Rebrancher" : "Brancher"}
                  </a>
                ) : null}
                {s.hasKeys ? <span className="sb-muted">Clé d&apos;app : {s.appIdHint}</span> : null}
                {s.connected ? <DisconnectButton id={c.id} /> : null}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
