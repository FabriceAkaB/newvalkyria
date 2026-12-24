"use client";

import "./venue-launch.css";

import { useId, useRef, useState, type ReactNode } from "react";

import { postJson } from "@/lib/admin-post";
import type { Learned } from "@/lib/venue-launch";

/** Pièces communes des livres de lancement et de la méthode. */

export const API = "/api/admin/methode-lieux";
export const longDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(/^1 /, "1er ");
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("fr-CA")} ${n > 1 ? many : one}`;
export const newId = () => crypto.randomUUID();

/** Un envoi à la fois, dans l'ordre : le résultat du serveur est toujours le plus récent. */
export function useSaver<T>(first: T, pick: (json: any) => T) {
  const [value, setValue] = useState(first);
  const [status, setStatus] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(0);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const clear = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const save = (body: Record<string, unknown>, ok = "Enregistré"): Promise<boolean> => {
    setBusy((n) => n + 1);
    const run = line.current.then(async () => {
      try {
        setValue(pick(await postJson(API, body)));
        setStatus({ text: ok, bad: false });
        clearTimeout(clear.current);
        clear.current = setTimeout(() => setStatus((s) => (s?.bad ? s : null)), 2500);
        return true;
      } catch (e) {
        clearTimeout(clear.current);
        setStatus({ text: e instanceof Error ? e.message : "Pas enregistré. Réessaie.", bad: true });
        return false;
      } finally {
        setBusy((n) => n - 1);
      }
    });
    line.current = run;
    return run;
  };
  return { value, save, busy: busy > 0, status: <p className="vl-status" role="status" data-bad={status?.bad ?? false}>{status?.text ?? ""}</p> };
}

type Kind = "text" | "date" | "count" | "money" | "long";
const show = (v: string | number | null, kind: Kind) => (v === null ? "" : kind === "money" ? String(Number(v) / 100).replace(".", ",") : String(v));
/** undefined = pas un nombre : rien n'est envoyé. */
const read = (t: string, kind: Kind): string | number | null | undefined => {
  if (kind === "text" || kind === "long") return t.trim();
  if (!t.trim()) return null;
  if (kind === "date") return t;
  const n = Number(t.replace(/[\s\u00a0\u202f$]/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? Math.round(kind === "money" ? n * 100 : n) : undefined;
};

/** Champ qui s'enregistre quand on en sort. */
export function Field({ label, value, kind = "text", onSave, placeholder, hint, max = 200 }: { label: string; value: string | number | null; kind?: Kind; onSave: (v: string | number | null) => void; placeholder?: string; hint?: string; max?: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const id = useId();
  const props = {
    id,
    className: "admin-input",
    placeholder,
    value: draft ?? show(value, kind),
    "aria-invalid": bad || undefined,
    onChange: (e: { target: { value: string } }) => (setDraft(e.target.value), setBad(false)),
    onBlur: () => {
      if (draft === null) return;
      const v = read(draft, kind);
      if (v === undefined) return setBad(true);
      setDraft(null);
      if (v !== (value ?? (kind === "text" || kind === "long" ? "" : null))) onSave(v);
    }
  };
  return (
    <div className="vl-f">
      <label htmlFor={id}>{label}</label>
      {kind === "long" ? <textarea {...props} maxLength={max} /> : <input {...props} type={kind === "date" ? "date" : "text"} inputMode={kind === "count" ? "numeric" : kind === "money" ? "decimal" : undefined} maxLength={kind === "text" ? max : undefined} />}
      {bad ? <small style={{ color: "var(--adm-bad)" }}>Écris un nombre.</small> : hint ? <small>{hint}</small> : null}
    </div>
  );
}

export function Choice<T extends string | boolean>({ label, value, options, onPick }: { label: string; value: T | null; options: { key: T; label: string }[]; onPick: (v: T) => void }) {
  return (
    <div className="vl-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.key)} type="button" aria-pressed={value === o.key} onClick={() => value !== o.key && onPick(o.key)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Section({ id, title, right, open, children }: { id: string; title: string; right?: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <details id={id} className="mda-card vl-sec" open={open}>
      <summary>
        <strong>{title}</strong>
        {right ? <span>{right}</span> : null}
      </summary>
      <div className="vl-body">{children}</div>
    </details>
  );
}

export const LearnedLine = ({ l }: { l: Learned }) => (
  <p className="vl-learned" data-kind={l.kind}>
    <strong>{l.kind === "garder" ? "À refaire" : "À éviter"}</strong> : {l.text} <small>({l.book})</small>
  </p>
);

export function Bar({ value, goal, label }: { value: number; goal: number; label: string }) {
  return (
    <div className="mda-bar" role="img" aria-label={label}>
      <span className="mda-fill" style={{ width: `${Math.min(100, Math.round((value / goal) * 100))}%`, background: value >= goal ? "var(--adm-good)" : undefined, minWidth: value ? undefined : 0 }} />
    </div>
  );
}
