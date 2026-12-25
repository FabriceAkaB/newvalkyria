import type { Metadata } from "next";

import { SeoTrialCta } from "@/components/seo-city-parts";
import { SeoTopicPage } from "@/components/seo-topic-page";

export const metadata: Metadata = {
  title: "Académie de soccer féminin, Rive-Nord : filles 8 à 14 ans",
  description: "Académie de soccer 100 % filles sur la Rive-Nord : Sainte-Thérèse, Blainville, Terrebonne et Prévost. Groupes réguliers et avancés, matchs contre d'autres clubs, suivi écrit. Essai gratuit.",
  alternates: { canonical: "/academie-soccer-rive-nord" }
};

/** « Académie de soccer rive-nord », « soccer féminin rive-nord » (JP, 24 déc. 2026 : être là où on n'est pas). */
export default function Page() {
  return (
    <SeoTopicPage
      path="/academie-soccer-rive-nord"
      name="Académie de soccer de la Rive-Nord"
      label="Rive-Nord de Montréal"
      title={["Académie de soccer", "pour filles, Rive-Nord"]}
      sub="New Valkyria entraîne seulement des filles, de 8 à 14 ans, tout l'hiver à l'intérieur."
      sections={[
        { title: "Une académie, ou le club de ville ?", text: ["Le club de ville organise une saison : une équipe, un calendrier, des matchs. Une académie s'occupe d'une seule chose, faire progresser la joueuse. Moins de monde autour du ballon, plus de répétitions, et quelqu'un qui suit ce qu'elle travaille.", "Chez nous, il y a en plus une différence simple : il n'y a que des filles."] },
        { title: "Ce que votre fille y trouve", text: [], list: ["Un groupe de son année de naissance, régulier ou avancé.", "Un éducateur pour 6 à 8 joueuses.", "Du ballon au pied à chaque pratique, puis des jeux et de vrais petits matchs.", "Des matchs contre d'autres clubs et académies, le dimanche.", "Un bulletin écrit deux fois par saison."] },
        { title: "Où, sur la Rive-Nord", text: ["La semaine, en gymnase : Sainte-Thérèse le lundi et le mercredi, Prévost le jeudi. Certains dimanches, sur terrain intérieur : Terrebonne. Les séances en très petit groupe ont lieu à Blainville."] },
        { title: "Comment entrer", text: ["Il n'y a pas d'examen d'entrée. Votre fille fait un essai gratuit avec son groupe d'âge. Ensuite, une coach vous dit franchement quel groupe lui convient."] }
      ]}
      faqTitle="Académie de soccer sur la Rive-Nord : vos questions"
      faq={[
        { id: "rn-fille", question: "Y a-t-il une académie de soccer juste pour les filles sur la Rive-Nord?", answer: "Oui. New Valkyria est une école de soccer 100 % filles, de 8 à 14 ans, avec des pratiques à Sainte-Thérèse, Blainville, Prévost et Terrebonne." },
        { id: "rn-niveau", question: "Faut-il déjà être forte pour entrer dans une académie?", answer: "Non. Il y a des groupes réguliers et des groupes avancés, par année de naissance. L'essai gratuit sert à trouver le bon groupe." },
        { id: "rn-matchs", question: "Est-ce qu'il y a des matchs?", answer: "Oui. Nos équipes jouent certains dimanches à Terrebonne, contre d'autres clubs et académies de la région." }
      ]}
    >
      <SeoTrialCta />
    </SeoTopicPage>
  );
}
