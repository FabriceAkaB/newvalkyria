import Image from "next/image";
import Link from "next/link";

import { Container } from "@/components/container";
import { SeoFaq, SeoPromises } from "@/components/seo-city-parts";
import heroImg from "@/content/image/photos/homepage-team-huddle.jpg";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/organization-jsonld";
import { nearTownFaq, nextNear, pageOfTown, regionBySlug, regionFaq, SEO_REGIONS, venuesNear, venueWhen, type NearTown, type SeoRegion } from "@/lib/seo-regions";
import { getQuizActivities } from "@/lib/trial-quiz-repo";
import { dayFr, hourFr } from "@/lib/trial-schedule";

/** Pages « soccer pour filles » d'une région et d'une ville sans gymnase à nous (JP, 24 déc. 2026). Même allure que les
 *  pages de villes ; la page dit toujours où l'école s'entraîne pour vrai. */

const body = { fontSize: "1rem", color: "rgba(255,255,255,0.78)", lineHeight: 1.7, maxWidth: "62ch", margin: "0 0 1rem" } as const;
const link = { color: "var(--color-accent-soft)", textDecoration: "underline" } as const;

function Hero({ label, title, second, sub }: { label: string; title: string; second: string; sub: string }) {
  return (
    <section className="page-hero" style={{ minHeight: "480px" }}>
      <Image src={heroImg} alt="Pratique de soccer pour filles New Valkyria" fill priority className="object-cover object-center" />
      <div className="page-hero-overlay" />
      <div className="page-hero-content w-full">
        <Container>
          <span className="nv-label">{label}</span>
          <h1 className="page-hero-title">{title}<br />{second}</h1>
          <p className="page-hero-sub">{sub}</p>
        </Container>
      </div>
    </section>
  );
}
function Ld({ faq, trail }: { faq: Parameters<typeof faqJsonLd>[0]; trail: { name: string; path: string }[] }) {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(faq)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd([{ name: "Accueil", path: "/" }, { name: "Soccer pour filles", path: "/soccer-filles" }, ...trail])) }} />
    </>
  );
}
function QuizCta({ town }: { town?: string }) {
  return (
    <section className="nv-section-band-mid">
      <Container>
        <h2 className="nv-heading">{town ? `Un groupe à ${town} ?` : "Un groupe dans votre ville ?"}</h2>
        <p style={body}>Nous ouvrons un nouvel endroit quand assez de familles le demandent. Répondez en une minute : vous voyez tout de suite la pratique la plus proche, et votre ville compte dans la demande.</p>
        <p style={{ margin: "1.5rem 0 0", display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "center" }}>
          <Link href={`/trouver-son-groupe${town ? `?ville=${encodeURIComponent(town)}` : ""}`} className="inline-flex items-center rounded-lg bg-accent px-6 py-3 text-sm font-bold uppercase tracking-[0.14em] text-ink transition hover:bg-accent-soft">Trouver son groupe</Link>
          <Link href="/inscription/essai" style={link}>Demander un essai gratuit</Link>
        </p>
      </Container>
    </section>
  );
}

