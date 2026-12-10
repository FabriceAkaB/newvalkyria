import "@/components/social-board.css";
import "@/components/content-agents.css";

import Link from "next/link";

import { ContactActions, CopyButton, HundredCounter, RefreshContacts } from "@/components/content-agents";
import { requireAdmin } from "@/lib/admin-auth";
import { CONTACT_KINDS, contactKindLabel, HUNDRED_GOAL, HUNDRED_KINDS, hundredProgress, MAGNET_SLUG } from "@/lib/content-machine";
import { getDailyContacts, magnetLeads } from "@/lib/content-machine-repo";

export const metadata = { title: "Contacts du jour", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Les 10 contacts du jour ($100M Leads, JP 10 déc. 2026 : les contacts chauds d'abord, tous les jours) : familles
 *  actuelles pour une amie, anciennes familles pour l'été, familles de l'essai pour un merci, prospects, réseau de
 *  Christine. Chacun vérifié par le nom de la joueuse et le courriel du parent ; « C'est envoyé » le note. */
export default async function ContactsPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const [state, magnet] = await Promise.all([getDailyContacts(), magnetLeads(30).catch(() => ({ count: 0, last: [] }))]);
  const done = Object.keys(state.done).length;
  const magnetUrl = `https://www.newvalkyria.com/${MAGNET_SLUG}`;
  const hundred = hundredProgress(state.actions, done);
  return (
    <div className="admin-content">
      <div className="sb">
        <header className="sb-head">
          <div>
            <p className="sb-eyebrow">$100M Leads · les contacts chauds, 10 par jour</p>
            <h1>Qui joindre aujourd&apos;hui</h1>
            <p className="sb-lead">
              {state.items.length ? (
                <>
                  <strong>
                    {done} sur {state.items.length}
                  </strong>{" "}
                  envoyés. Chaque message est prêt : copie-le, envoie-le de ton téléphone, puis « C&apos;est envoyé ». Une famille contactée ne revient pas avant 21 jours.
                </>
              ) : (
                "Personne à joindre pour l'instant : toutes les familles ont été contactées ces 21 derniers jours."
              )}
            </p>
          </div>
          <RefreshContacts />
        </header>

        <section className="sb-card" id="regle-des-100">
          <div className="sb-card-head">
            <h2>La règle des 100 : {hundred.total} sur {HUNDRED_GOAL} aujourd&apos;hui</h2>
            <span className="sb-muted">{hundred.left ? `encore ${hundred.left}` : "Journée gagnée"}</span>
          </div>
          <div className="ca-progress" role="progressbar" aria-valuemin={0} aria-valuemax={HUNDRED_GOAL} aria-valuenow={hundred.total}>
            <span style={{ width: `${hundred.pct}%` }} />
          </div>
          <p className="sb-muted" style={{ margin: "10px 0" }}>
            100 gestes par jour vers de vraies personnes, toi et Christine ensemble : plus de conversations, plus d&apos;essais. Les contacts du jour envoyés comptent déjà comme messages. Aux familles de l&apos;essai : un merci, jamais d&apos;offre ni de prix.
          </p>
          <HundredCounter kinds={HUNDRED_KINDS.map((k) => ({ id: k.id, label: k.label, count: k.id === "message" ? hundred.byKind.message - done : hundred.byKind[k.id] }))} />
          <ul className="sb-list" style={{ marginTop: 10 }}>
            {HUNDRED_KINDS.map((k) => (
              <li key={k.id}>
                <span className="sb-sub">
                  {k.label} : {k.how}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="sb-card">
          <div className="sb-card-head">
            <h2>La liste du jour</h2>
            <span className="sb-muted">{CONTACT_KINDS.map((k) => `${k.quota} ${k.label.toLowerCase()}`).join(" · ")}</span>
          </div>
          {state.items.length ? (
            <ul className="ca-contacts">
              {state.items.map((c) => (
                <li key={c.key} className={state.done[c.key] ? "ca-done" : undefined}>
                  <div className="ca-contact-head">
                    <strong>
                      {c.girl} {c.lastName ?? ""}
                    </strong>
                    <span className="ca-tag">{contactKindLabel(c.kind)}</span>
                    <span className="sb-muted">
                      {c.parentName ?? "Parent"} · {c.context}
                      {c.parentPhone ? ` · ${c.parentPhone}` : c.parentEmail ? ` · ${c.parentEmail}` : ""}
                    </span>
                  </div>
                  <p className="ca-quote">{c.message}</p>
                  <ContactActions contactKey={c.key} message={c.message} phone={c.parentPhone} email={c.parentEmail} done={!!state.done[c.key]} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="sb-empty">La liste est vide. Ajoute des filles à suivre dans la <Link href="/admin/relances/prospects">liste des prospects</Link> (le réseau de Christine : « Qui fait le suivi » = Christine).</p>
          )}
          <p className="sb-muted" style={{ marginTop: 12 }}>
            Familles de l&apos;essai : seulement un merci de leur présence, jamais d&apos;offre ni de prix. Avant chaque liste, la joueuse est vérifiée par son nom et par le courriel du parent dans toutes les inscriptions payées.
          </p>
        </section>

        <section className="sb-card" id="aimant">
          <div className="sb-card-head">
            <h2>L&apos;aimant à prospects : la routine de 10 minutes</h2>
            <a className="sb-link" href={`/${MAGNET_SLUG}`} target="_blank" rel="noreferrer">
              Voir la page
            </a>
          </div>
          <p className="sb-muted">
            Un parent laisse son courriel, reçoit la routine de ball mastery à faire à la maison, et devient un prospect (tâche « appeler demain » à ton nom, Christine en copie du courriel).{" "}
            {magnet.count ? `${magnet.count} demande${magnet.count > 1 ? "s" : ""} ces 30 derniers jours : ${magnet.last.map((l) => l.name).join(", ")}.` : "Aucune demande pour l'instant."}
          </p>
          <div className="sb-row" style={{ marginTop: 10 }}>
            <CopyButton text={`${magnetUrl}?source=instagram`} label="Copier le lien pour Instagram" />
            <CopyButton text={`Commente ROUTINE et je t'envoie la routine de ball mastery de 10 minutes à faire à la maison avec ta fille. Ou directement ici : ${magnetUrl}`} label="Copier l'appel pour un reel" />
          </div>
        </section>
      </div>
    </div>
  );
}
