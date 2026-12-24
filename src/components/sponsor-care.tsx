"use client";

import { Check, Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { careProgress, TOUCH_KIND, touchesOf, touchText, type Touch, type TouchKind } from "@/lib/sponsor-care";
import type { SponsorCareView } from "@/lib/sponsor-care-repo";

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Chaque commanditaire, ce qu'on a fait pour lui et ce qui vient : posts, mercis, invitations, chiffres. */
export function SponsorCare({ view }: { view: SponsorCareView }) {
  const router = useRouter();
  const [who, setWho] = useState<string>("");
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const touches = useMemo(() => touchesOf(view.sponsors, view.care, view.today), [view]);
  const total = careProgress(touches);
  const mine = touches.filter((t) => !who || t.sponsorId === who);
  const todo = mine.filter((t) => !t.done);
  const shown = all ? mine : todo.slice(0, 6);

  const call = async (url: string, body: unknown, done: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Pas enregistré : réessaie dans un moment.");
      setMsg({ ok: true, text: done });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
    } finally {
      setBusy(false);
    }
  };
  const set = (t: Touch, p: object, done: string) => call("/api/admin/commandites/attentions", { action: "set", key: t.key, ...p }, done);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMsg({ ok: true, text: "Texte copié. Relis-le avant de l'envoyer." });
    } catch {
      setMsg({ ok: false, text: "La copie ne marche pas dans ce navigateur." });
    }
  };

  if (!view.sponsors.length) return <p className="mda-muted">Aucun commanditaire confirmé pour l&apos;instant.</p>;
  return (
    <div className="sc">
      <style>{CSS}</style>
      <p style={{ margin: 0 }}>
        <strong>{total.done}</strong> attention{total.done > 1 ? "s" : ""} sur {total.total} cette année.{" "}
        {total.late ? <strong style={{ color: "var(--adm-bad)" }}>{total.late} en retard.</strong> : total.next ? `Prochaine : ${total.next.sponsor}, le ${day(total.next.due)}.` : "Tout est fait."}
      </p>
      <div className="sc-who" role="group" aria-label="Commanditaire">
        {view.sponsors.map((s) => {
          const p = careProgress(touches.filter((t) => t.sponsorId === s.id));
          return (
            <button key={s.id} type="button" aria-pressed={who === s.id} onClick={() => setWho(who === s.id ? "" : s.id)}>
              <strong>{s.name}</strong>
              <span>
                <i style={{ width: `${(p.done / Math.max(1, p.total)) * 100}%` }} />
              </span>
              <small>
                {p.done} sur {p.total}
                {p.late ? `, ${p.late} en retard` : ""}
              </small>
            </button>
          );
        })}
      </div>
      {msg ? (
        <p role="status" style={{ margin: 0, color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>
          {msg.text}
        </p>
      ) : null}
      <ul className="sc-list">
        {shown.map((t) => {
          const contact = view.sponsors.find((s) => s.id === t.sponsorId)?.contact ?? null;
          const text = touchText(t, contact);
          return (
            <li key={t.key} data-state={t.state}>
              <button type="button" className="sc-dot" aria-label={t.done ? `Pas fait : ${t.title}` : `Fait : ${t.title}`} aria-pressed={Boolean(t.done)} disabled={busy} onClick={() => set(t, { done: t.done ? null : view.today }, t.done ? "Remis à faire." : "Fait. Bravo.")}>
                {t.done ? <Check size={14} aria-hidden /> : null}
              </button>
              <div>
                <strong>{t.title}</strong>
                <small>
                  {t.sponsor} · {TOUCH_KIND[t.kind]} · {t.done ? `fait le ${day(t.done)}` : t.state === "retard" ? <b>en retard, prévu le {day(t.due)}</b> : `le ${day(t.due)}`}
                </small>
                <details>
                  <summary>Préparer</summary>
                  <div className="sc-more">
                    {text ? (
                      <>
                        <p>{text}</p>
                        <button type="button" className="admin-btn-ghost" onClick={() => copy(text)}>
                          <Copy size={14} aria-hidden /> Copier le texte
                        </button>
                      </>
                    ) : null}
                    {t.kind === "post" ? (
                      <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => call("/api/admin/contenu", { action: "shoot-save", title: `${t.sponsor} : ${t.title.toLowerCase()}`, series: "reseaux", message: text ?? t.title, publishOn: t.due, note: "Post pour un commanditaire. Aucune fille reconnaissable sans autorisation photo." }, "Ajouté au calendrier de contenu.")}>
                        Mettre au calendrier de contenu
                      </button>
                    ) : null}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        void set(t, { due: String(f.get("due")) || null, note: String(f.get("note") ?? "") }, "Enregistré.");
                      }}
                    >
                      <label>
                        Date
                        <input className="admin-input" type="date" name="due" defaultValue={t.due} />
                      </label>
                      <label>
                        Lien du post ou note
                        <input className="admin-input" name="note" maxLength={500} defaultValue={t.note} />
                      </label>
                      <button type="submit" className="admin-btn-ghost" disabled={busy}>
                        Enregistrer
                      </button>
                      {t.custom ? (
                        <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => call("/api/admin/commandites/attentions", { action: "remove", key: t.key }, "Retiré.")}>
                          Retirer
                        </button>
                      ) : null}
                    </form>
                  </div>
                </details>
              </div>
            </li>
          );
        })}
      </ul>
      {mine.length > shown.length || all ? (
        <button type="button" className="admin-btn-ghost" style={{ minHeight: 44, justifySelf: "start" }} onClick={() => setAll(!all)}>
          {all ? "Montrer seulement les prochaines" : `Voir toute l'année (${mine.length})`}
        </button>
      ) : null}
      <form
        className="sc-add"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          void call("/api/admin/commandites/attentions", { action: "add", sponsorId: f.get("sponsor"), kind: f.get("kind"), title: f.get("title"), due: f.get("due") }, "Ajouté.").then(() => form.reset());
        }}
      >
        <select className="admin-input" name="sponsor" aria-label="Pour qui" defaultValue={view.sponsors[0].id}>
          {view.sponsors.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select className="admin-input" name="kind" aria-label="Quoi" defaultValue="message">
          {(Object.keys(TOUCH_KIND) as TouchKind[]).map((k) => (
            <option key={k} value={k}>
              {TOUCH_KIND[k]}
            </option>
          ))}
        </select>
        <input className="admin-input" name="title" required minLength={3} maxLength={200} aria-label="Ton idée" placeholder="Une autre attention" />
        <input className="admin-input" type="date" name="due" required aria-label="Date" defaultValue={view.today} />
        <button type="submit" className="admin-btn-ghost" disabled={busy}>
          Ajouter
        </button>
      </form>
      <small>Rien ne part tout seul : tu copies, tu relis, tu envoies, tu coches.</small>
    </div>
  );
}

