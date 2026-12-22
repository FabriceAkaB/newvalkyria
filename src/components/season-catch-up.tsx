"use client";

import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { RecoveryForm, ResolveRecoveryButton } from "@/components/mandalart/forms";
import { dollars } from "@/lib/launch-calculator";
import { bankIsFresh, isLate, type CatchUpChoice, type CatchUpFacts, type CatchUpMoney } from "@/lib/season-catch-up";

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Section « Rattrapage » de Prochaine saison : ce que la dernière saison laisse à payer, ligne par ligne. Les factures se
 *  règlent dans les finances (« Payée »), la liste à la main est celle du Mandalart : une seule source pour chaque chose. */
export function SeasonCatchUp({ facts, choice, money, season, onChange }: { facts: CatchUpFacts | null; choice: CatchUpChoice; money: CatchUpMoney; season: string; onChange: (c: CatchUpChoice) => void }) {
  const router = useRouter();
  const [bank, setBank] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const send = async (url: string, method: string, body: unknown): Promise<boolean> => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Pas enregistré : réessaie dans un moment.");
      router.refresh();
      return true;
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!facts) return <p className="sl-warn" style={{ margin: 0 }}>Les factures et les salaires n&apos;ont pas pu être lus. Recharge la page : rien n&apos;est compté en attendant.</p>;

  const toggle = (key: string) => onChange({ ...choice, skip: choice.skip.includes(key) ? choice.skip.filter((k) => k !== key) : [...choice.skip, key] });
  const late = facts.lines.filter((l) => isLate(l, facts.today));
  const cents = Math.round(Number(bank.replace(/[\s $]/g, "").replace(",", ".")) * 100);
  return (
    <>
      <label className="sl-check">
        <input type="checkbox" checked={choice.count} onChange={(e) => onChange({ ...choice, count: e.target.checked })} />
        <span>
          <strong>Enlever ce rattrapage du résultat de {season}</strong>
          <small>{facts.seasonLabel}{facts.endsOn ? `, jusqu'au ${day(facts.endsOn)}` : ""}. À compter dans une seule saison, sinon tu le paies deux fois.</small>
        </span>
      </label>
      {late.length ? (
        <p className="sl-banner">
          <CircleAlert size={18} aria-hidden />
          <span>
            {late.length} facture{late.length > 1 ? "s ont" : " a"} une date passée. Déjà payée ? Touche « Payée » : elle sort d&apos;ici et des finances.
          </span>
        </p>
      ) : null}
      <ul className="sl-owed">
        {facts.lines.map((l) => {
          const on = !choice.skip.includes(l.key);
          return (
            <li key={l.key} data-off={!on || undefined}>
              <label className="sl-check">
                <input type="checkbox" checked={on} onChange={() => toggle(l.key)} />
                <span>
                  {l.label}
                  <small>
                    {isLate(l, facts.today) ? <b className="sl-warn">Date passée : {day(l.due!)}. </b> : l.due ? `${l.kind === "facture" ? "À payer le" : l.kind === "bonus" ? "Versé le" : "Jusqu'au"} ${day(l.due)}. ` : ""}
                    {l.kind === "facture" ? "" : l.detail}
                    {on ? "" : " Pas comptée."}
                  </small>
                </span>
              </label>
              <span className="sl-amt">
                {l.estimate && l.cents !== null ? <em className="sl-est">estimation</em> : null}
                <b>{l.cents === null ? "—" : `${l.kind === "entree" ? "+" : "−"}${dollars(l.cents)}`}</b>
              </span>
              {l.kind === "facture" ? (
                <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => window.confirm(`Marquer « ${l.label} » comme payée dans les finances ?`) && void send(`/api/admin/revenue-expenses/${l.key.slice("facture:".length)}`, "PATCH", { status: "paid" })}>
                  Payée
                </button>
              ) : l.kind === "note" ? (
                <ResolveRecoveryButton id={l.key.slice("note:".length)} />
              ) : l.key === "bonus" && l.cents === null ? (
                <Link className="admin-btn-ghost" href="/admin/entraineurs/argent">Chiffrer</Link>
              ) : null}
            </li>
          );
        })}
        <li>
          <span className="sl-check">
            <span>
              Argent en banque
              <small>{facts.bank ? `Noté le ${day(facts.bank.on)}.${bankIsFresh(facts) ? "" : " À remettre à jour."}` : "Pas encore noté."} Le solde que le site calcule n&apos;est pas utilisé : il ne connaît pas tous les virements.</small>
            </span>
          </span>
          <span className="sl-amt">
            <b>{facts.bank ? `+${dollars(facts.bank.cents)}` : "—"}</b>
          </span>
          <form
            className="sl-bank"
            onSubmit={async (e) => {
              e.preventDefault();
              if (bank.trim() && Number.isFinite(cents) && (await send("/api/admin/mandalart", "POST", { action: "kpi", kpiId: "solde_bancaire", value: cents / 100, note: "Noté dans Prochaine saison" }))) setBank("");
            }}
          >
            <input className="admin-input" inputMode="decimal" aria-label="Solde en banque aujourd'hui" placeholder="Solde ($)" value={bank} onChange={(e) => setBank(e.target.value)} />
            <button className="admin-btn-ghost" disabled={busy || !bank.trim() || !Number.isFinite(cents)}>Noter</button>
          </form>
        </li>
        <li>
          <strong style={{ flex: 1 }}>{money.surplusCents ? "La dernière saison finit en avance" : "À rattraper"}</strong>
          <span className="sl-amt">
            <strong>{choice.count ? (money.surplusCents ? `+${dollars(money.surplusCents)}` : `−${dollars(money.totalCents)}`) : "pas compté"}</strong>
          </span>
        </li>
      </ul>
      {money.surplusCents ? <p className="mda-muted" style={{ margin: 0 }}>Cette avance n&apos;est pas ajoutée au résultat de {season}.</p> : null}
      {err ? <p className="sl-warn" role="alert" style={{ margin: 0 }}>{err}</p> : null}
      <h3 className="sl-h3">Autre argent à rattraper</h3>
      <RecoveryForm />
      <Link href="/admin/revenus/responsable">Voir tout l&apos;argent dans le responsable financier</Link>
    </>
  );
}