export function RegionPage({ region }: { region: SeoRegion }) {
  const faq = regionFaq(region);
  const other = SEO_REGIONS.find((r) => r.slug !== region.slug)!;
  return (
    <>
      <Ld faq={faq} trail={[{ name: region.name, path: `/soccer-filles/${region.slug}` }]} />
      <Hero label="École de soccer 100 % filles" title="Soccer pour filles" second={region.name} sub="Pour les joueuses de 8 à 14 ans, par année de naissance. L'essai est gratuit." />
      <section className="nv-section-band-dark">
        <Container>
          <h2 className="nv-heading">L&apos;endroit le plus proche de chez vous</h2>
          <p style={body}>{region.intro}</p>
          <div style={{ overflowX: "auto", marginTop: "1.5rem" }}>
            <table style={{ width: "100%", maxWidth: "52rem", borderCollapse: "collapse", fontSize: "0.98rem" }}>
              <thead>
                <tr>{["Votre ville", "La plus proche", "Quand"].map((h) => <th key={h} scope="col" style={{ textAlign: "left", padding: "0.75rem 1rem 0.75rem 0", color: "var(--color-accent-soft)", fontWeight: 600, borderBottom: "1px solid rgba(255,255,255,0.2)" }}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {region.towns.map((t) => {
                  const v = venuesNear(t).filter((x) => x.slug !== "blainville" || t === "Blainville")[0];
                  const page = pageOfTown(t);
                  const cell = { padding: "0.8rem 1rem 0.8rem 0", borderBottom: "1px solid rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.82)", verticalAlign: "top" } as const;
                  return (
                    <tr key={t}>
                      <th scope="row" style={{ ...cell, textAlign: "left", fontWeight: 600 }}>{page ? <Link href={`/soccer-filles/${page}`} style={link}>{t}</Link> : t}</th>
                      <td style={cell}>{v ? (v.km <= 1 ? "Dans votre ville" : `${v.city}, environ ${v.km} km`) : "—"}</td>
                      <td style={cell}>{v ? venueWhen(v.slug) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p style={{ ...body, fontSize: "0.9rem", color: "rgba(255,255,255,0.6)", marginTop: "1rem" }}>Distances à vol d&apos;oiseau. Le soir exact dépend de l&apos;année de naissance.</p>
          <SeoPromises />
        </Container>
      </section>
      <QuizCta />
      <SeoFaq items={faq} title={`Soccer pour filles ${region.in} : vos questions`} />
      <section className="nv-section-band-dark"><Container><p style={body}>Aussi : <Link href={`/soccer-filles/${other.slug}`} style={link}>soccer pour filles {other.in}</Link> · <Link href="/soccer-filles" style={link}>toutes nos villes</Link></p></Container></section>
    </>
  );
}

async function NextDates({ town }: { town: string }) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const list = await getQuizActivities().then((acts) => nextNear(town, acts, today), (e) => (console.error("dates près de", town, e), []));
  if (!list.length) return null;
  return (
    <>
      <h2 className="nv-heading" style={{ marginTop: "2.5rem" }}>Les prochaines pratiques</h2>
      <ul style={{ listStyle: "none", margin: "1rem 0 0", padding: 0, maxWidth: "46rem" }}>
        {list.map((a) => (
          <li key={`${a.date}${a.start}`} style={{ padding: "0.8rem 0", borderBottom: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.82)" }}>
            <b style={{ color: "#fff" }}>{dayFr(a.date).replace(/^./, (x) => x.toUpperCase())}, {hourFr(a.start)}</b>
            <span style={{ display: "block" }}>Filles nées en {a.years.join(" et ")}, à {a.city} (environ {a.km} km)</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function NearTownPage({ town }: { town: NearTown }) {
  const faq = nearTownFaq(town);
  const region = town.region ? regionBySlug(town.region) : null;
  const near = venuesNear(town.name).filter((v) => v.slug !== "blainville").slice(0, 2);
  return (
    <>
      <Ld faq={faq} trail={[...(region ? [{ name: region.name, path: `/soccer-filles/${region.slug}` }] : []), { name: town.name, path: `/soccer-filles/${town.slug}` }]} />
      <Hero label={region?.name ?? "Rive-Nord"} title="Soccer pour filles" second={`près de ${town.name}`} sub="École de soccer 100 % filles, de 8 à 14 ans. L'essai est gratuit." />
      <section className="nv-section-band-dark">
        <Container>
          <h2 className="nv-heading">Où jouer quand on vient de {town.name}</h2>
          {town.text.map((t) => <p key={t} style={body}>{t}</p>)}
          <ul style={{ listStyle: "none", margin: "1.5rem 0 0", padding: 0, display: "grid", gap: "0.75rem", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", maxWidth: "46rem" }}>
            {near.map((v) => (
              <li key={v.slug} style={{ padding: "1.2rem 1.4rem", borderRadius: "1rem", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>
                <Link href={`/soccer-filles/${v.slug}`} style={{ ...link, fontWeight: 700, fontSize: "1.1rem" }}>{v.city}</Link>
                <span style={{ display: "block", color: "rgba(255,255,255,0.78)", marginTop: "0.3rem" }}>À environ {v.km} km à vol d&apos;oiseau, {venueWhen(v.slug)}</span>
              </li>
            ))}
          </ul>
          <p style={{ ...body, marginTop: "1.5rem" }}>Aussi pour les familles de {town.around.slice(0, -1).join(", ")} et {town.around.at(-1)}.</p>
          <NextDates town={town.name} />
          {town.more?.map((m) => <div key={m.title} style={{ marginTop: "2.5rem" }}><h2 className="nv-heading">{m.title}</h2><p style={body}>{m.text}</p></div>)}
          <SeoPromises />
        </Container>
      </section>
      <QuizCta town={town.name} />
      <SeoFaq items={faq} title={`Soccer pour filles à ${town.name} : vos questions`} />
      <section className="nv-section-band-dark"><Container><p style={body}>Aussi : {region ? <><Link href={`/soccer-filles/${region.slug}`} style={link}>soccer pour filles {region.in}</Link> · </> : null}<Link href="/soccer-filles" style={link}>toutes nos villes</Link></p></Container></section>
    </>
  );
}
