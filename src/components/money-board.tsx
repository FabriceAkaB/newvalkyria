"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { FREQUENCIES, KINDS, SIDES, monthlyOf, summarizeSide, type MoneyItem, type MoneyKind, type MoneySide, type SideSummary } from "@/lib/debts-charges";

const money = (c: number | null | undefined) => (c === null || c === undefined ? "—" : `${Math.round(c / 100).toLocaleString("fr-CA")} $`);
const toCents = (v: string) => (v.trim() === "" ? null : Math.round(Number(v.replace(/\s/g, "").replace(",", ".")) * 100));
const toDollars = (c: number | null) => (c === null ? "" : String(c / 100));

interface Draft {
  id: string;
  kind: MoneyKind;
  label: string;
  who: string;
  balance: string;
  amount: string;
  frequency: MoneyItem["frequency"];
  rate: string;
  dueDay: string;
  endDate: string;
  note: string;
}

const blank = (): Draft => ({ id: "", kind: "dette", label: "", who: "", balance: "", amount: "", frequency: "mensuel", rate: "", dueDay: "", endDate: "", note: "" });
const toDraft = (i: MoneyItem): Draft => ({
  id: i.id,
  kind: i.kind,
  label: i.label,
  who: i.who,
  balance: toDollars(i.balanceCents),
  amount: toDollars(i.amountCents),
  frequency: i.frequency,
  rate: i.ratePct === null ? "" : String(i.ratePct),
  dueDay: i.dueDay === null ? "" : String(i.dueDay),
  endDate: i.endDate ?? "",
  note: i.note
});

export interface BusinessFacts {
  cashCents: number | null;
  billsSoonCents: number | null;
  recurringPerMonthCents: number;
}

/** Une colonne de la vue d'ensemble : un seul côté, jamais mélangé avec l'autre. */
function SideColumn({ s, title, business, href, current }: { s: SideSummary; title: string; business?: BusinessFacts; href: string; current: boolean }) {
  const rows: [string, string, string?][] = [
    ["Dettes (solde)", money(s.debtCents)],
    ["Sorties par mois", money(s.outPerMonthCents), business?.recurringPerMonthCents ? `dont ${money(business.recurringPerMonthCents)} de charges récurrentes déjà dans les dépenses` : undefined],
    ["Revenus réguliers par mois", money(s.inPerMonthCents)],
    ["Reste par mois", money(s.leftPerMonthCents), s.leftPerMonthCents === null ? "il manque les revenus ou les sorties" : undefined]
  ];
  return (
    <section className="mda-card" style={{ display: "grid", gap: 10, alignContent: "start", outline: current ? "2px solid var(--adm-accent)" : undefined }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
        <strong style={{ color: "var(--adm-text)" }}>{title}</strong>
        {current ? (
          <span className="mda-pill">Ici</span>
        ) : (
          <Link href={href} className="mda-muted" style={{ fontSize: "0.8125rem" }}>
            Ouvrir →
          </Link>
        )}
      </div>
      <dl style={{ margin: 0, display: "grid", gap: 6 }}>
        {rows.map(([k, v, hint]) => (
          <div key={k}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: "0.875rem" }}>
              <dt style={{ color: "var(--adm-text-2)" }}>{k}</dt>
              <dd style={{ margin: 0, fontVariantNumeric: "tabular-nums", fontWeight: 600, color: k === "Reste par mois" && s.leftPerMonthCents !== null ? (s.leftPerMonthCents >= 0 ? "var(--adm-good)" : "var(--adm-bad)") : "var(--adm-text)" }}>{v}</dd>
            </div>
            {hint ? <p className="mda-muted" style={{ margin: 0, fontSize: "0.75rem" }}>{hint}</p> : null}
          </div>
        ))}
        {business ? (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: "0.875rem" }}>
              <dt style={{ color: "var(--adm-text-2)" }}>Encaisse (Finances)</dt>
              <dd style={{ margin: 0, fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{money(business.cashCents)}</dd>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: "0.875rem" }}>
              <dt style={{ color: "var(--adm-text-2)" }}>Factures à payer d&apos;ici 60 jours</dt>
              <dd style={{ margin: 0, fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{money(business.billsSoonCents)}</dd>
            </div>
          </>
        ) : null}
      </dl>
      <p className="mda-muted" style={{ margin: 0, fontSize: "0.75rem" }}>
        {s.lines ? `${s.lines} ligne${s.lines > 1 ? "s" : ""}` : "Rien de noté pour l'instant"}
        {s.missing ? ` · ${s.missing} montant${s.missing > 1 ? "s" : ""} manquant${s.missing > 1 ? "s" : ""}` : ""}
        {s.costliest ? ` · dette la plus chère : ${s.costliest.label} (${s.costliest.ratePct.toLocaleString("fr-CA")} %)` : ""}
      </p>
    </section>
  );
}

