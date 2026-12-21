import Link from "next/link";

import { promisedTotals, type PromisedRow, type TournamentMoney } from "@/lib/finance-officer";

const money = (c: number | null | undefined) => (c === null || c === undefined ? "—" : `${Math.round(c / 100).toLocaleString("fr-CA")} $`);
const num: React.CSSProperties = { textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
const day = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "sans date");

/** Revenu promis par les sondages des parents, projet par projet puis plage par plage (JP, 16 déc. 2026). Toujours
 *  marqué « Prévision » : ce n'est pas de l'argent encaissé. Utilisé par le responsable financier et les Plans de saison. */
export function PromisedRevenueCard({ rows, id = "promis" }: { rows: PromisedRow[] | null; id?: string }) {
  if (rows === null) {
    return (
      <section className="mda-card" id={id}>
        <strong>Revenu promis par les sondages</strong>
        <p className="mda-muted" style={{ margin: "6px 0 0" }}>
          Lecture des sondages impossible pour l&apos;instant : rien n&apos;est affiché plutôt qu&apos;un faux chiffre.
        </p>
      </section>
    );
  }
  const t = promisedTotals(rows);
  const shown = rows.filter((r) => r.sure + r.probable > 0);
  return (
    <section className="mda-card-flush" id={id}>
      <div className="mda-card-head">
        <div>
          <p className="mda-eyebrow" style={{ margin: 0 }}>
            Prévision · pas encore encaissé
          </p>
          <strong>Revenu promis par les sondages : {money(t.promisedCents)}</strong>
          <p className="mda-muted" style={{ margin: "2px 0 0", fontSize: "0.8125rem" }}>
            Chaque fille « sûre » × le prix du projet, d&apos;après les réponses des parents (bulletin, « Nos projets 2027 », tournois, voyage) : {t.sure} réponse{t.sure > 1 ? "s sûres" : " sûre"}, une fille pouvant compter dans plusieurs projets. En plus, {t.probable} probable{t.probable > 1 ? "s" : ""} pour {money(t.probableCents)} si elles
            s&apos;inscrivent toutes.
            {t.unpriced ? ` ${t.unpriced} projet${t.unpriced > 1 ? "s" : ""} sans prix : « — ».` : ""} Détail fille par fille :{" "}
            <Link href="/admin/lancement/interet#demande">Clientes déjà là</Link>.
          </p>
        </div>
      </div>
      {shown.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Projet et plage</th>
                <th style={num}>Sûres</th>
                <th style={num}>Promis</th>
                <th style={num}>Probables</th>
                <th style={num}>Si elles viennent</th>
              </tr>
            </thead>
            <tbody>
              {shown.flatMap((r) => [
                <tr key={r.key}>
                  <td>
                    <strong style={{ color: "var(--adm-text)" }}>{r.label}</strong>
                    <span className="mda-muted" style={{ display: "block", fontSize: "0.75rem" }}>
                      {r.when} · {r.priceNote}
                      {r.unpricedSure && r.promisedCents !== null ? ` · ${r.unpricedSure} sûre${r.unpricedSure > 1 ? "s" : ""} sans prix` : ""}
                    </span>
                  </td>
                  <td style={num}>{r.sure}</td>
                  <td style={{ ...num, fontWeight: 600 }}>{money(r.promisedCents)}</td>
                  <td style={num}>{r.probable}</td>
                  <td style={{ ...num, color: "var(--adm-text-3)" }}>{money(r.probableCents)}</td>
                </tr>,
                ...r.slots.map((s) => (
                  <tr key={`${r.key}:${s.label}`}>
                    <td style={{ paddingLeft: 28, fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>
                      {r.slotWord} : {s.label}
                    </td>
                    <td style={{ ...num, fontSize: "0.8125rem" }}>{s.sure}</td>
                    <td style={{ ...num, fontSize: "0.8125rem" }}>{money(s.promisedCents)}</td>
                    <td style={{ ...num, fontSize: "0.8125rem" }}>{s.probable}</td>
                    <td style={{ ...num, fontSize: "0.8125rem", color: "var(--adm-text-3)" }}>{money(s.probableCents)}</td>
                  </tr>
                ))
              ])}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mda-muted" style={{ padding: "0 20px 16px", margin: 0 }}>
          Aucune réponse « sûre » ou « probable » pour l&apos;instant : les familles répondent en ouvrant le bulletin.
        </p>
      )}
      <p className="mda-muted" style={{ padding: "8px 20px 14px", margin: 0, fontSize: "0.75rem" }}>
        Une fille qui a choisi plusieurs plages compte une seule fois : son prix est partagé entre ses plages.
      </p>
    </section>
  );
}

/** L'argent des tournois : ce que les familles ont payé, ce qui est attendu, et ce qui reste à payer à l'organisateur
 *  et au coach (JP, 16 déc. 2026). Frais pas encore saisis = « — ». */
export function TournamentMoneyCard({ rows, today }: { rows: TournamentMoney[] | null; today: string }) {
  return (
    <section className="mda-card-flush" id="tournois">
      <div className="mda-card-head">
        <strong>Tournois : paiements des familles et frais à payer</strong>
        <Link href="/admin/tournois" className="mda-muted" style={{ fontSize: "0.8125rem" }}>
          Tournois →
        </Link>
      </div>
      {rows === null ? (
        <p className="mda-muted" style={{ padding: "0 20px 16px", margin: 0 }}>
          Lecture des tournois impossible pour l&apos;instant.
        </p>
      ) : rows.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Tournoi</th>
                <th style={num}>Places payées</th>
                <th style={num}>Encaissé</th>
                <th style={num}>En attente</th>
                <th style={num}>Organisateur</th>
                <th style={num}>Coach</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.slug}>
                  <td>
                    <span style={{ color: "var(--adm-text)" }}>{t.name}</span>
                    <span className="mda-muted" style={{ display: "block", fontSize: "0.75rem" }}>
                      {day(t.firstDate)}
                      {t.priceCents !== null ? ` · ${money(t.priceCents)} par joueuse` : " · pas encore de go"}
                      {t.deadline && t.waiting ? ` · paiement d'ici le ${day(t.deadline)}` : ""}
                      {t.missing.length ? ` · à saisir : ${t.missing.join(" et ")}` : ""}
                    </span>
                  </td>
                  <td style={num}>
                    {t.paid} sur {t.places}
                  </td>
                  <td style={{ ...num, fontWeight: 600 }}>{money(t.collectedCents)}</td>
                  <td style={num}>{t.waiting ? `${money(t.expectedCents)} (${t.waiting})` : "—"}</td>
                  <td style={{ ...num, color: t.organizerCents !== null && !t.organizerPaid && t.firstDate && t.firstDate < today ? "var(--adm-bad)" : undefined }}>
                    {t.organizerCents === null ? "—" : t.organizerPaid ? `${money(t.organizerCents)} payé` : `${money(t.organizerCents)} à payer`}
                  </td>
                  <td style={num}>{t.coachCents === null ? "—" : `${money(t.coachCents)} (paie)`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mda-muted" style={{ padding: "0 20px 16px", margin: 0 }}>
          Aucun tournoi avec un go ou un paiement.
        </p>
      )}
      <p className="mda-muted" style={{ padding: "8px 20px 14px", margin: 0, fontSize: "0.75rem" }}>
        Encaissé = places payées par les familles (aussi dans Vue d&apos;ensemble, carte « Tournois »). L&apos;inscription de l&apos;équipe passe à « payé » quand l&apos;étape « Inscription payée à
        l&apos;organisateur » est cochée dans le suivi du tournoi ; le coach est payé par la paie des éducateurs.
      </p>
    </section>
  );
}

