import type { Metadata } from "next";

import { TrialConfirmButton } from "@/components/trial-confirm-button";
import { deFr, groupLabel, whatToBring, whenFr } from "@/lib/trial-schedule";
import { getTrialByToken } from "@/lib/trial-schedule-repo";

export const metadata: Metadata = { title: "Essai gratuit | New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Lien personnel du courriel d'essai : la famille voit la date, le lieu, quoi apporter, et confirme la présence. */
export default async function TrialConfirmPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const trial = await getTrialByToken(token);
  if (!trial) {
    return (
      <section style={{ background: "#fff", borderRadius: 14, padding: "24px 22px" }}>
        <h1 style={{ fontSize: "1.4rem", margin: "0 0 8px" }}>Lien expiré</h1>
        <p style={{ margin: 0 }}>Ce lien d&apos;essai n&apos;est plus valide. Écrivez-nous à info@newvalkyria.com et nous vous donnerons une nouvelle date.</p>
      </section>
    );
  }
  const name = trial.playerFirstName.trim() || "votre fille";
  const a = trial.activity;
  return (
    <section style={{ background: "#fff", borderRadius: 14, padding: "24px 22px", display: "grid", gap: 16 }}>
      <div>
        <p style={{ margin: 0, color: "#6b6478", fontSize: "0.9rem" }}>Essai gratuit</p>
        <h1 style={{ fontSize: "1.5rem", margin: "4px 0 0" }}>{a ? `${name} : ${whenFr(a)}` : `L'essai ${deFr(name)}`}</h1>
      </div>
      {a ? (
        <div style={{ display: "grid", gap: 6, lineHeight: 1.55 }}>
          <p style={{ margin: 0 }}><b>Avec :</b> notre {groupLabel(a)}</p>
          {a.location ? <p style={{ margin: 0 }}><b>Lieu :</b> {a.location}</p> : null}
          <p style={{ margin: 0 }}>Arrivez une dizaine de minutes avant le début. {whatToBring(name, a.location)}</p>
        </div>
      ) : (
        <p style={{ margin: 0 }}>Nous vous écrirons sous peu avec la date de son essai.</p>
      )}
      {a ? <TrialConfirmButton token={token} firstName={name} confirmed={Boolean(trial.confirmedAt)} /> : null}
      <p style={{ margin: 0, color: "#6b6478", fontSize: "0.9rem" }}>Un empêchement ? Répondez au courriel reçu ou écrivez à info@newvalkyria.com : nous trouverons une autre date.</p>
    </section>
  );
}
