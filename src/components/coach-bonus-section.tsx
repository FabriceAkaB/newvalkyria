import { Gift, Trophy } from "lucide-react";

import { BONUS_RULES, type BonusTier, type CoachBonus } from "@/lib/coach-bonus";

/** « Mon bonus de saison » (JP, 20 déc. 2026), juste sous Ma paie : combien de fois les filles m'ont nommé, le palier
 *  atteint, ce qu'il reste jusqu'au prochain, combien ça donne en argent, et qui j'ai aidé. Le coach ne voit que le sien. */

const money = (c: number) => `${(c / 100).toLocaleString("fr-CA", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} $`;
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const month = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-CA", { month: "long", timeZone: "UTC" });
export const tierMoney = (t: BonusTier | null) => (t === null ? "0 $" : t.cents === null ? "montant à venir" : money(t.cents));

export function BonusBar({ count, tiers }: { count: number; tiers: BonusTier[] }) {
  const top = tiers[tiers.length - 1].helps;
  // Chaque palier occupe la même largeur : 100, 300 et 1000 restent lisibles sur un téléphone.
  const step = 100 / tiers.length;
  let pos = 0;
  tiers.forEach((t, i) => {
    const low = i ? tiers[i - 1].helps : 0;
    if (count >= t.helps) pos = step * (i + 1);
    else if (count > low) pos = step * i + (step * (count - low)) / (t.helps - low);
  });
  return (
    <div>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={top} aria-valuenow={Math.min(count, top)} aria-label={`${count} fois sur ${top}`} style={{ position: "relative", height: 10, borderRadius: 999, background: "var(--adm-surface-3)", overflow: "hidden" }}>
        <div style={{ width: `${Math.max(count ? 2 : 0, pos)}%`, height: "100%", background: "var(--adm-good)" }} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${tiers.length}, 1fr)`, marginTop: 6 }}>
        {tiers.map((t) => (
          <div key={t.helps} style={{ textAlign: "right", fontSize: "0.78rem", fontVariantNumeric: "tabular-nums", color: count >= t.helps ? "var(--adm-good)" : "var(--adm-text-2)" }}>
            <strong>{t.helps.toLocaleString("fr-CA")} fois</strong>
            <br />
            {tierMoney(t)}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CoachBonusSection({ me, tiers, from, endsOn, payDate, seasonLabel }: { me: CoachBonus; tiers: BonusTier[]; from: string; endsOn: string; payDate: string; seasonLabel: string }) {
  const p = me.progress;
  return (
    <section id="bonus" aria-labelledby="bonus-titre" style={{ marginTop: 32, scrollMarginTop: 80 }}>
      <p className="coach-eyebrow">Mon bonus · {seasonLabel}</p>
      <h2 className="coach-title" id="bonus-titre">
        Tu as aidé {me.count.toLocaleString("fr-CA")} fois une fille
      </h2>
      <p className="coach-sub">
        {me.paid
          ? `Ton bonus de ${money(me.paid.cents)} a été versé le ${day(me.paid.at)}.`
          : p.next
            ? `${p.reached ? `Palier de ${p.reached.helps} fois atteint (${tierMoney(p.reached)}). ` : ""}Encore ${p.toNext.toLocaleString("fr-CA")} fois pour le palier de ${p.next.helps} (${tierMoney(p.next)}).`
            : `Plus haut palier atteint : ${tierMoney(p.reached)}.`}
        {!me.paid && me.projected !== null && me.projected > me.count ? ` À ton rythme, environ ${me.projected.toLocaleString("fr-CA")} fois à la fin de la saison.` : ""}
      </p>

      <div className="coach-card" style={{ marginTop: 12 }}>
        <BonusBar count={me.count} tiers={tiers} />
      </div>

      <div className="coach-aside-layout coach-aside-layout--static" style={{ marginTop: 12 }}>
        <div className="coach-aside-layout__main">
          <div className="coach-card">
            <p className="coach-card__label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Trophy size={15} aria-hidden /> Les filles que tu as aidées ({me.girls.length})
            </p>
            {me.girls.length ? (
              <ul style={{ listStyle: "none", margin: 0, padding: 0, columnWidth: 180, columnGap: 24 }}>
                {me.girls.map((g) => (
                  <li key={g.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "5px 0", borderBottom: "1px solid var(--adm-line)", breakInside: "avoid" }}>
                    <span>{g.name}</span>
                    <strong style={{ fontVariantNumeric: "tabular-nums" }}>{g.count} fois</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="coach-muted" style={{ margin: 0 }}>Aucune fille ne t&apos;a encore nommé sur la borne depuis le {day(from)}.</p>
            )}
          </div>
        </div>
        <div className="coach-aside-layout__side">
          <div className="coach-card" style={{ display: "grid", gap: 10 }}>
            <p className="coach-card__label" style={{ margin: 0, display: "flex", alignItems: "center", gap: 6 }}>
              <Gift size={15} aria-hidden /> Comment c&apos;est calculé
            </p>
            <ul className="coach-sub" style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
              {BONUS_RULES.map((r) => (
                <li key={r}>{r}</li>
              ))}
              <li>
                Compté du {day(from)} au {day(endsOn)}, versé avec la paie du {day(payDate)}.
              </li>
            </ul>
            {me.months.length ? (
              <p className="coach-sub" style={{ margin: 0 }}>
                Mois par mois : {me.months.map((m) => `${month(m.month)} ${m.count}`).join(" · ")}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
