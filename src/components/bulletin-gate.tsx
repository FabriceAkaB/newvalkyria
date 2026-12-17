"use client";

import { Check, Copy, ExternalLink, Lock, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import type { SurveyQuestion } from "@/lib/surveys-repo";

import "./bulletin-gate.css";

/** Espace famille, Progression (P4.8.18) : le bulletin remis reste fermé tant que le parent n'a pas répondu au
 *  sondage (3 minutes). À l'envoi, la page se recharge et le bulletin s'ouvre. Jetons --adm-*, une colonne au téléphone. */

const SCALE5 = ["Pas du tout", "Peu", "Moyen", "Bien", "Excellent"];

export function BulletinGateSurvey({
  period,
  names,
  label,
  intro,
  questions,
  title,
  sub
}: {
  period: "mi-saison" | "fin-saison";
  names: string;
  label: string;
  intro: string | null;
  questions: SurveyQuestion[];
  /** Arrivée tardive (JP, 15 déc. 2026) : pas de bulletin cette fois, le sondage quand même, avec son propre titre. */
  title?: string;
  sub?: string;
}) {
  const router = useRouter();
  const [a, setA] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Brouillon gardé sur l'appareil (JP, 16 déc. 2026 : une maman a perdu ses réponses quand la page a planté après une
  // mise à jour du site) : chaque réponse est gardée et revient si la page se recharge ; effacé une fois envoyé.
  const draftKey = `nv-bulletin-sondage:${period}`;
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    try {
      const raw = window.localStorage.getItem(draftKey);
      const saved = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- brouillon lu une seule fois sur l'appareil
      if (saved && typeof saved === "object") setA((cur) => ({ ...saved, ...cur }));
    } catch {
      /* navigation privée ou brouillon illisible : on repart de zéro */
    }
  }, [draftKey]);
  const set = (id: string, v: unknown) =>
    setA((cur) => {
      const next = { ...cur, [id]: v };
      try {
        window.localStorage.setItem(draftKey, JSON.stringify(next));
      } catch {
        /* stockage plein ou interdit : la réponse reste à l'écran */
      }
      return next;
    });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/compte/bulletin-sondage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "repondre", period, answers: a })
    }).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (!res?.ok) {
      setBusy(false);
      return setError(json?.error ?? "Pas envoyé : vérifiez votre connexion et réessayez.");
    }
    try {
      window.localStorage.removeItem(draftKey);
    } catch {
      /* rien à effacer */
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
    router.refresh();
  };

  return (
    <form className="nvg" onSubmit={submit} aria-label={`Sondage avant le ${label.toLowerCase()}`}>
      <header className="nvg-head">
        <span className="nvg-lock" aria-hidden>
          <Lock size={20} strokeWidth={1.75} />
        </span>
        <div>
          <h2 className="nvg-title">{title ?? `Le ${label.charAt(0).toLowerCase() + label.slice(1)} de ${names} est prêt`}</h2>
          <p className="nvg-sub">{sub ?? (intro || "Répondez d'abord à ce court sondage (3 minutes) : le bulletin s'ouvre juste après.")}</p>
        </div>
      </header>

      <ol className="nvg-list">
        {questions.map((q, idx) => (
          <li key={q.id} className="nvg-q">
            <fieldset>
              <legend className="nvg-label">
                <span className="nvg-num">{idx + 1}</span>
                <span>
                  {q.label}
                  {q.required ? <span className="nvg-req" aria-label="obligatoire"> *</span> : null}
                </span>
              </legend>
              {q.help ? <p className="nvg-help">{q.help}</p> : null}
              <Answer q={q} value={a[q.id]} onChange={(v) => set(q.id, v)} />
            </fieldset>
          </li>
        ))}
      </ol>

      {error ? (
        <p className="nvg-error" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="nvg-submit" disabled={busy}>
        {busy ? "Envoi…" : "Envoyer et voir le bulletin"}
      </button>
      <p className="nvg-foot">Vos réponses sont lues par l&apos;équipe de l&apos;académie seulement. Seul votre avis peut paraître ailleurs, et seulement si vous le choisissez.</p>
    </form>
  );
}

function Answer({ q, value, onChange }: { q: SurveyQuestion; value: unknown; onChange: (v: unknown) => void }) {
  if (q.type === "note10" || q.type === "echelle5") {
    const values = q.type === "note10" ? Array.from({ length: 11 }, (_, i) => i) : [1, 2, 3, 4, 5];
    return (
      <div className={q.type === "note10" ? "nvg-scale nvg-scale--10" : "nvg-scale"} role="radiogroup" aria-label={q.label}>
        {values.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} data-on={value === n || undefined} onClick={() => onChange(n)} title={q.type === "echelle5" ? SCALE5[n - 1] : undefined}>
            {q.type === "echelle5" ? SCALE5[n - 1] : n}
          </button>
        ))}
      </div>
    );
  }
  if (q.type === "choix" || q.type === "oui_non") {
    const opts = q.type === "oui_non" ? ["Oui", "Non"] : q.options ?? [];
    return (
      <div className="nvg-chips" role="radiogroup" aria-label={q.label}>
        {opts.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o} data-on={value === o || undefined} onClick={() => onChange(value === o ? undefined : o)}>
            {o}
          </button>
        ))}
      </div>
    );
  }
  if (q.type === "choix_multiple") {
    const cur = Array.isArray(value) ? (value as string[]) : [];
    return (
      <div className="nvg-chips" role="group" aria-label={q.label}>
        {(q.options ?? []).map((o) => {
          const on = cur.includes(o);
          return (
            <button key={o} type="button" aria-pressed={on} data-on={on || undefined} onClick={() => onChange(on ? cur.filter((x) => x !== o) : [...cur, o])}>
              {on ? <Check size={14} strokeWidth={2.25} aria-hidden /> : null}
              {o}
            </button>
          );
        })}
      </div>
    );
  }
  return <textarea className="nvg-text" rows={2} maxLength={4000} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)} aria-label={q.label} />;
}

