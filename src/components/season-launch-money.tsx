import Link from "next/link";

import { dollars } from "@/lib/launch-calculator";
import type { LaunchView } from "@/lib/season-launch-repo";

/** Le résultat du lancement de la saison, le même chiffre partout : Plans de saison et Responsable financier. */
export function SeasonLaunchMoneyCard({ launch, season }: { launch: Pick<LaunchView, "season" | "money" | "byFill" | "fill" | "gates"> | null; season: string }) {
  const m = launch?.money;
  const top = m ? [...m.posts].filter((p) => p.cents > 0).sort((a, b) => b.cents - a.cents).slice(0, 4) : [];
  return (
    <section className="mda-card-flush" id="lancement">
      <div className="mda-card-head">
        <strong>Lancement {season}</strong>
        <Link href={`/admin/lancement/saison?saison=${encodeURIComponent(season)}`} className="mda-muted" style={{ fontSize: "0.8125rem" }}>
          Construire la saison →
        </Link>
      </div>
      <div style={{ padding: "0 20px 16px", display: "grid", gap: 8 }}>
        {m ? (
          <>
            <p style={{ margin: 0 }}>
              Reste dans la compagnie{m.missing.length ? " (provisoire)" : ""} : <strong style={{ color: m.leftCents >= 0 ? "var(--adm-good)" : "var(--adm-bad)" }}>{dollars(m.leftCents)}</strong>, trousses, charges, pub et ton salaire compris.
            </p>
            {m.catchUp.totalCents ? (
              <p style={{ margin: 0 }}>
                Dont <strong style={{ color: "var(--adm-bad)" }}>−{dollars(m.catchUp.totalCents)}</strong> pour rattraper la dernière saison (sans ça : {dollars(m.seasonLeftCents)}).{" "}
                <Link href={`/admin/lancement/saison?saison=${encodeURIComponent(season)}#rattrapage`}>Voir le détail</Link>
              </p>
            ) : null}
            <p className="mda-muted" style={{ margin: 0, fontSize: "0.8125rem" }}>
              {top.map((p) => `${p.label} ${dollars(p.cents)}`).join(" · ")}
              {m.missing.length ? `. ${m.missing.length} montants à trouver.` : "."}
            </p>
          </>
        ) : (
          <p className="mda-muted" style={{ margin: 0 }}>Pas encore commencé : ajoute la trousse, les charges et la pub pour voir le vrai résultat de la saison.</p>
        )}
      </div>
    </section>
  );
}