/** Bonus de saison des coachs (JP, 20 déc. 2026) : ce que le responsable financier doit prévoir, d'après le même compte que Ma paie. */
export function CoachBonusMoneyCard({ bonus }: { bonus: { cost: { earned: number | null; projected: number | null; max: number | null }; payDate: string; coaches: { coachId: string; name: string; count: number }[]; settings: { tiers: { cents: number | null }[] } } | null }) {
  const show = (c: number | null) => (c === null ? "—" : money(c));
  return (
    <section className="mda-card-flush" id="bonus-coachs">
      <div className="mda-card-head">
        <strong>Bonus de saison des coachs</strong>
        <Link href="/admin/entraineurs/argent#bonus" className="mda-muted" style={{ fontSize: "0.8125rem" }}>
          Argent des employés →
        </Link>
      </div>
      <div style={{ padding: "0 20px 16px", display: "grid", gap: 8 }}>
        {bonus ? (
          <>
            <p style={{ margin: 0, fontSize: "0.9rem" }}>
              Déjà gagné : <strong>{show(bonus.cost.earned)}</strong> · prévu au rythme actuel : <strong>{show(bonus.cost.projected)}</strong> · maximum : <strong>{show(bonus.cost.max)}</strong>. À payer le {day(bonus.payDate)}.
            </p>
            <p className="mda-muted" style={{ margin: 0, fontSize: "0.8125rem" }}>
              {bonus.coaches.map((c) => `${c.name} ${c.count} fois`).join(" · ")}
              {bonus.settings.tiers.some((t) => t.cents === null) ? ". Des paliers n'ont pas encore de montant : les totaux restent inconnus." : ""}
            </p>
          </>
        ) : (
          <p className="mda-muted" style={{ margin: 0 }}>Lecture du bonus impossible pour l&apos;instant.</p>
        )}
      </div>
    </section>
  );
}
