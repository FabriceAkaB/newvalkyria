import type { Metadata } from "next";

import { TalentForm } from "@/components/talent-form";
import { findForm, OPEN_FORM } from "@/lib/talents-repo";

export const metadata: Metadata = { title: "Ta fiche | New Valkyria", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** Le formulaire des talents : un lien personnel, ou /talent/nouveau pour quelqu'un qu'on ne connaît pas encore. */
export default async function TalentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const who = token === OPEN_FORM ? null : await findForm(token);
  if (!who && token !== OPEN_FORM)
    return (
      <section style={{ background: "#fff", borderRadius: 14, padding: "24px 20px", border: "1px solid #e6e0ee" }}>
        <h1 style={{ margin: 0, fontSize: "1.35rem" }}>Ce lien n&apos;est plus bon</h1>
        <p style={{ margin: "12px 0 0", lineHeight: 1.55 }}>Demande un nouveau lien à JP, ou écris-nous à info@newvalkyria.com.</p>
      </section>
    );
  return (
    <>
      {who?.filled ? <p style={{ margin: "0 0 12px", color: "#4a4359" }}>Tu as déjà rempli ta fiche. Tu peux la compléter : une réponse laissée vide garde l&apos;ancienne.</p> : null}
      <TalentForm token={token} name={who?.name ?? ""} member={who?.kind === "membre"} />
    </>
  );
}
