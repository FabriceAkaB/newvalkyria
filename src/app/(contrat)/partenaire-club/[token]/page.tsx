import type { Metadata } from "next";

import { CopyBlock, PartnerAnswer } from "@/components/club-partner-offer";
import { dollars, familyLink, familyMessage, pct, PROMISES, rules, shareOf, shareSentence } from "@/lib/club-partners";
import { getExamplePrices, getPartnerByToken, getPartnerResults } from "@/lib/club-partners-repo";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Proposition de partenariat | New Valkyria", robots: { index: false, follow: false, nocache: true } };
export const dynamic = "force-dynamic";

const card: React.CSSProperties = { background: "#fff", borderRadius: 14, padding: "22px 20px", border: "1px solid #e6e0ee", display: "grid", gap: 12 };
const h2: React.CSSProperties = { fontSize: "1.2rem", margin: 0 };
const list: React.CSSProperties = { margin: 0, paddingLeft: 20, listStyle: "disc", display: "grid", gap: 8, lineHeight: 1.5 };

function Head({ name, logo, title, children }: { name: string; logo: string | null; title: string; children: React.ReactNode }) {
  return (
    <header style={{ display: "grid", gap: 10 }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt={`Logo de ${name}`} style={{ width: 56, height: 56, objectFit: "contain" }} />
        ) : null}
        <p style={{ margin: 0, fontWeight: 700, color: "#5b2a86" }}>{name} et New Valkyria</p>
      </div>
      <h1 style={{ fontSize: "1.8rem", lineHeight: 1.2, margin: 0 }}>{title}</h1>
      <p style={{ margin: 0, fontSize: "1.05rem", lineHeight: 1.55 }}>{children}</p>
    </header>
  );
}

/** L'offre faite à une académie voisine, sa réponse, puis son lien et ses chiffres (JP, 18 déc. 2026). */
export default async function PartnerOfferPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = await getPartnerByToken(token);
  if (!p) {
    return (
      <section style={card}>
        <h1 style={{ fontSize: "1.4rem", margin: 0 }}>Page introuvable</h1>
        <p style={{ margin: 0 }}>Ce lien n&apos;est plus valide. Écrivez-nous à info@newvalkyria.com.</p>
      </section>
    );
  }
  const t = p.partner.terms;
  const credit = p.partner.reward === "credit";
  const wrap: React.CSSProperties = { display: "grid", gap: 16 };

  if (p.partner.status === "refuse") {
    return (
      <div style={wrap}>
        <Head name={p.name} logo={p.logo} title="C'est noté, merci.">Merci d&apos;avoir pris le temps de répondre. Si vos filles cherchent un groupe un jour, écrivez-nous à info@newvalkyria.com.</Head>
      </div>
    );
  }

  if (p.partner.status === "accepte" || p.partner.status === "termine") {
    const r = await getPartnerResults(p.code, p.partner);
    const open = p.partner.status === "accepte";
    const numbers: [string, string][] = [["Filles venues par votre lien", String(r.sent)], ["Inscrites", String(r.registered)], [credit ? "Votre crédit" : "Votre part", dollars(r.shareCents)], [credit ? "Déjà donné" : "Déjà versé", dollars(r.paidOutCents)]];
    return (
      <div style={wrap}>
        <Head name={p.name} logo={p.logo} title={open ? "Votre lien est prêt." : "L'entente est terminée."}>
          {open ? "Envoyez ce message à vos familles. Nous nous occupons du reste : l'essai, les questions des parents et l'inscription." : "Votre lien est fermé. Votre part pour les filles déjà inscrites reste due."}
        </Head>
        {open ? (
          <section style={card}>
            <h2 style={h2}>Le message pour vos familles</h2>
            <CopyBlock text={familyMessage(p.name, familyLink(env.publicSiteUrl, p.code))} label="Copier le message" />
          </section>
        ) : null}
        <section style={card}>
          <h2 style={h2}>Où vous en êtes</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 14 }}>
            {numbers.map(([label, value]) => (
              <div key={label}>
                <span style={{ display: "block", color: "#5d566b", fontSize: "0.9rem" }}>{label}</span>
                <strong style={{ fontSize: "1.5rem", fontVariantNumeric: "tabular-nums" }}>{value}</strong>
              </div>
            ))}
          </div>
          <p style={{ margin: 0, color: "#5d566b", fontSize: "0.9rem", lineHeight: 1.5 }}>Cette page se met à jour toute seule. Gardez le lien.</p>
        </section>
        <section style={card}>
          <h2 style={h2}>Notre entente</h2>
          <p style={{ margin: 0 }}>{credit ? `${pct(t.creditRate)} des inscriptions de chaque fille, en crédit chez nous` : shareSentence(t).replace("ses inscriptions", "ses inscriptions, pour chaque fille,")}.</p>
          <ul style={list}>{[...PROMISES, ...p.partner.extras, ...rules(t)].map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
      </div>
    );
  }

  const prices = await getExamplePrices().catch(() => []);
  const top = prices[0];
  const share = top ? shareOf(top.cents, t.rateFirst, t.capCents) : 0;
  return (
    <div style={wrap}>
      <Head name={p.name} logo={p.logo} title={"Vous avez des filles, mais pas assez pour leur faire un groupe\u00a0?"}>
        Offrez-leur-en un dès maintenant, sans le bâtir. Elles s&apos;entraînent avec des filles de leur âge chez New Valkyria, une école de soccer 100 % filles. Pour chaque fille inscrite, {p.name} garde {shareSentence(t)}.
      </Head>
      {top ? (
        <section style={{ ...card, background: "#f5effc", borderColor: "#dccdf0" }}>
          <p style={{ margin: 0, lineHeight: 1.5 }}><strong>Un exemple.</strong> Une fille s&apos;inscrit à {top.name} ({dollars(top.cents)} la saison) : {dollars(share)} pour vous. Cinq filles : <strong>{dollars(share * 5)}</strong>.</p>
        </section>
      ) : null}
      <section style={card}>
        <h2 style={h2}>Vous ne perdez rien</h2>
        <ul style={list}>{PROMISES.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>
      <section style={card}>
        <h2 style={h2}>Ce que vous avez à faire</h2>
        <p style={{ margin: 0, lineHeight: 1.5 }}>Un seul message à vos familles, déjà écrit, avec votre lien. Chaque fille vient d&apos;abord à un essai gratuit. Nous nous occupons de tout le reste, et vous voyez vos chiffres sur cette page.</p>
      </section>
      {p.partner.extras.length ? (
        <section style={card}>
          <h2 style={h2}>En plus</h2>
          <ul style={list}>{p.partner.extras.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
      ) : null}
      <details style={{ ...card, display: "block" }}>
        <summary style={{ fontWeight: 700, cursor: "pointer" }}>Les règles, au complet</summary>
        <ul style={{ ...list, marginTop: 12 }}>{rules(t).map((x) => <li key={x}>{x}</li>)}</ul>
      </details>
      <section style={card}>
        <h2 style={h2}>Votre réponse</h2>
        <PartnerAnswer token={token} club={p.name} cash={`En argent : ${shareSentence(t).replace("ses inscriptions", "ses inscriptions, pour chaque fille,")}.`} credit={`En crédit chez nous : ${pct(t.creditRate)} au lieu de ${pct(t.rateFirst)}, pour des matchs ou du terrain.`} />
      </section>
    </div>
  );
}