/** Vue d'ensemble perso | entreprise côte à côte, puis la liste du côté de cette page (modifiable). */
export function MoneyBoard({ initial, side, business }: { initial: MoneyItem[]; side: MoneySide; business: BusinessFacts }) {
  const [items, setItems] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(blank());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const perso = useMemo(() => summarizeSide(items, "perso"), [items]);
  const entreprise = useMemo(() => summarizeSide(items, "entreprise", business.recurringPerMonthCents), [items, business.recurringPerMonthCents]);
  const mine = items.filter((i) => i.side === side);
  const sideInfo = SIDES.find((s) => s.key === side)!;

  const post = async (body: object) => {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/admin/dettes-charges", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (!res?.ok) return setMsg({ ok: false, text: json?.error ?? "Pas enregistré. Réessaie." });
    setItems(json.items);
    setEditing(null);
    setMsg({ ok: true, text: "Enregistré." });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.label.trim()) return setMsg({ ok: false, text: "Donne au moins un nom (ex. « Marge de crédit BMO »)." });
    const bad = [draft.balance, draft.amount, draft.rate, draft.dueDay].some((v) => v.trim() !== "" && !Number.isFinite(Number(v.replace(/\s/g, "").replace(",", "."))));
    if (bad) return setMsg({ ok: false, text: "Un montant n'est pas un nombre." });
    void post({
      action: "save",
      item: {
        id: draft.id || undefined,
        side,
        kind: draft.kind,
        label: draft.label,
        who: draft.who,
        balanceCents: toCents(draft.balance),
        amountCents: toCents(draft.amount),
        frequency: draft.frequency,
        ratePct: draft.rate.trim() === "" ? null : Number(draft.rate.replace(",", ".")),
        dueDay: draft.dueDay.trim() === "" ? null : Number(draft.dueDay),
        endDate: draft.endDate || null,
        note: draft.note
      }
    });
  };

  const field = (label: string, el: React.ReactNode, hint?: string) => (
    <label style={{ display: "grid", gap: 4, fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>
      {label}
      {el}
      {hint ? <span className="mda-muted" style={{ fontSize: "0.75rem" }}>{hint}</span> : null}
    </label>
  );

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="mda-cols-2">
        <SideColumn s={perso} title="Perso (JP)" href="/admin/moi/finances" current={side === "perso"} />
        <SideColumn s={entreprise} title="Entreprise (New Valkyria)" business={business} href="/admin/revenus/dettes" current={side === "entreprise"} />
      </div>

      <section className="mda-card-flush">
        <div className="mda-card-head">
          <div>
            <strong>{sideInfo.label} : dettes, charges et revenus</strong>
            <p className="mda-muted" style={{ margin: "2px 0 0", fontSize: "0.8125rem" }}>
              {sideInfo.hint} Un montant pas encore connu reste vide (« — »).
            </p>
          </div>
          <button
            type="button"
            className="admin-btn-primary"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}
            disabled={busy}
            onClick={() => {
              setDraft(blank());
              setEditing("new");
              setMsg(null);
            }}
          >
            <Plus size={16} aria-hidden /> Ajouter
          </button>
        </div>

        {editing ? (
          <form onSubmit={submit} style={{ display: "grid", gap: 12, padding: "12px 20px 16px", borderBottom: "1px solid var(--adm-border)" }}>
            <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
              {field(
                "Type",
                <select className="admin-input" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as MoneyKind })}>
                  {KINDS.map((k) => (
                    <option key={k.key} value={k.key}>
                      {k.label}
                    </option>
                  ))}
                </select>,
                KINDS.find((k) => k.key === draft.kind)?.hint
              )}
              {field("Nom", <input className="admin-input" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} placeholder="Marge de crédit, prêt auto, loyer…" />)}
              {field("À qui / de qui", <input className="admin-input" value={draft.who} onChange={(e) => setDraft({ ...draft, who: e.target.value })} placeholder="BMO, Desjardins, propriétaire…" />)}
              {draft.kind === "dette" ? field("Solde restant ($)", <input className="admin-input" inputMode="decimal" value={draft.balance} onChange={(e) => setDraft({ ...draft, balance: e.target.value })} placeholder="—" />) : null}
              {field(draft.kind === "revenu" ? "Montant reçu ($)" : "Paiement ($)", <input className="admin-input" inputMode="decimal" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} placeholder="—" />)}
              {field(
                "Fréquence",
                <select className="admin-input" value={draft.frequency} onChange={(e) => setDraft({ ...draft, frequency: e.target.value as Draft["frequency"] })}>
                  {FREQUENCIES.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </select>
              )}
              {draft.kind === "dette" ? field("Taux d'intérêt (%)", <input className="admin-input" inputMode="decimal" value={draft.rate} onChange={(e) => setDraft({ ...draft, rate: e.target.value })} placeholder="—" />) : null}
              {draft.kind !== "revenu" ? field("Jour du prélèvement", <input className="admin-input" inputMode="numeric" value={draft.dueDay} onChange={(e) => setDraft({ ...draft, dueDay: e.target.value })} placeholder="1 à 31" />) : null}
              {field("Fin ou renouvellement", <input className="admin-input" type="date" value={draft.endDate} onChange={(e) => setDraft({ ...draft, endDate: e.target.value })} />)}
            </div>
            {field("Note", <input className="admin-input" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="Ex. garantie personnelle, renégocier en mars" />)}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="submit" className="admin-btn-primary" disabled={busy}>
                Enregistrer
              </button>
              <button type="button" className="admin-btn-ghost" disabled={busy} onClick={() => setEditing(null)}>
                Annuler
              </button>
            </div>
          </form>
        ) : null}
        {msg ? (
          <p role="status" style={{ margin: 0, padding: "8px 20px", fontSize: "0.8125rem", color: msg.ok ? "var(--adm-good)" : "var(--adm-bad)" }}>
            {msg.text}
          </p>
        ) : null}

        {mine.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Nom</th>
                  <th style={{ textAlign: "right" }}>Solde</th>
                  <th style={{ textAlign: "right" }}>Paiement</th>
                  <th style={{ textAlign: "right" }}>Par mois</th>
                  <th style={{ textAlign: "right" }}>Taux</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...mine]
                  .sort((a, b) => KINDS.findIndex((k) => k.key === a.kind) - KINDS.findIndex((k) => k.key === b.kind) || a.label.localeCompare(b.label, "fr"))
                  .map((i) => (
                    <tr key={i.id}>
                      <td style={{ whiteSpace: "nowrap", color: "var(--adm-text-3)" }}>{KINDS.find((k) => k.key === i.kind)?.label}</td>
                      <td>
                        <span style={{ color: "var(--adm-text)" }}>{i.label}</span>
                        {i.who || i.note ? (
                          <span className="mda-muted" style={{ display: "block", fontSize: "0.75rem" }}>
                            {[i.who, i.dueDay ? `le ${i.dueDay} du mois` : "", i.endDate ? `jusqu'au ${i.endDate}` : "", i.note].filter(Boolean).join(" · ")}
                          </span>
                        ) : null}
                      </td>
                      <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{i.kind === "dette" ? money(i.balanceCents) : ""}</td>
                      <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                        {money(i.amountCents)}
                        {i.amountCents !== null ? <span className="mda-muted" style={{ fontSize: "0.75rem" }}> {FREQUENCIES.find((f) => f.key === i.frequency)?.label}</span> : null}
                      </td>
                      <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{money(monthlyOf(i))}</td>
                      <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{i.kind === "dette" ? (i.ratePct === null ? "—" : `${i.ratePct.toLocaleString("fr-CA")} %`) : ""}</td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          className="admin-btn-ghost"
                          aria-label={`Modifier ${i.label}`}
                          disabled={busy}
                          onClick={() => {
                            setDraft(toDraft(i));
                            setEditing(i.id);
                            setMsg(null);
                          }}
                        >
                          <Pencil size={14} aria-hidden />
                        </button>
                        <button
                          type="button"
                          className="admin-btn-ghost"
                          aria-label={`Retirer ${i.label}`}
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm(`Retirer « ${i.label} » de la liste ?`)) void post({ action: "delete", id: i.id });
                          }}
                        >
                          <Trash2 size={14} aria-hidden />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mda-muted" style={{ padding: "16px 20px", margin: 0 }}>
            Rien de noté de ce côté. Envoie ta liste à Claude Code (dictée) ou ajoute chaque ligne ici : les totaux se calculent seuls.
          </p>
        )}
      </section>
    </div>
  );
}
