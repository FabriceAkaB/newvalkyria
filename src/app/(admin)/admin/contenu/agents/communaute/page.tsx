import "@/components/social-board.css";
import "@/components/content-agents.css";

import Link from "next/link";

import { InboxReply, RunButton } from "@/components/content-agents";
import { requireAdmin } from "@/lib/admin-auth";
import { getMachineSettings, listInbox } from "@/lib/content-machine-repo";

export const metadata = { title: "Commentaires et messages", robots: "noindex" };
export const dynamic = "force-dynamic";

const atTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("fr-CA", { timeZone: "America/Toronto", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";

const INTENT: Record<string, string> = {
  ete: "Camps d'été",
  essai: "Veut essayer",
  prix: "Demande le prix",
  horaire_lieu: "Où, quand",
  age: "Âge",
  garcon: "Garçon",
  merci: "Compliment",
  negatif: "Délicat : JP répond",
  autre: "Autre"
};

/** Le gestionnaire de communauté : chaque commentaire et message privé lu par l'API, avec une réponse préparée.
 *  JP ou Christine la corrigent et l'envoient ; rien ne part seul. */
export default async function CommunautePage() {
  const role = await requireAdmin({ roles: ["admin", "gerante"] });
  const [items, settings] = await Promise.all([listInbox(), getMachineSettings()]);
  const todo = items.filter((i) => i.status === "a_valider" || i.status === "erreur");
  const done = items.filter((i) => i.status === "envoye" || i.status === "ignore").slice(0, 20);
  return (
    <div className="admin-content">
      <div className="sb">
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">Gestionnaire de communauté · lu toutes les heures</p>
            <h1>Commentaires et messages</h1>
            <p className="sb-lead">
              Une réponse prête pour chaque commentaire et message privé Instagram. {role === "admin" ? "Toi ou Christine" : "Toi ou JP"} la corrigez si besoin, puis « Valider et envoyer ». Jamais de prix écrit : l&apos;essai gratuit d&apos;abord.
            </p>
          </div>
          {settings.community ? <RunButton action="inbox" label="Lire maintenant" /> : null}
        </header>
        {!settings.community ? (
          <p className="sb-callout">
            La lecture des commentaires et messages n&apos;est pas activée. {role === "admin" ? <Link href="/admin/contenu/agents#reglages">L&apos;activer dans les réglages des agents</Link> : "JP l'active dans les réglages des agents."}
          </p>
        ) : null}
        <section className="sb-card">
          <div className="sb-card-head">
            <h2>À répondre</h2>
            <span className="sb-muted">{todo.length}</span>
          </div>
          {todo.length ? (
            <ul className="ca-inbox">
              {todo.map((i) => (
                <li key={i.id}>
                  <div className="ca-contact-head">
                    <strong>@{i.author ?? "inconnu"}</strong>
                    <span className="ca-tag">{i.kind === "message" ? "Message privé" : "Commentaire"}</span>
                    {i.intent ? <span className="sb-muted">{INTENT[i.intent] ?? i.intent}</span> : null}
                    <span className="sb-muted">{atTime(i.receivedAt)}</span>
                    {i.mediaPermalink ? (
                      <a className="sb-link" href={i.mediaPermalink} target="_blank" rel="noreferrer">
                        Voir la publication
                      </a>
                    ) : null}
                  </div>
                  <p className="ca-quote">{i.text}</p>
                  {i.status === "erreur" ? (
                    <p className="sb-msg" data-tone="bad">
                      Pas parti : {i.error}
                    </p>
                  ) : null}
                  <InboxReply id={i.id} suggested={i.replyText ?? i.suggestedReply} disabled={!settings.community} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="sb-empty">{settings.community ? "Rien à répondre pour l'instant." : "Les commentaires arriveront ici dès que la lecture sera activée et Instagram branché."}</p>
          )}
        </section>
        {done.length ? (
          <section className="sb-card">
            <div className="sb-card-head">
              <h2>Déjà traités</h2>
            </div>
            <ul className="ca-inbox">
              {done.map((i) => (
                <li key={i.id} className="ca-done">
                  <div className="ca-contact-head">
                    <strong>@{i.author ?? "inconnu"}</strong>
                    <span className="sb-muted">
                      {i.status === "envoye" ? `Répondu par ${i.validatedBy ?? ""} ${atTime(i.sentAt)}` : `Mis de côté par ${i.validatedBy ?? ""}`}
                    </span>
                  </div>
                  <p className="ca-quote">{i.text}</p>
                  {i.replyText ? <p className="sb-muted">↳ {i.replyText}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
