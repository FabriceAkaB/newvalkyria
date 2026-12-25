"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import type { FinanceFile } from "@/lib/finance-file-repo";
import { dollars } from "@/lib/launch-calculator";

/** Régler le dossier sans quitter la page : factures déjà payées, dépenses jamais écrites, et la trace de l'argent. */

const QUICK: [string, string, string][] = [
  ["Uniformes et chandails", "Uniformes et chandails", "Équipement"],
  ["Publicité", "Publicité", "Marketing / Pub"],
  ["Logiciels", "Abonnement logiciel", "Autre"],
  ["Essence et transport", "Essence et transport", "Autre"],
  ["Argent pris pour moi", "Retrait de JP", "Salaires / Contractants"],
  ["Autre", "", "Autre"]
];
const PAID_WITH = ["Compte bancaire", "Carte de crédit", "Comptant"];
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(/^1 /, "1er ");

export function FinanceFix({ f }: { f: FinanceFile }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean; undo?: string } | null>(null);
  const empty = { label: "", category: "Autre", amount: "", date: f.today, paidWith: PAID_WITH[0] };
  const [x, setX] = useState(empty);
  const [open, setOpen] = useState(false);
  const cents = Math.round(Number(x.amount.replace(/[\s\u00a0\u202f$]/g, "").replace(",", ".")) * 100);
  const ready = x.label.trim().length > 1 && Number.isFinite(cents) && cents > 0 && x.date !== "" && x.date <= f.today;

  const send = async (key: string, url: string, method: string, body: unknown, done: { text: string; undo?: string }): Promise<boolean> => {
    setBusy(key);
    setMsg(null);
    const res = await safeFetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setBusy(null);
    if (!res.ok) {
      setMsg({ text: (await res.json().catch(() => ({}))).error ?? "Pas enregistré : réessaie.", bad: true });
      return false;
    }
    setMsg(done);
    router.refresh();
    return true;
  };
  const bill = (id: string, status: "paid" | "due", text: string) => send(id, `/api/admin/revenue-expenses/${id}`, "PATCH", { status }, { text, ...(status === "paid" ? { undo: id } : {}) });
  const t = f.trail;

  return (
    <section className="mda-card" id="regler">
      <h2>À régler ici, tout de suite</h2>
      {msg ? (
        <p role="status" className={msg.bad ? "ff-bad" : "ff-good"}>
          {msg.text}{" "}
          {msg.undo ? (
            <button type="button" className="ff-link" onClick={() => void bill(msg.undo!, "due", "Remise dans les factures à payer.")}>
              Annuler
            </button>
          ) : null}
        </p>
      ) : null}

      {f.overdue.length ? (
        <div className="ff-fix">
          <h3>Ces factures sont-elles payées ?</h3>
          <ul className="ff-lines">
            {f.overdue.map((b) => (
              <li key={b.id}>
                <span>
                  {b.label}
                  <small>
                    {dollars(b.cents)}, due le {day(b.due)}
                  </small>
                </span>
                <button type="button" className="admin-btn-ghost" disabled={busy !== null} aria-label={`${b.label} : payée`} onClick={() => void bill(b.id, "paid", `Marquée payée : ${dollars(b.cents)}.`)}>
                  {busy === b.id ? "…" : "Oui, payée"}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="ff-fix">
        <h3>Une dépense que tu n&apos;as jamais notée ?</h3>
        <div className="ff-chips">
          {QUICK.map(([name, label, category]) => (
            <button key={name} type="button" className="admin-btn-ghost" aria-pressed={open && x.category === category && (label === "" ? !QUICK.some(([, l]) => l && x.label.startsWith(l)) : x.label.startsWith(label))} onClick={() => (setOpen(true), setX({ ...x, label, category }))}>
              {name}
            </button>
          ))}
        </div>
        {open ? (
          <form
            className="ff-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!ready || busy) return;
              const ok = await send("depense", "/api/admin/revenue-expenses", "POST", { seasonKey: "general", category: x.category, label: x.label.trim(), amountCents: cents, expenseDate: x.date, paidWith: x.paidWith }, { text: `Notée : ${x.label.trim()}, ${dollars(cents)}.` });
              if (ok) setX({ ...x, amount: "" });
            }}
          >
            <label>
              Quoi
              <input className="admin-input" maxLength={160} value={x.label} onChange={(e) => setX({ ...x, label: e.target.value })} />
            </label>
            <label>
              Montant ($)
              <input className="admin-input" inputMode="decimal" value={x.amount} onChange={(e) => setX({ ...x, amount: e.target.value })} />
            </label>
            <label>
              Date
              <input className="admin-input" type="date" max={f.today} value={x.date} onChange={(e) => setX({ ...x, date: e.target.value })} />
            </label>
            <label>
              Payée avec
              <select className="admin-input" value={x.paidWith} onChange={(e) => setX({ ...x, paidWith: e.target.value })}>
                {PAID_WITH.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <button className="admin-btn-primary" disabled={!ready || busy !== null}>
              {busy === "depense" ? "Un instant…" : "Noter"}
            </button>
          </form>
        ) : null}
        <p className="ff-note">Tu peux noter un total approximatif par sorte, par exemple « Essence, août à décembre ». Le comptable corrigera avec tes relevés.</p>
      </div>

      {t ? (
        <div className="ff-fix">
          <h3>La trace de l&apos;argent, d&apos;après Stripe</h3>
          <ul className="ff-lines">
            <li>
              <span>Payé par carte par les familles et les clubs</span>
              <b>{dollars(t.chargedCents)}</b>
            </li>
            <li>
              <span>Frais gardés par Stripe</span>
              <b>{dollars(-t.feeCents)}</b>
            </li>
            <li>
              <span>Remboursé</span>
              <b>{dollars(-t.refundedCents)}</b>
            </li>
            {t.heldCents ? (
              <li>
                <span>
                  Gardé en réserve par Stripe
                  <small>C&apos;est à toi. Demande à Stripe quand il le libère.</small>
                </span>
                <b>{dollars(-t.heldCents)}</b>
              </li>
            ) : null}
            <li data-total>
              <span>Vraiment déposé dans ta banque</span>
              <b>{dollars(t.depositedCents)}</b>
            </li>
            <li>
              <span>Sorties déjà notées dans le site</span>
              <b>{dollars(-t.notedCents)}</b>
            </li>
            <li data-total>
              <span>{f.bank ? "Sorti ou encore là, sans explication" : "À expliquer, une fois ton solde noté"}</span>
              <b className={t.unexplainedCents > 100_000 ? "ff-bad" : undefined}>{dollars(t.unexplainedCents)}</b>
            </li>
          </ul>
          <p className="ff-note">
            Lu dans Stripe le {day(t.readAt)}, puis chaque nuit. Les frais et les remboursements s&apos;ajoutent tout seuls à tes dépenses. L&apos;argent reçu autrement (comptant, virement) n&apos;est pas dans ce tableau.{" "}
            <button type="button" className="ff-link" disabled={busy !== null} onClick={() => void send("stripe", "/api/admin/dossier-financier", "POST", { action: "stripe" }, { text: "Stripe est relu." })}>
              {busy === "stripe" ? "Lecture en cours…" : "Relire maintenant"}
            </button>
          </p>
        </div>
      ) : null}
    </section>
  );
}
