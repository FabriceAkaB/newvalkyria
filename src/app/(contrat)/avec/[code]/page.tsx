import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PartnerRemember } from "@/components/partner-remember";
import { getPartnerByCode } from "@/lib/club-partners-repo";

export const metadata: Metadata = { title: "Un groupe 100 % filles | New Valkyria", description: "Essai gratuit de soccer dans un groupe 100 % filles.", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** La page que voient les familles d'une académie partenaire (JP, 18 déc. 2026). Lien inconnu ou entente fermée :
 *  l'essai gratuit ordinaire, jamais une page d'erreur. */
export default async function PartnerFamilyPage({ params }: { params: Promise<{ code: string }> }) {
  const p = await getPartnerByCode((await params).code);
  if (!p) redirect("/inscription/essai");
  const points = ["Des filles de son âge, en petits groupes.", "Beaucoup de ballon : elle touche, elle essaie, elle recommence.", `Elle reste une joueuse de ${p.name}.`];
  return (
    <section style={{ background: "#fff", borderRadius: 14, padding: "26px 22px", border: "1px solid #e6e0ee", display: "grid", gap: 18 }}>
      <PartnerRemember code={p.code} />
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        {p.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.logo} alt={`Logo de ${p.name}`} style={{ width: 60, height: 60, objectFit: "contain" }} />
        ) : null}
        <p style={{ margin: 0, fontWeight: 700, color: "#5b2a86" }}>Pour les filles de {p.name}</p>
      </div>
      <h1 style={{ fontSize: "1.9rem", lineHeight: 1.2, margin: 0 }}>Votre fille dans un groupe 100 % filles.</h1>
      <ul style={{ margin: 0, paddingLeft: 20, listStyle: "disc", display: "grid", gap: 8, lineHeight: 1.5 }}>{points.map((x) => <li key={x}>{x}</li>)}</ul>
      <div style={{ display: "grid", gap: 10, justifyItems: "start" }}>
        <Link href={`/inscription/essai?club=${p.code}`} style={{ display: "inline-flex", alignItems: "center", minHeight: 50, padding: "0 24px", borderRadius: 10, background: "#5b2a86", color: "#fff", fontWeight: 700, textDecoration: "none" }}>Réserver son essai gratuit</Link>
        <Link href={`/inscription?club=${p.code}`} style={{ color: "#5b2a86", fontWeight: 600, padding: "8px 0" }}>Ou l&apos;inscrire directement</Link>
      </div>
      <p style={{ margin: 0, color: "#5d566b", fontSize: "0.9rem", lineHeight: 1.5 }}>Nos pratiques sont à Sainte-Thérèse, Prévost et Terrebonne. L&apos;essai est sans engagement. {p.name} est notre partenaire et reçoit une part de l&apos;inscription ; vous payez le même prix.</p>
    </section>
  );
}
