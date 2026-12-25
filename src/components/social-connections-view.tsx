import "@/components/social-board.css";

import { DisconnectButton, KeysForm, RefreshButton, ScopeProvider } from "@/components/social-board";
import { canPublishWith } from "@/lib/content-agents-core";
import { callbackUrl, CONNECTIONS, personalSteps } from "@/lib/social-board-core";
import { connectionStatuses } from "@/lib/social-connect";
import type { SocialScope } from "@/lib/social-scope";

const atTime = (iso: string) => new Date(iso).toLocaleString("fr-CA", { timeZone: "America/Toronto", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Branchements des réseaux, pour l'académie ou pour le compte personnel de JP (`scope`) (admin seulement : clés d'app et jetons, chiffrés) : pour chaque réseau, ce que
 *  JP fait lui-même chez le réseau, les deux clés de l'app, puis « Brancher » (il se connecte lui-même ; aucun mot de
 *  passe ne passe par le site). */
export async function SocialConnectionsView({ scope, sp }: { scope: SocialScope; sp: { ok?: string; erreur?: string } }) {
  const statuses = await connectionStatuses(scope);
  const perso = scope === "perso";
  const any = statuses.some((s) => s.connected);

  return (
    <ScopeProvider scope={scope}>
    <div className="admin-content">
      <div className="sb" style={{ maxWidth: 900 }}>
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">{perso ? "Ma marque · JP Coach" : "Tableau de bord du contenu"}</p>
            <h1>{perso ? "Brancher tes comptes personnels" : "Brancher tes réseaux"}</h1>
            <p className="sb-lead">
              Une fois branché, le site lit chaque matin à 7 h tes abonnés, tes publications, leurs vues, le % de gens qui restent et les enregistrements. {perso
                ? "La permission de publier est demandée d'avance, mais le site ne publie rien sur tes comptes pour l'instant."
                : "La permission de publier est demandée d'avance, mais rien ne part sans ton interrupteur et ton clic sur chaque vidéo (Agents du contenu)."}{" "}
              Tu te connectes toi-même chez chaque réseau ; les clés et les jetons sont gardés chiffrés.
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
                {perso ? "Ton compte à toi, jamais celui de l'académie" : c.account}
                {s.account ? ` · branché sur ${s.account}` : ""}
                {s.lastSyncAt ? ` · dernière lecture le ${atTime(s.lastSyncAt)}` : ""}
              </p>
              {s.connected ? (
                <p className="sb-muted" style={{ marginBottom: 12 }}>
                  {canPublishWith(c.id, s.scopes) ? "Permission de publier : accordée." : "Permission de publier : pas encore. Clique « Rebrancher » pour l'accorder."}
                </p>
              ) : null}
              {s.lastError ? (
                <p className="sb-msg" data-tone="bad" style={{ marginBottom: 12 }}>
                  {s.lastError}
                </p>
              ) : null}
              {!s.connected ? (
                <ol className="sb-steps">
                  {(perso ? personalSteps(c.id, s.sharedKeys) : c.steps).map((step, i) => (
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
              {s.sharedKeys ? <p className="sb-muted">Les clés de l&apos;app de l&apos;académie servent aussi pour toi : rien à entrer.</p> : <KeysForm id={c.id} labels={c.keyLabels} hasKeys={s.hasKeys} />}
              <div className="sb-row" style={{ marginTop: 12 }}>
                {s.hasKeys ? (
                  <a className="sb-btn sb-btn-primary" href={`/api/admin/reseaux/connexion/${c.id}${perso ? "?compte=perso" : ""}`}>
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
    </ScopeProvider>
  );
}