const CSS = `
.admin-shell .sc { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .sc small { color: var(--adm-text-3); font-size: 0.8rem; }
.admin-shell .sc-who { display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); }
.admin-shell .sc-who button { display: grid; gap: 6px; padding: 12px; text-align: left; border: 1px solid var(--adm-line); border-radius: 10px; background: var(--adm-surface); color: var(--adm-text); font: inherit; font-size: 0.9rem; cursor: pointer; }
.admin-shell .sc-who button[aria-pressed="true"] { border-color: var(--adm-accent); box-shadow: 0 0 0 1px var(--adm-accent); }
.admin-shell .sc-who span { height: 6px; border-radius: 999px; background: var(--adm-surface-3); overflow: hidden; }
.admin-shell .sc-who i { display: block; height: 100%; background: var(--adm-good); }
.admin-shell .sc-list { list-style: none; margin: 0; padding: 0; }
.admin-shell .sc-list > li { display: grid; grid-template-columns: 44px minmax(0, 1fr); padding: 8px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .sc-list > li > div { display: grid; gap: 2px; padding-top: 8px; }
.admin-shell .sc-list small b { color: var(--adm-bad); }
.admin-shell .sc-list li[data-state="fait"] strong { color: var(--adm-text-3); font-weight: 500; }
.admin-shell .sc-dot { width: 44px; height: 44px; margin-left: -10px; display: grid; place-items: center; border: 0; background: none; cursor: pointer; position: relative; color: var(--adm-surface); }
.admin-shell .sc-dot::before { content: ""; position: absolute; width: 22px; height: 22px; border-radius: 999px; border: 1px solid var(--adm-text-3); }
.admin-shell .sc-dot[aria-pressed="true"]::before { background: var(--adm-good); border-color: transparent; }
.admin-shell .sc-dot svg { position: relative; }
.admin-shell .sc-list summary { min-height: 36px; display: inline-flex; align-items: center; font-size: 0.85rem; color: var(--adm-accent); cursor: pointer; }
.admin-shell .sc-more { display: grid; gap: 10px; justify-items: start; padding: 4px 0 8px; }
.admin-shell .sc-more p { margin: 0; padding: 12px; border-radius: 8px; background: var(--adm-surface-2); white-space: pre-line; font-size: 0.9rem; line-height: 1.5; }
.admin-shell .sc-more button, .admin-shell .sc-add button { min-height: 44px; display: inline-flex; gap: 6px; align-items: center; }
.admin-shell .sc-more form, .admin-shell .sc-add { display: flex; gap: 8px; flex-wrap: wrap; align-items: end; width: 100%; }
.admin-shell .sc-more label { display: grid; gap: 4px; font-size: 0.8rem; color: var(--adm-text-2); }
.admin-shell .sc-more label:nth-child(2) { flex: 1 1 200px; }
.admin-shell .sc .admin-input { min-height: 44px; font-size: 1rem; width: auto; }
.admin-shell .sc-more label .admin-input { width: 100%; }
.admin-shell .sc-add input[name="title"] { flex: 1 1 200px; min-width: 0; }
@media (max-width: 640px) { .admin-shell .sc-add > * { flex: 1 1 140px; min-width: 0; } .admin-shell .sc-who { grid-template-columns: 1fr 1fr; } }
`;
