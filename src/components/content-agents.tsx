"use client";

import { Check, Copy, Play, RefreshCw, Send, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CONSENT_RULE } from "@/lib/content-machine";

/** Gestes des agents du contenu (/admin/contenu/agents/*) et des contacts du jour (/admin/relances/contacts). */

export async function post(url: string, body: object): Promise<any> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? "Erreur");
  return data;
}

export const AGENTS = "/api/admin/contenu/agents";

export function useAction(url = AGENTS) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const run = async (body: object, ok: (d: any) => string) => {
    setBusy(true);
    setMsg(null);
    try {
      const d = await post(url, body);
      setMsg({ tone: "good", text: ok(d) });
      router.refresh();
      return d;
    } catch (e) {
      setMsg({ tone: "bad", text: e instanceof Error ? e.message : "Erreur" });
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, msg, run, setMsg };
}

export const Msg = ({ msg }: { msg: { tone: "good" | "bad"; text: string } | null }) =>
  msg ? (
    <p className="sb-msg" data-tone={msg.tone} role="status">
      {msg.text}
    </p>
  ) : null;

/* ── Réglages ─────────────────────────────────────────────────────────── */

export function MachineSwitch({ kind, on, label, help }: { kind: "publish" | "community"; on: boolean; label: string; help: string }) {
  const { busy, msg, run } = useAction();
  return (
    <div className="ca-switch">
      <div>
        <p className="ca-switch-label">{label}</p>
        <p className="sb-muted">{help}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className={on ? "sb-btn sb-btn-primary" : "sb-btn"}
        disabled={busy}
        onClick={() => run({ action: "settings", [kind]: !on }, (d) => ((kind === "publish" ? d.settings.publish : d.settings.community) ? "Activé. Rebranche Instagram pour accorder la nouvelle permission." : "Désactivé."))}
      >
        {on ? "Activé" : "Désactivé"}
      </button>
      <Msg msg={msg} />
    </div>
  );
}

export function PauseButton({ agent, paused }: { agent: string; paused: boolean }) {
  const { busy, msg, run } = useAction();
  return (
    <div>
      <button type="button" className="sb-btn" disabled={busy} onClick={() => run({ action: "pause", agent, paused: !paused }, () => (paused ? "Agent remis en marche." : "Agent arrêté."))}>
        {paused ? "Remettre en marche" : "Arrêter"}
      </button>
      <Msg msg={msg} />
    </div>
  );
}

export function RunButton({ action, label }: { action: "scenariste" | "apprentissage" | "inbox"; label: string }) {
  const { busy, msg, run } = useAction();
  return (
    <div>
      <button
        type="button"
        className="sb-btn"
        disabled={busy}
        onClick={() =>
          run({ action }, (d) =>
            action === "scenariste"
              ? d.skipped
                ? "Les scripts du jour sont déjà commencés : rien de remplacé."
                : `${d.created} scripts écrits.`
              : action === "apprentissage"
                ? d.learnings?.sample
                  ? `${d.learnings.sample} reels lus, ${d.learnings.rules.length} leçon(s).`
                  : "Pas encore de reel publié avec des vues."
                : `${d.added} nouveau(x) commentaire(s) ou message(s).${d.warnings?.length ? ` À voir : ${d.warnings.join(" · ")}` : ""}`
          )
        }
      >
        <Play size={15} strokeWidth={1.75} aria-hidden />
        {busy ? "En cours…" : label}
      </button>
      <Msg msg={msg} />
    </div>
  );
}

export function CopyButton({ text, label = "Copier" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="sb-btn"
      onClick={async () => {
        await navigator.clipboard.writeText(text).catch(() => undefined);
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      {done ? <Check size={15} strokeWidth={1.75} aria-hidden /> : <Copy size={15} strokeWidth={1.75} aria-hidden />}
      {done ? "Copié" : label}
    </button>
  );
}

/* ── Un script : statut de tournage, suppression ─────────────────────── */

export function ScriptStatus({ id, status }: { id: string; status: string }) {
  const { busy, msg, run } = useAction();
  return (
    <div className="sb-row">
      <select
        className="sb-input"
        aria-label="Où en est ce script"
        value={status}
        disabled={busy}
        onChange={(e) => run({ action: "script", id, status: e.target.value }, () => "Enregistré.")}
      >
        <option value="idee">Idée</option>
        <option value="planifie">À filmer</option>
        <option value="tourne">Filmé</option>
        <option value="monte">Monté</option>
        <option value="publie">Publié</option>
      </select>
      <button type="button" className="sb-btn" disabled={busy} onClick={() => confirm("Retirer ce script ?") && run({ action: "delete", id }, () => "Retiré.")}>
        Retirer
      </button>
      <Msg msg={msg} />
    </div>
  );
}

/* ── Le publicateur : vidéo, légende, heure, approbation ─────────────── */

export function putFile(url: string, file: File, onProgress: (p: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", file.type || "video/mp4");
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.status === 413 ? "Vidéo trop lourde : exporte-la en 1080p, 60 secondes au plus." : "L'envoi n'a pas fonctionné.")));
    xhr.onerror = () => reject(new Error("La connexion a coupé pendant l'envoi."));
    xhr.send(file);
  });
}