/** Au-dessus du bulletin ouvert, pour un parent qui a donné 9 ou 10 (P3.8.19) : son texte est copié et la fenêtre d'avis de
 *  la fiche Google s'ouvre ; c'est lui qui choisit ses étoiles et clique « Publier » (règle de Google). Jamais de cadeau. */
export function BulletinGoogleReview({ period, url, facebookUrl = null, draft, clicked }: { period: "mi-saison" | "fin-saison"; url: string | null; facebookUrl?: string | null; draft: string; clicked: boolean }) {
  const [text, setText] = useState(draft);
  const [done, setDone] = useState(clicked);
  const [copied, setCopied] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [network, setNetwork] = useState<"Google" | "Facebook">(url ? "Google" : "Facebook");
  if (hidden) return null;

  const open = (target: string, name: "Google" | "Facebook") => {
    // Copie lancée pendant que la page a encore le focus, puis la fenêtre d'avis (même clic : pas bloquée).
    const t = text.trim();
    if (t && navigator.clipboard) navigator.clipboard.writeText(t).then(() => setCopied(true), () => setCopied(false));
    window.open(target, "_blank", "noopener");
    setNetwork(name);
    setDone(true);
    void fetch("/api/compte/bulletin-sondage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "google", period }) }).catch(() => null);
  };

  return (
    <section className="nvg nvg--review" aria-label="Laisser un avis">
      <header className="nvg-head">
        <span className="nvg-lock nvg-lock--star" aria-hidden>
          <Star size={20} strokeWidth={1.75} />
        </span>
        <div>
          <h2 className="nvg-title">Merci ! Votre avis public compte, bon comme moins bon</h2>
          <p className="nvg-sub">
            {url && facebookUrl
              ? "Un seul texte, deux clics : publiez-le sur Facebook puis sur Google. En 40 secondes, votre avis aide d'autres parents à nous connaître et nous aide à nous améliorer."
              : "En 20 secondes, votre avis aide d'autres parents à nous connaître et nous aide à nous améliorer. Dites-le comme vous le pensez."}
          </p>
        </div>
      </header>
      <label className="nvg-label nvg-label--plain" htmlFor="nvg-review-text">
        Votre texte (vous pouvez le modifier)
      </label>
      <textarea id="nvg-review-text" className="nvg-text" rows={3} maxLength={3000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ce que votre fille vit à l'académie, ce que vous aimez…" />
      {done && url && facebookUrl ? (
        <p className="nvg-help" style={{ margin: 0 }}>
          {network === "Facebook" ? "Étape 2 : le même texte sur Google, en un clic." : "Étape 2 : le même texte sur Facebook, en un clic."}
        </p>
      ) : null}
      {url ? (
        <button type="button" className="nvg-submit" onClick={() => open(url, "Google")}>
          <Copy size={16} strokeWidth={2} aria-hidden /> Laisser cet avis sur Google <ExternalLink size={15} strokeWidth={2} aria-hidden />
        </button>
      ) : null}
      {facebookUrl ? (
        <button type="button" className="nvg-submit" onClick={() => open(facebookUrl, "Facebook")}>
          <Copy size={16} strokeWidth={2} aria-hidden /> Recommander l&apos;académie sur Facebook <ExternalLink size={15} strokeWidth={2} aria-hidden />
        </button>
      ) : null}
      {done ? (
        <p className="nvg-ok" role="status">
          <Check size={16} strokeWidth={2.25} aria-hidden /> {copied ? "Texte copié. " : ""}
          {network === "Google"
            ? "Dans la fenêtre Google : choisissez vos étoiles, collez le texte (appui long, puis « Coller ») et touchez « Publier »."
            : "Sur Facebook : touchez « Oui » à « Recommandez-vous New Valkyria ? », collez le texte (appui long, puis « Coller ») et touchez « Publier »."}
        </p>
      ) : (
        <p className="nvg-foot">{url ? "Google et Facebook demandent" : "Facebook demande"} que ce soit vous qui publiez : le bouton copie votre texte et ouvre la page d&apos;avis de l&apos;académie.</p>
      )}
      <button type="button" className="nvg-later" onClick={() => setHidden(true)}>
        {done ? "Fermer" : "Plus tard"}
      </button>
    </section>
  );
}

/** Demande de rencontre (JP, 16 déc. 2026) : une rubrique en haut et en bas du bulletin. Le parent demande à parler de
 *  sa fille ; l'équipe le rappelle pour lui donner une date (au retour des Fêtes, ou pendant une pratique). */
export function BulletinMeetingCard({ period, names, requested }: { period: "mi-saison" | "fin-saison"; names: string; requested: boolean }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(requested);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/compte/bulletin-sondage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "rencontre", period, note })
    }).catch(() => null);
    const json = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError(json?.error ?? "Pas envoyé : vérifiez votre connexion et réessayez.");
    setDone(true);
  };
  return (
    <section className="nvg nvg--meet" aria-label="Demander une rencontre">
      <h2 className="nvg-title">Parler de {names} avec l&apos;équipe</h2>
      {done ? (
        <p className="nvg-sub">
          <Check size={16} strokeWidth={2.25} aria-hidden style={{ display: "inline", verticalAlign: "-3px", marginRight: 4 }} /> Demande reçue. Nous vous recontacterons pour vous donner une date : au retour des Fêtes, ou pendant une
          pratique où nous vous rencontrerons.
        </p>
      ) : (
        <>
          <p className="nvg-sub">Une question sur ce bulletin, ou envie d&apos;en discuter de vive voix ? Faites une demande : nous vous recontacterons pour vous donner une date, au retour des Fêtes ou pendant une pratique.</p>
          {open ? (
            <>
              <textarea className="nvg-text" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="De quoi aimeriez-vous parler ? (facultatif)" aria-label="Sujet de la rencontre" />
              {error ? <p className="nvg-error" role="alert">{error}</p> : null}
              <button type="button" className="nvg-submit" disabled={busy} onClick={send}>
                {busy ? "Envoi…" : "Envoyer ma demande"}
              </button>
            </>
          ) : (
            <button type="button" className="nvg-submit" onClick={() => setOpen(true)}>
              Demander une rencontre
            </button>
          )}
        </>
      )}
    </section>
  );
}
