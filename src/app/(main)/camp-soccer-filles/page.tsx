import type { Metadata } from "next";

import { CampInterestForm } from "@/components/camp-interest-form";
import { Container } from "@/components/container";
import { SeoTopicPage } from "@/components/seo-topic-page";

export const metadata: Metadata = {
  title: "Camp de soccer pour filles, été 2027 | Laurentides",
  description: "Camp de soccer juste pour les filles, été 2027, dans les Laurentides et Lanaudière. Les dates et les prix sont annoncés aux familles de la liste en premier. Inscrivez-vous en 30 secondes, c'est gratuit.",
  alternates: { canonical: "/camp-soccer-filles" }
};

/** « Camp de soccer pour filles », « camp de soccer Laurentides » (JP, 24 déc. 2026). Aucune date, aucun lieu ni aucun prix
 *  tant que JP ne les a pas décidés : la page garde une liste d'intérêt. À compléter dès que les camps sont fixés. */
export default function Page() {
  return (
    <SeoTopicPage
      path="/camp-soccer-filles"
      name="Camp de soccer pour filles"
      label="Été 2027"
      title={["Camp de soccer", "pour filles"]}
      sub="On prépare l'été 2027. Les familles de la liste reçoivent les dates et les prix en premier."
      sections={[
        { title: "Un camp où elle n'est pas la seule fille", text: ["Dans un camp mixte, une fille se retrouve souvent parmi une majorité de garçons. Certaines touchent moins le ballon et osent moins. Notre idée est simple : un camp de soccer où il n'y a que des filles."] },
        { title: "Ce qu'il faut demander avant de choisir un camp", text: ["Peu importe où vous l'inscrivez, posez ces questions :"], list: ["Combien de filles dans son groupe, et de quel âge ?", "Combien d'enfants par éducateur ?", "Combien de temps avec le ballon, et combien à attendre ?", "Que fait-on quand il pleut, ou quand il fait très chaud ?", "Est-ce que quelqu'un vous dit, à la fin, ce qu'elle a appris ?"] },
        { title: "Où en est notre camp", text: ["Les dates, les lieux et les prix ne sont pas encore annoncés. Laissez votre courriel : vous les recevez avant tout le monde, et votre ville nous aide à choisir l'endroit."] }
      ]}
      faqTitle="Camp de soccer pour filles : vos questions"
      faq={[
        { id: "camp-quand", question: "Quand ouvrent les inscriptions au camp de soccer pour filles de l'été 2027?", answer: "Elles ne sont pas encore ouvertes. Les familles inscrites à la liste sur newvalkyria.com/camp-soccer-filles reçoivent les dates et les prix en premier." },
        { id: "camp-qui", question: "À qui s'adresse le camp?", answer: "Seulement aux filles. Notre école entraîne des joueuses de 8 à 14 ans, regroupées par année de naissance." },
        { id: "camp-attendre", question: "Peut-elle commencer avant l'été?", answer: "Oui. Nos pratiques ont lieu tout l'hiver, à l'intérieur, et l'essai est gratuit." }
      ]}
    >
      <section id="liste" className="nv-section-band-mid">
        <Container>
          <h2 className="nv-heading">Recevoir les dates en premier</h2>
          <CampInterestForm />
        </Container>
      </section>
    </SeoTopicPage>
  );
}
