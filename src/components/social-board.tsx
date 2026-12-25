"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import type { SocialScope } from "@/lib/social-scope";

/** Gestes du tableau de bord du contenu (/admin/contenu/tableau) : tous passent par /api/admin/reseaux/tableau. */

/** À quel compte s'appliquent les boutons : l'académie par défaut, « perso » dans Ma marque. */
const Scope = createContext<SocialScope>("academie");
export function ScopeProvider({ scope, children }: { scope: SocialScope; children: React.ReactNode }) {
  return <Scope.Provider value={scope}>{children}</Scope.Provider>;
}

async function post(body: object, scope: SocialScope): Promise<any> {
  // La lecture de tous les réseaux peut durer : jusqu'à 5 minutes, comme la route.
  const res = await safeFetch("/api/admin/reseaux/tableau", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, scope }) }, { timeoutMs: "action" in body && body.action === "refresh" ? 290_000 : 30_000 });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? "Erreur");
  return data;
}

export function useBoardAction() {
  const router = useRouter();
  const scope = useContext(Scope);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const run = async (body: object, ok: (d: any) => string): Promise<boolean> => {
    setBusy(true);
    setMsg(null);
    try {
      const d = await post(body, scope);
      setMsg({ tone: "good", text: ok(d) });
      router.refresh();
      return true;
    } catch (e) {
      setMsg({ tone: "bad", text: e instanceof Error ? e.message : "Erreur" });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, msg, run };
}

export const Msg = ({ msg }: { msg: { tone: "good" | "bad"; text: string } | null }) =>
  msg ? (
    <p className="sb-msg" data-tone={msg.tone} role="status">
      {msg.text}
    </p>
  ) : null;

export function RefreshButton() {
  const { busy, msg, run } = useBoardAction();
  return (
    <div>
      <button
        type="button"
        className="sb-btn"
        disabled={busy}
        onClick={() =>
          run({ action: "refresh" }, (d) => {
            const r = d.report;
            if (!r?.read?.length) return "Aucun réseau branché pour l'instant.";
            return `Lu : ${r.read.length} branchement${r.read.length > 1 ? "s" : ""}, ${r.added} nouvelle${r.added > 1 ? "s" : ""} publication${r.added > 1 ? "s" : ""}, ${r.updated} mise${r.updated > 1 ? "s" : ""} à jour${r.errors?.length ? `. À voir : ${r.errors.join(" · ")}` : "."}`;
          })
        }
      >
        <RefreshCw size={15} strokeWidth={1.75} aria-hidden />
        {busy ? "Lecture en cours…" : "Actualiser maintenant"}
      </button>
      <Msg msg={msg} />
    </div>
  );
}

export function LinkSelect({ postId, options, current }: { postId: number; options: { id: string; label: string }[]; current: string | null }) {
  const { busy, msg, run } = useBoardAction();
  return (
    <div>
      <select
        className="sb-input sb-select"
        disabled={busy}
        defaultValue={current ?? ""}
        aria-label="Publication du calendrier"
        onChange={(e) => run({ action: "link", postId, planRowId: e.target.value || null }, () => (e.target.value ? "Reliée au calendrier." : "Détachée."))}
      >
        <option value="">Choisir la publication du calendrier…</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
      <Msg msg={msg} />
    </div>
  );
}

export function WinnerButton({ planRowId, monday, count }: { planRowId: string; monday: string; count: number }) {
  const { busy, msg, run } = useBoardAction();
  return (
    <div>
      <button type="button" className="sb-btn sb-btn-primary" disabled={busy} onClick={() => run({ action: "winner", planRowId, monday }, (d) => `Crochet inscrit dans ${d.filled} reprise${d.filled > 1 ? "s" : ""} de la semaine.`)}>
        Mettre ce crochet dans les {count} reprises de la semaine
      </button>
      <Msg msg={msg} />
    </div>
  );
}

export function ReferencesForm({ usernames }: { usernames: string[] }) {
  const { busy, msg, run } = useBoardAction();
  const [value, setValue] = useState(usernames.map((u) => `@${u}`).join(", "));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run({ action: "references", usernames: value }, (d) => `${d.usernames.length} compte${d.usernames.length > 1 ? "s" : ""} suivi${d.usernames.length > 1 ? "s" : ""} : relus demain matin (ou « Actualiser maintenant »).`);
      }}
    >
      <div className="sb-row">
        <input className="sb-input" style={{ flex: "1 1 240px" }} value={value} onChange={(e) => setValue(e.target.value)} aria-label="Comptes Instagram de référence" placeholder="@footie.elite, @un_autre_compte" />
        <button type="submit" className="sb-btn" disabled={busy}>
          Enregistrer
        </button>
      </div>
      <Msg msg={msg} />
    </form>
  );
}

export function KeysForm({ id, labels, hasKeys }: { id: string; labels: [string, string]; hasKeys: boolean }) {
  const { busy, msg, run } = useBoardAction();
  const [appId, setAppId] = useState("");
  const [appSecret, setAppSecret] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run({ action: "keys", id, appId, appSecret }, () => {
          setAppId("");
          setAppSecret("");
          return "Clés gardées (chiffrées). Clique maintenant sur « Brancher ».";
        });
      }}
    >
      <div className="sb-form">
        <label>
          {labels[0]}
          <input className="sb-input" value={appId} onChange={(e) => setAppId(e.target.value)} autoComplete="off" spellCheck={false} required minLength={4} />
        </label>
        <label>
          {labels[1]}
          <input className="sb-input" type="password" value={appSecret} onChange={(e) => setAppSecret(e.target.value)} autoComplete="new-password" spellCheck={false} required minLength={8} />
        </label>
        <button type="submit" className="sb-btn" disabled={busy}>
          {hasKeys ? "Remplacer les clés" : "Garder les clés"}
        </button>
      </div>
      <Msg msg={msg} />
    </form>
  );
}

export function DisconnectButton({ id }: { id: string }) {
  const { busy, msg, run } = useBoardAction();
  return (
    <div>
      <button
        type="button"
        className="sb-btn"
        disabled={busy}
        onClick={() => {
          if (window.confirm("Débrancher ce réseau ? Les chiffres déjà lus restent ; la lecture du matin s'arrête.")) run({ action: "disconnect", id, forgetKeys: false }, () => "Débranché.");
        }}
      >
        Débrancher
      </button>
      <Msg msg={msg} />
    </div>
  );
}
