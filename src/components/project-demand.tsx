import type { DemandBucket, ProjectDemand, ReferralFamily } from "@/lib/return-intents";

/** Les filles déjà rangées pour un projet (JP, 16 déc. 2026) : sûres, probables, sans réponse, chaque fille dans la plage
 *  qu'elle a choisie, et le revenu déjà promis. Prénom + initiale seulement. Sans état : utilisable dans la page Intérêt
 *  des familles (serveur) et dans la fiche du projet (client). Les montants ne s'affichent que si `money` est vrai. */

const dollars = (c: number) => `${Math.round(c / 100).toLocaleString("fr-CA")} $`;
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? "s" : ""}`;
const TONE: Record<DemandBucket, string | undefined> = { sure: "good", probable: "warn", non: "bad", "sans-reponse": undefined };
const WORD: Record<DemandBucket, [string, string]> = {
  sure: ["sûre", "sûres"],
  probable: ["probable", "probables"],
  non: ["ne viendra pas", "ne viendront pas"],
  "sans-reponse": ["sans réponse", "sans réponse"]
};
const count = (n: number, b: DemandBucket) => `${n} ${WORD[b][n > 1 ? 1 : 0]}`;

export function DemandPills({ d }: { d: ProjectDemand }) {
  return (
    <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 6 }}>
      {(["sure", "probable", "sans-reponse", "non"] as DemandBucket[]).map((b) =>
        d.girls[b] ? (
          <span key={b} className="mda-pill" data-tone={TONE[b]}>
            {count(d.girls[b], b)}
          </span>
        ) : null
      )}
    </span>
  );
}

export function ProjectDemandCard({ d, money = true, heading = true }: { d: ProjectDemand; money?: boolean; heading?: boolean }) {
  const families = (b: DemandBucket) => d.families.filter((f) => f.bucket === b);
  const famLine = (b: DemandBucket) =>
    families(b).map((f) => (
      <li key={f.familyKey}>
        <strong style={{ color: "var(--adm-text)", fontWeight: 600 }}>{f.girls.filter((g) => g.bucket === b).map((g) => g.label).join(" et ") || f.girls.map((g) => g.label).join(" et ")}</strong>
        {f.slots.length && b !== "sans-reponse" ? <span> · {f.slots.join(" ou ")}</span> : null}
        {f.source && b !== "sans-reponse" ? <span style={{ color: "var(--adm-text-3)" }}> ({f.source})</span> : null}
      </li>
    ));
  const unknownPrice = d.priceCents === null && d.promisedCents + d.probableCents === 0;

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {heading ? (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
          <div>
            <h3 className="mda-h2" style={{ margin: 0, fontSize: "1rem" }}>{d.label}</h3>
            <p className="mda-muted" style={{ margin: "2px 0 0", fontSize: "0.8125rem" }}>{d.when}</p>
          </div>
          <DemandPills d={d} />
        </div>
      ) : money ? (
        <DemandPills d={d} />
      ) : null}

      <div className="mda-cols-4">
        <div>
          <p className="mda-num">{d.girls.sure}</p>
          <p className="mda-label">Place{d.girls.sure > 1 ? "s" : ""} déjà promise{d.girls.sure > 1 ? "s" : ""} (sûres)</p>
        </div>
        <div>
          <p className="mda-num">{d.expected}</p>
          <p className="mda-label">À compter : les sûres + la moitié des {d.girls.probable} probables</p>
        </div>
        {money ? (
          <>
            <div>
              <p className="mda-num">{unknownPrice ? "—" : dollars(d.promisedCents)}</p>
              <p className="mda-label">Revenu déjà promis</p>
            </div>
            <div>
              <p className="mda-num">{unknownPrice ? "—" : `+ ${dollars(d.probableCents)}`}</p>
              <p className="mda-label">Si les probables viennent</p>
            </div>
          </>
        ) : null}
      </div>
      {money ? <p className="mda-muted" style={{ margin: 0, fontSize: "0.8125rem" }}>Prix : {d.priceNote}.{unknownPrice ? " Le revenu promis s'affichera avec le prix." : ""}</p> : null}

      {d.slots.length ? (
        <div style={{ display: "grid", gap: 0, borderTop: "1px solid var(--adm-line)" }}>
          {d.slots.map((s) => (
            <div key={s.label} style={{ padding: "10px 0", borderBottom: "1px solid var(--adm-line)" }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "4px 12px", alignItems: "baseline" }}>
                <span style={{ fontWeight: 600, color: "var(--adm-text)", fontSize: "0.875rem" }}>
                  <span style={{ color: "var(--adm-text-3)", fontWeight: 500 }}>{d.slotWord} · </span>
                  {s.label}
                </span>
                <span className="mda-tnum" style={{ fontSize: "0.875rem", color: "var(--adm-text)" }}>
                  <strong>{s.sure.length}</strong> sûre{s.sure.length > 1 ? "s" : ""} · {s.probable.length} probable{s.probable.length > 1 ? "s" : ""}
                </span>
              </div>
              <p style={{ margin: "4px 0 0", fontSize: "0.8125rem", color: "var(--adm-text-2)", lineHeight: 1.5 }}>
                {s.sure.join(", ")}
                {s.probable.length ? <span style={{ color: "var(--adm-text-3)" }}>{s.sure.length ? " · " : ""}probables : {s.probable.join(", ")}</span> : null}
              </p>
            </div>
          ))}
        </div>
      ) : null}
      {d.multiSlot ? (
        <p className="mda-muted" style={{ margin: 0, fontSize: "0.8125rem" }}>
          {plural(d.multiSlot, "fille")} {d.multiSlot > 1 ? "ont" : "a"} choisi plus d&apos;une {d.slotWord.toLowerCase()} : comptée{d.multiSlot > 1 ? "s" : ""} dans chacune, une seule fois au total. À placer là où il reste de la place.
        </p>
      ) : null}

      <details style={{ fontSize: "0.8125rem", color: "var(--adm-text-2)" }}>
        <summary style={{ cursor: "pointer" }}>Les familles, sœurs ensemble ({d.families.length})</summary>
        {(["sure", "probable", "non", "sans-reponse"] as DemandBucket[]).map((b) =>
          families(b).length ? (
            <div key={b} style={{ marginTop: 10 }}>
              <p className="mda-label" style={{ margin: "0 0 4px" }}>
                {WORD[b][1].charAt(0).toUpperCase() + WORD[b][1].slice(1)} : {plural(families(b).length, "famille")}
              </p>
              <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 3 }}>{famLine(b)}</ul>
            </div>
          ) : null
        )}
        <p style={{ margin: "10px 0 0", color: "var(--adm-text-3)" }}>Sources : {d.sources.join(", ")}. La réponse la plus récente de chaque fille compte, même si l&apos;autre parent a répondu.</p>
      </details>
    </div>
  );
}

export function ReferralCard({ list }: { list: ReferralFamily[] }) {
  return (
    <section className="mda-card" id="parrainage">
      <h2 className="mda-h2" style={{ marginTop: 0 }}>Parrainage d&apos;été : {plural(list.length, "famille")} {list.length > 1 ? "ont" : "a"} dit oui</h2>
      <p className="mda-sub">
        « Invitez une amie cet été » (25 % pour l&apos;amie, 25 % pour vous), dans le sondage qui ouvre le bulletin. Une famille sûre qui parraine, c&apos;est deux places : à appeler en premier quand la vente de l&apos;été ouvre.
      </p>
      {list.length ? (
        <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4, fontSize: "0.875rem", color: "var(--adm-text-2)" }}>
          {list.map((f) => (
            <li key={f.familyKey}>
              <strong style={{ color: "var(--adm-text)", fontWeight: 600 }}>{f.girls.join(" et ")}</strong> · été : {f.summer === "sure" ? "sûre" : f.summer === "probable" ? "probable" : f.summer === "non" ? "ne viendra pas" : "pas encore répondu"}
              {f.slots.length ? ` (${f.slots.join(" ou ")})` : ""}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mda-muted" style={{ margin: 0 }}>Aucune famille pour l&apos;instant.</p>
      )}
    </section>
  );
}
