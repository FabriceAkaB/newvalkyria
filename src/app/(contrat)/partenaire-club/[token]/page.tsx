import type { Metadata } from "next";

import { CopyBlock, MessageSent, PartnerAnswer } from "@/components/club-partner-offer";
import { TwoLogos } from "@/components/two-logos";
import { creditTerms, defaultMessageDay, dollars, effectiveTerms, GUARANTEE, GUARANTEE_DAYS, heldSentence, longDay, pct, promisesFor, rules, shareOf, shareSentence } from "@/lib/club-partners";
import { getExamplePrices, getPartnerByToken, getPartnerKit, getPartnerResults } from "@/lib/club-partners-repo";

export const metadata: Metadata = { title: "Proposition de partenariat | New Valkyria", robots: { index: false, follow: false, nocache: true } };
export const dynamic = "force-dynamic";

const card: React.CSSProperties = { background: "#fff", borderRadius: 14, padding: "22px 20px", border: "1px solid #e6e0ee", display: "grid", gap: 12 };
const h3: React.CSSProperties = { fontSize: "1.05rem", margin: "10px 0 0" };
const h2: React.CSSProperties = { fontSize: "1.2rem", margin: 0 };
const list: React.CSSProperties = { margin: 0, paddingLeft: 20, listStyle: "disc", display: "grid", gap: 8, lineHeight: 1.5 };

function Head({ name, logo, title, children }: { name: string; logo: string | null; title: string; children: React.ReactNode }) {
  return (
    <header style={{ display: "grid", gap: 12, justifyItems: "center", textAlign: "center", marginBottom: 6 }}>
      <TwoLogos name={name} logo={logo} />
      <p style={{ margin: 0, fontWeight: 700, color: "#5b2a86" }}>{name} et New Valkyria</p>
      <h1 style={{ fontSize: "1.8rem", lineHeight: 1.2, margin: 0 }}>{title}</h1>
      <p style={{ margin: 0, fontSize: "1.05rem", lineHeight: 1.55 }}>{children}</p>
    </header>
  );
}