/** Valeur d'un champ datetime-local à l'heure de Montréal. */
const localInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
  const g = (k: string) => p.find((x) => x.type === k)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour") === "24" ? "00" : g("hour")}:${g("minute")}`;
};

export function ReelPrep(props: {
  id: string;
  caption: string;
  publishAt: string | null;
  suggestedAt: string;
  hasVideo: boolean;
  trialReel: boolean;
  trialStrategy: "MANUAL" | "SS_PERFORMANCE";
  state: string | null;
  approved: boolean;
  isAdmin: boolean;
  blockers: string[];
}) {
  const { busy, msg, run, setMsg } = useAction();
  const [caption, setCaption] = useState(props.caption);
  const [at, setAt] = useState(localInput(props.publishAt ?? props.suggestedAt));
  const [trial, setTrial] = useState(props.trialReel);
  const [strategy, setStrategy] = useState(props.trialStrategy);
  const [progress, setProgress] = useState<number | null>(null);
  const [consent, setConsent] = useState(false);
  const locked = props.state === "publie" || props.state === "en_traitement";

  const save = () => {
    // Le champ est à l'heure de Montréal : on laisse le navigateur (réglé sur l'heure du Québec) faire la conversion.
    const iso = at ? new Date(at).toISOString() : null;
    return run({ action: "prepare", id: props.id, caption, publishAt: iso, trialReel: trial, trialStrategy: strategy }, () => "Enregistré. Il reste à l'approuver.");
  };

  const upload = async (file: File) => {
    setMsg(null);
    try {
      setProgress(0);
      const start = await post(AGENTS, { action: "upload", id: props.id, fileName: file.name });
      await putFile(start.signedUrl, file, setProgress);
      await run({ action: "prepare", id: props.id, videoPath: start.path }, () => "Vidéo déposée.");
    } catch (e) {
      setMsg({ tone: "bad", text: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setProgress(null);
    }
  };

  if (locked) return null;
  return (
    <div className="ca-prep">
      <label className="ca-field">
        <span>Vidéo montée (verticale, 60 s au plus)</span>
        <span className="sb-row">
          <label className="sb-btn">
            <Upload size={15} strokeWidth={1.75} aria-hidden />
            {props.hasVideo ? "Remplacer la vidéo" : "Déposer la vidéo"}
            <input type="file" accept="video/mp4,video/quicktime" hidden disabled={busy || progress !== null} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
          {progress !== null ? <span className="sb-muted">Envoi : {Math.round(progress * 100)} %</span> : props.hasVideo ? <span className="sb-status" data-tone="good">Vidéo déposée</span> : null}
        </span>
      </label>
      <label className="ca-field">
        <span>Légende ({caption.length} / 2 200)</span>
        <textarea className="sb-input ca-textarea" rows={5} maxLength={2200} value={caption} onChange={(e) => setCaption(e.target.value)} />
      </label>
      <div className="ca-grid2">
        <label className="ca-field">
          <span>Heure de publication (Montréal)</span>
          <input className="sb-input" type="datetime-local" min="2026-12-14T00:00" value={at} onChange={(e) => setAt(e.target.value)} />
        </label>
        <label className="ca-field">
          <span>Montré à qui</span>
          <select
            className="sb-input"
            value={trial ? strategy : "FEED"}
            onChange={(e) => {
              if (e.target.value === "FEED") setTrial(false);
              else {
                setTrial(true);
                setStrategy(e.target.value as "MANUAL" | "SS_PERFORMANCE");
              }
            }}
          >
            <option value="SS_PERFORMANCE">Reel d&apos;essai : non-abonnés, partagé aux abonnés s&apos;il marche</option>
            <option value="MANUAL">Reel d&apos;essai : non-abonnés seulement (je décide après)</option>
            <option value="FEED">Reel normal (tous)</option>
          </select>
        </label>
      </div>
      {props.isAdmin && !props.approved ? (
        <label className="ca-consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{CONSENT_RULE}</span>
        </label>
      ) : null}
      <div className="sb-row">
        <button type="button" className="sb-btn" disabled={busy} onClick={save}>
          Enregistrer
        </button>
        {props.isAdmin ? (
          props.approved ? (
            <>
              <button type="button" className="sb-btn" disabled={busy} onClick={() => run({ action: "unapprove", id: props.id }, () => "Approbation retirée.")}>
                Retirer l&apos;approbation
              </button>
              <button
                type="button"
                className="sb-btn sb-btn-primary"
                disabled={busy}
                onClick={() =>
                  confirm("Publier ce reel sur Instagram maintenant ?") &&
                  run({ action: "publish-now", id: props.id }, (d) => (d.published ? "Publié sur Instagram." : d.errors?.length ? d.errors.join(" · ") : "Instagram traite la vidéo : elle part dans l'heure."))
                }
              >
                <Send size={15} strokeWidth={1.75} aria-hidden />
                Publier maintenant
              </button>
            </>
          ) : (
            <button
              type="button"
              className="sb-btn sb-btn-primary"
              disabled={busy || !props.hasVideo || !consent}
              onClick={async () => {
                await save();
                await run({ action: "approve", id: props.id, consent }, (d) => (d.blockers?.length ? `Approuvé. Il partira quand : ${d.blockers.join(" ")}` : "Approuvé : il partira à l'heure choisie."));
              }}
            >
              <Check size={15} strokeWidth={1.75} aria-hidden />
              Approuver la publication
            </button>
          )
        ) : (
          <span className="sb-muted">JP approuve la publication.</span>
        )}
      </div>
      {props.approved && props.blockers.length ? <p className="sb-muted">En attente : {props.blockers.join(" ")}</p> : null}
      <Msg msg={msg} />
    </div>
  );
}

/* ── La communauté ───────────────────────────────────────────────────── */

export function InboxReply({ id, suggested, disabled }: { id: string; suggested: string | null; disabled: boolean }) {
  const { busy, msg, run } = useAction();
  const [text, setText] = useState(suggested ?? "");
  return (
    <div className="ca-reply">
      <textarea className="sb-input ca-textarea" rows={3} maxLength={1000} value={text} placeholder={suggested ? undefined : "Commentaire délicat : JP répond lui-même."} onChange={(e) => setText(e.target.value)} />
      <div className="sb-row">
        <button type="button" className="sb-btn sb-btn-primary" disabled={busy || disabled || !text.trim()} onClick={() => run({ action: "reply", id, text }, () => "Réponse envoyée.")}>
          <Send size={15} strokeWidth={1.75} aria-hidden />
          Valider et envoyer
        </button>
        <button type="button" className="sb-btn" disabled={busy} onClick={() => run({ action: "ignore", id }, () => "Mis de côté.")}>
          Ne pas répondre
        </button>
      </div>
      <Msg msg={msg} />
    </div>
  );
}

/* ── Les contacts du jour ────────────────────────────────────────────── */

const CONTACTS = "/api/admin/relances/contacts";

export function HundredCounter({ kinds }: { kinds: { id: "message" | "commentaire" | "reponse"; label: string; count: number }[] }) {
  const { busy, msg, run } = useAction(CONTACTS);
  return (
    <div className="ca-hundred">
      {kinds.map((k) => (
        <div key={k.id} className="ca-hundred-kind">
          <span>
            {k.label} <strong>{k.count}</strong>
          </span>
          <div className="sb-row">
            <button type="button" className="sb-btn" disabled={busy || k.count <= 0} aria-label={`Retirer un ${k.label.toLowerCase()}`} onClick={() => run({ action: "count", kind: k.id, delta: -1 }, () => "Corrigé.")}>
              −1
            </button>
            <button type="button" className="sb-btn sb-btn-primary" disabled={busy} aria-label={`Ajouter un ${k.label.toLowerCase()}`} onClick={() => run({ action: "count", kind: k.id, delta: 1 }, () => "+1")}>
              +1
            </button>
          </div>
        </div>
      ))}
      <Msg msg={msg} />
    </div>
  );
}

export function RefreshContacts() {
  const { busy, msg, run } = useAction(CONTACTS);
  return (
    <div>
      <button type="button" className="sb-btn" disabled={busy} onClick={() => run({ action: "refresh" }, (d) => `${d.items} familles dans la liste.`)}>
        <RefreshCw size={15} strokeWidth={1.75} aria-hidden />
        {busy ? "Je cherche…" : "Refaire la liste"}
      </button>
      <Msg msg={msg} />
    </div>
  );
}

export function ContactActions({ contactKey, message, phone, email, done }: { contactKey: string; message: string; phone: string | null; email: string | null; done: boolean }) {
  const { busy, msg, run } = useAction(CONTACTS);
  const sms = phone ? `sms:${phone.replace(/[^\d+]/g, "")}${/iPhone|iPad/.test(typeof navigator !== "undefined" ? navigator.userAgent : "") ? "&" : "?"}body=${encodeURIComponent(message)}` : null;
  const mail = email ? `mailto:${email}?cc=${encodeURIComponent("Christinedurand.2@hotmail.com")}&subject=${encodeURIComponent("New Valkyria")}&body=${encodeURIComponent(message)}` : null;
  return (
    <div className="sb-row">
      <CopyButton text={message} label="Copier le message" />
      {sms ? (
        <a className="sb-btn" href={sms}>
          Texto
        </a>
      ) : null}
      {mail ? (
        <a className="sb-btn" href={mail}>
          Courriel
        </a>
      ) : null}
      {done ? (
        <span className="sb-status" data-tone="good">
          Envoyé
        </span>
      ) : (
        <button type="button" className="sb-btn sb-btn-primary" disabled={busy} onClick={() => run({ action: "done", key: contactKey }, () => "Noté dans le journal des relances.")}>
          <Check size={15} strokeWidth={1.75} aria-hidden />
          C&apos;est envoyé
        </button>
      )}
      <Msg msg={msg} />
    </div>
  );
}
