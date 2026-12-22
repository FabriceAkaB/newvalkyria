"use client";

import { dollars } from "@/lib/launch-calculator";
import { installment, keptPerFriend, loyaltyCost, type LoyaltyBox } from "@/lib/loyalty-box";

/** « Rabais ou box de Noël » : ce que la famille choisit, et ce que ça nous coûte selon son choix. */

type NumField = (p: { value: number | null; onChange: (n: number | null) => void; label: string; suffix?: string; placeholder?: string }) => React.ReactNode;
type MoneyField = (p: { value: number | null; onChange: (c: number | null) => void; label: string }) => React.ReactNode;

const cash = (c: number) => (c / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD" });

export function LoyaltyBoxCard({ value: b, onChange, Num, Money, imageUrl = null }: { imageUrl?: string | null; value: LoyaltyBox; onChange: (p: Partial<LoyaltyBox>) => void; Num: NumField; Money: MoneyField }) {
  const kept = keptPerFriend(b);
  const pay = installment(b);
  const cases = [
    { share: 0, label: "Toutes prennent le rabais" },
    { share: 0.5, label: "Moitié rabais, moitié box" },
    { share: 1, label: "Toutes prennent la box" }
  ].map((c) => ({ ...c, cost: loyaltyCost(b, c.share) }));
  return (
    <>
      <h3 className="sl-h3">Rabais ou box de Noël, au choix de la famille</h3>
      <p className="mda-muted" style={{ margin: 0 }}>
        La box ne s&apos;achète pas. Elle se gagne en amenant une amie, ou en prenant l&apos;été et l&apos;hiver ensemble. Elle est remise en décembre, aux filles encore inscrites, une par fille.
      </p>
      {imageUrl ? (
        <a href={imageUrl} target="_blank" rel="noreferrer" title="Ouvrir en grand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl} alt="La box de Noël fermée, puis ouverte sur ses 12 boîtes numérotées et son mini-ballon signé" loading="lazy" style={{ display: "block", width: "100%", height: "auto", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 10, border: "1px solid var(--adm-line)" }} />
        </a>
      ) : null}
      <label className="sl-check">
        <input type="checkbox" checked={b.on} onChange={(e) => onChange({ on: e.target.checked })} /> Compter cette offre dans le résultat de la saison
      </label>
      <div className="sl-grid">
        <Num label="Familles qui amènent une amie" value={b.friends || null} placeholder="0" onChange={(n) => onChange({ friends: Math.round(n ?? 0) })} />
        <Num label="Filles inscrites été + hiver" value={b.annual || null} placeholder="0" onChange={(n) => onChange({ annual: Math.round(n ?? 0) })} />
        <Num label="Familles qui prennent la box" suffix="%" value={Math.round(b.boxShare * 100)} onChange={(n) => onChange({ boxShare: Math.min(1, (n ?? 0) / 100) })} />
        <Money label="Coût d'une box" value={b.boxCents} onChange={(boxCents) => onChange({ boxCents })} />
        <Num label="Rabais pour l'amie et la famille" suffix="%" value={Math.round(b.friendPct * 100)} onChange={(n) => onChange({ friendPct: Math.min(1, (n ?? 0) / 100) })} />
        <Money label="Rabais été + hiver" value={b.annualRebateCents} onChange={(c) => onChange({ annualRebateCents: c ?? 0 })} />
        <Money label="Prix de l'été" value={b.summerCents} onChange={(c) => onChange({ summerCents: c ?? 0 })} />
        <Money label="Prix de l'hiver" value={b.winterCents} onChange={(c) => onChange({ winterCents: c ?? 0 })} />
        <Num label="Versements été + hiver" value={b.payments} onChange={(n) => onChange({ payments: Math.min(12, Math.max(2, Math.round(n ?? 2))) })} />
      </div>
      <ul className="sl-sup" style={{ padding: 0 }}>
        {cases.map((c) => (
          <li key={c.share} data-on={b.boxShare === c.share || undefined}>
            <div>
              <strong>{c.label}</strong>
              <small>
                {c.cost.boxes ? `${c.cost.boxes} box, ${dollars(c.cost.boxesCents)}` : "Aucune box"}
                {c.cost.rebateCents ? ` et ${dollars(c.cost.rebateCents)} de rabais` : ""}
              </small>
            </div>
            <div className="sl-amt">
              <span>
                Les récompenses coûtent <b>{b.boxCents === null && c.share ? "—" : dollars(c.cost.rewardCents)}</b>
              </span>
            </div>
          </li>
        ))}
      </ul>
      <p style={{ margin: 0 }}>
        {kept === null ? "Il manque le coût d'une box. " : kept >= 0 ? `Quand une famille qui amène une amie prend la box, tu gardes ${cash(kept)} de plus. ` : `Attention : à ce prix, la box coûte ${cash(-kept)} de plus que le rabais. `}
        Été et hiver ensemble : {dollars(b.summerCents + b.winterCents)}, en {b.payments} versements d&apos;environ {cash(pay.eachCents)}.
      </p>
      <p className="sl-note">Les amies ont aussi leur rabais dans les trois cas : {dollars(loyaltyCost(b).welcomeCents)}. Frais de carte pas comptés ici.</p>
    </>
  );
}