function ShareImage({ src, name }: { src: string; name: string }) {
  return (
    <div style={{ display: "grid", gap: 10, justifyItems: "start" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`Programme filles : ${name} avec New Valkyria, essai gratuit`} width={320} height={320} style={{ width: "min(100%, 320px)", height: "auto", borderRadius: 12 }} />
      <a href={src} download="programme-filles.png" style={{ color: "#5b2a86", fontWeight: 600, padding: "8px 0" }}>Télécharger l&apos;image</a>
    </div>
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
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const held = heldSentence(t, today);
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
    const kit = open ? await getPartnerKit(p) : null;
    const numbers: [string, string][] = [["Filles venues par votre lien", String(r.sent)], ["Inscrites", String(r.registered)], [credit ? "Votre crédit" : "Votre part", dollars(r.shareCents)], [credit ? "Déjà donné" : "Déjà versé", dollars(r.paidOutCents)]];
    return (
      <div style={wrap}>
        <Head name={p.name} logo={p.logo} title={open ? "Votre lien est prêt." : "L'entente est terminée."}>
          {open ? "Envoyez ces messages à vos familles. Nous nous occupons du reste : l'essai, les questions des parents et l'inscription." : "Votre lien est fermé. Votre part pour les filles déjà inscrites reste due."}
        </Head>
        {kit ? (
          <section style={card}>
            <h2 style={h2}>Vos messages pour les parents</h2>
            <p style={{ margin: 0, lineHeight: 1.5 }}>{p.partner.messageSentOn ? `Parti le ${longDay(p.partner.messageSentOn)}.` : `${p.partner.messageOn ? `Prévu le ${longDay(p.partner.messageOn)}. ` : ""}Envoyez le courriel et le texto : l'un explique, l'autre se lit tout de suite. Chaque lien est différent, pour voir ce qui marche.`}{held ? ` ${held}` : ""}</p>
            <a href={`/avec/${p.code}?par=apercu`} target="_blank" rel="noreferrer" style={{ color: "#5b2a86", fontWeight: 600 }}>Voir la page que vos parents verront</a>
            <h3 style={h3}>1. Le courriel</h3>
            <p style={{ margin: 0, lineHeight: 1.5 }}>Mettez les adresses de vos parents en copie cachée (Cci). Objet : <strong>{kit.family.subject}</strong></p>
            <CopyBlock text={kit.family.text} label="Copier le courriel" />
            <h3 style={h3}>2. Le texto, le même jour</h3>
            <CopyBlock text={kit.sms} label="Copier le texto" />
            <h3 style={h3}>3. Le rappel, trois jours plus tard</h3>
            <CopyBlock text={kit.smsReminder} label="Copier le rappel" />
            <h3 style={h3}>En plus : la photo</h3>
            <p style={{ margin: 0, lineHeight: 1.5 }}>Pour votre groupe de parents ou votre page Facebook, avec ce texte :</p>
            <ShareImage src={`/api/avec/${p.code}/photo`} name={p.name} />
            <CopyBlock text={kit.photoText} label="Copier le texte de la photo" />
            <MessageSent token={token} sentOn={p.partner.messageSentOn} today={today} />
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
          <p style={{ margin: 0 }}>Pour chaque fille : {shareSentence(effectiveTerms(p.partner))}{credit ? ", en crédit chez nous" : ""}.</p>
          <ul style={list}>{[...promisesFor(p.partner.transfer), GUARANTEE, ...p.partner.extras, ...rules(effectiveTerms(p.partner))].map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
      </div>
    );
  }

  const prices = await getExamplePrices().catch(() => []);
  const top = prices[0];
  const share = top ? shareOf(top.cents, t.rateFirst, t.capCents) : 0;
  return (
    <div style={wrap}>
      <Head name={p.name} logo={p.logo} title={p.partner.transfer ? "Une vraie place pour vos filles, et votre part." : "Votre programme filles, clé en\u00a0main."}>
        Vous avez des filles, mais pas assez pour leur faire un groupe ? {p.name} peut leur offrir un vrai programme dès maintenant, sans embaucher, sans louer de terrain et sans rien payer. Elles s&apos;entraînent avec des filles de leur âge chez New Valkyria, une école de soccer 100 % filles{p.partner.transfer ? ". Une fille qui s'inscrit devient une joueuse de New Valkyria, recommandée par vous." : ", et elles restent vos joueuses."}
      </Head>
      {p.partner.before.length ? <section style={card}><h2 style={h2}>{p.partner.before.length > 1 ? `Merci pour les ${p.partner.before.length} filles que vous nous avez déjà envoyées` : "Merci pour la fille que vous nous avez déjà envoyée"}</h2><p style={{ margin: 0, lineHeight: 1.5 }}>Il n&apos;y avait pas d&apos;entente entre nous. À partir de la prochaine, vous recevez votre part.</p></section> : null}
      <section style={{ ...card, background: "#f5effc", borderColor: "#dccdf0" }}>
        <h2 style={h2}>Et vous gardez la moitié de leur première inscription</h2>
        <p style={{ margin: 0, lineHeight: 1.5 }}>Pour chaque fille inscrite : {shareSentence(t)}.</p>
        {top ? <p style={{ margin: 0, lineHeight: 1.5 }}><strong>Un exemple.</strong> Une fille s&apos;inscrit à {top.name} ({dollars(top.cents)} la saison) : {dollars(share)} pour vous. Cinq filles : <strong>{dollars(share * 5)}</strong>.</p> : null}
      </section>
      <section style={card}>
        <h2 style={h2}>Votre seule tâche : un message</h2>
        <p style={{ margin: 0, lineHeight: 1.5 }}>Il est déjà écrit, avec votre lien et cette image. Chaque fille vient d&apos;abord à un essai gratuit. Nous répondons aux parents, nous faisons l&apos;essai et l&apos;inscription, et vous voyez vos chiffres sur cette page.</p>
        <ShareImage src={`/api/partenaire-club/${token}/image`} name={p.name} />
      </section>
      <section style={card}>
        <h2 style={h2}>{p.partner.transfer ? "Ce qu'on vous promet" : "Vous ne perdez rien"}</h2>
        <ul style={list}>{promisesFor(p.partner.transfer).map((x) => <li key={x}>{x}</li>)}</ul>
      </section>
      <section style={{ ...card, borderColor: "#5b2a86" }}>
        <h2 style={h2}>Notre garantie de {GUARANTEE_DAYS} jours</h2>
        <p style={{ margin: 0, lineHeight: 1.5 }}>{GUARANTEE}</p>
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
        {held ? <p style={{ margin: 0, fontWeight: 600, color: "#5b2a86" }}>{held}</p> : null}
        <PartnerAnswer token={token} club={p.name} messageDay={defaultMessageDay(today)} today={today} cash={`En argent : ${shareSentence(t)}.`} credit={`En crédit, pour nos plages de match et de terrain libres : ${pct(creditTerms(t).rateFirst)} puis ${pct(creditTerms(t).rateNext)}.`} />
      </section>
    </div>
  );
}
