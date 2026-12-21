/** Base de connaissances de l'académie pour l'agent des courriels (JP, 16 déc. 2026 : « centraliser toutes les
 *  informations de l'académie pour que l'agent y réponde »). Rien n'est recopié à la main : chaque section est tirée
 *  de ce que le site sait déjà (FAQ et lieux du site, fiche de l'organisation, saison active, plages horaires, pratiques
 *  de MonClubSportif, règles du bulletin, pages de l'espace famille), plus ce que JP ajoute dans l'admin
 *  (/admin/communications/courriels/contexte). Ici, la mise en forme pure (testée) ; la lecture est dans
 *  academy-knowledge-repo.ts. */

import { LATE_BULLETIN_WHEN, MIN_EVALUATED_PRACTICES } from "@/lib/bulletin-report";
import { shareableText, type KnowledgeEntry } from "@/lib/inbox-agent";
import { OPENING_LABEL, organizationJsonLd } from "@/lib/organization-jsonld";
import { SEO_CITIES } from "@/lib/seo-cities";
import { faqItems } from "@/lib/site-content";

export interface KnowledgeSection {
  key: string;
  title: string;
  text: string;
  /** D'où vient la section (montré à JP). */
  source: string;
}

const SITE = "https://www.newvalkyria.com";
const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « mercredi 6 janvier 2027 » d'après AAAA-MM-JJ. */
export function longDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
  return `${WEEKDAYS[wd]} ${d}${d === 1 ? "er" : ""} ${MONTHS[m - 1]} ${y}`;
}

/** Jour (AAAA-MM-JJ) d'un instant, à l'heure de Montréal. */
export function localDay(at: string | Date | null | undefined): string {
  const d = new Date(at ?? Date.now());
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
}

/** Heure (HH:MM) d'un instant, à l'heure de Montréal. */
export function localClock(at: string | Date | null | undefined): string {
  const d = new Date(at ?? Date.now());
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Toronto" });
}

/** « 18 h 30 » d'après 18:30:00 ; « 19 h » pour 19:00. */
export function frTime(t: string | null | undefined): string | null {
  const m = String(t ?? "").match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return m[2] === "00" ? `${Number(m[1])} h` : `${Number(m[1])} h ${m[2]}`;
}

const hours = (a: string | null | undefined, b: string | null | undefined) => [frTime(a), frTime(b)].filter(Boolean).join(" à ");

/** Les sections fixes, tirées du code du site. */
export function staticSections(): KnowledgeSection[] {
  const org = organizationJsonLd;
  const sections: KnowledgeSection[] = [
    {
      key: "academie",
      title: "L'académie",
      source: "Fiche de l'organisation (organization-jsonld.ts)",
      text: [
        `${org.name} : ${org.description}`,
        `Site : ${SITE}. Courriel : ${org.email}. Fondateur et directeur : ${org.founder.name} (JP).`,
        `Heures pour nous joindre : ${OPENING_LABEL}.`,
        `Réseaux : ${org.sameAs.join(", ")}.`
      ].join("\n")
    },
    {
      key: "faq",
      title: "Questions fréquentes du site",
      source: "FAQ du site (site-content.ts)",
      text: faqItems.map((f) => `Q : ${f.question}\nR : ${f.answer}`).join("\n\n")
    },
    {
      key: "lieux",
      title: "Lieux d'entraînement",
      source: "Pages par ville (seo-cities.ts)",
      text: SEO_CITIES.map((c) => `${c.name} : ${c.venue}, ${c.address}. Quand : ${c.when}. ${c.what}`).join("\n")
    },
    {
      key: "espace-famille",
      title: "Espace famille et liens utiles",
      source: "Pages du site",
      text: [
        `Espace famille (connexion) : ${SITE}/compte`,
        `Créer un compte dans l'espace famille : ${SITE}/compte?creer=1 (avec le même courriel que celui de l'inscription)`,
        `Mot de passe oublié : ${SITE}/compte/mot-de-passe-oublie`,
        `Horaire de chaque fille (pratiques et matchs, d'après MonClubSportif) : ${SITE}/compte/horaire`,
        `Progression et bulletin : ${SITE}/compte/progression`,
        `Matchs et vidéos des matchs : ${SITE}/compte/matchs`,
        `Programmes, factures et reçus : ${SITE}/compte/factures`,
        `Autorisation photo et vidéo, nom, mot de passe : ${SITE}/compte/reglages`,
        `Nous joindre depuis l'espace famille : ${SITE}/compte/aide`,
        `Demande d'essai gratuit : ${SITE}/inscription/essai`,
        `Inscription à la saison : ${SITE}/inscription`,
        `Boutique : ${SITE}/boutique`,
        `Avis des parents : ${SITE}/avis-des-parents`,
        "L'horaire et les présences sont gérés dans MonClubSportif : une absence s'indique dans MonClubSportif (répondre « absente » à l'activité)."
      ].join("\n")
    },
    {
      key: "bulletin",
      title: "Bulletin de progression",
      source: "Règles du bulletin (bulletin-report.ts)",
      text: [
        "Deux bulletins par saison : mi-saison (à partir du 15 décembre) et fin de saison.",
        `Le bulletin se lit dans l'espace famille, onglet Progression (${SITE}/compte/progression), après un court questionnaire de 3 minutes. Tant que ce questionnaire n'est pas répondu, l'espace famille renvoie au questionnaire.`,
        `Un bulletin n'est produit que lorsque la joueuse a au moins ${MIN_EVALUATED_PRACTICES} pratiques évaluées sur la période. Une joueuse arrivée récemment reçoit son premier bulletin ${LATE_BULLETIN_WHEN}.`,
        "Le programme 2013-2012 n'a pas de bulletin."
      ].join("\n")
    },
    {
      key: "aide-site",
      title: "Petits problèmes du site",
      source: "Fonctionnement de l'espace famille",
      text: [
        `Mot de passe oublié : demander un lien sur ${SITE}/compte/mot-de-passe-oublie. Le lien arrive par courriel, dure 2 heures et sert une seule fois ; après 2 heures, en demander un autre. Vérifier aussi les courriels indésirables.`,
        `Aucune fille dans le compte : le compte doit être créé avec le même courriel que celui de l'inscription, et ce courriel doit être confirmé par le lien reçu. Si c'est l'autre parent qui a fait l'inscription, c'est à l'équipe de relier le compte (ne pas le promettre : transmettre à JP).`,
        "Tout l'espace famille renvoie à un questionnaire : c'est le court questionnaire de 3 minutes qui ouvre le bulletin ; une fois répondu, tout s'ouvre.",
        `Matchs : ${SITE}/compte/matchs montre les matchs joués avec leurs vidéos, et les matchs à venir seulement quand l'adversaire est confirmé.`,
        "Page qui ne s'affiche pas : recharger la page, puis essayer un autre navigateur. Si le problème reste, demander une capture d'écran et l'appareil utilisé."
      ].join("\n")
    }
  ];
  return sections;
}

export interface SeasonInfo {
  label: string;
  startsOn: string | null;
  endsOn: string | null;
  programs: { name: string; includes: string[] }[];
  slots: { day: string; start: string | null; end: string | null; location: string | null }[];
}

export function seasonSection(s: SeasonInfo | null): KnowledgeSection | null {
  if (!s) return null;
  const lines = [`Saison en cours : ${s.label}${s.startsOn ? `, du ${longDate(s.startsOn)}` : ""}${s.endsOn ? ` au ${longDate(s.endsOn)}` : ""}.`];
  if (s.programs.length) lines.push("Programmes :", ...s.programs.map((p) => `- ${p.name}${p.includes.length ? ` : ${p.includes.join(" ; ")}` : ""}`));
  if (s.slots.length) lines.push("Plages de pratique de la semaine :", ...s.slots.map((x) => `- ${x.day} de ${hours(x.start, x.end)}${x.location ? `, ${x.location}` : ""}`));
  return { key: "saison", title: "Saison et programmes", source: "Saison active (seasons, programs, time_slot_templates)", text: lines.join("\n") };
}

export interface PracticeRow {
  date: string;
  start: string | null;
  end: string | null;
  title: string;
  location: string | null;
  cancelled: boolean;
}

/** Les pratiques de l'Académie à venir (MonClubSportif fait foi) et les périodes sans pratique (ex. les Fêtes). */
export function practicesSection(rows: PracticeRow[], today: string, days: number): KnowledgeSection {
  const sorted = [...rows].sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
  const lines = sorted.map((p) => `- ${longDate(p.date)}, ${hours(p.start, p.end)} : ${p.title}${p.location ? ` · ${p.location}` : ""}${p.cancelled ? " · ANNULÉE" : ""}`);
  const held = sorted.filter((p) => !p.cancelled).map((p) => p.date);
  const gaps: string[] = [];
  const dayMs = 86_400_000;
  const toMs = (d: string) => Date.parse(`${d}T12:00:00Z`);
  // Pause en cours (ex. les Fêtes) : d'aujourd'hui à la prochaine pratique.
  if (held.length && (toMs(held[0]) - toMs(today)) / dayMs >= 7) gaps.push(`Aucune pratique de l'Académie d'ici là ; reprise le ${longDate(held[0])}.`);
  for (let i = 1; i < held.length; i++) {
    const gap = (toMs(held[i]) - toMs(held[i - 1])) / dayMs;
    if (gap >= 7) gaps.push(`Aucune pratique de l'Académie du ${longDate(new Date(toMs(held[i - 1]) + dayMs).toISOString().slice(0, 10))} au ${longDate(new Date(toMs(held[i]) - dayMs).toISOString().slice(0, 10))} ; reprise le ${longDate(held[i])}.`);
  }
  return {
    key: "pratiques",
    title: `Pratiques des ${days} prochains jours`,
    source: "Pratiques de l'Académie (coach_activities, d'après MonClubSportif)",
    text: [
      `Aujourd'hui : ${longDate(today)}.`,
      "Cette liste vient de l'horaire réel (MonClubSportif) : pour une date précise, elle fait foi sur les lieux et plages habituels des autres sections.",
      ...(lines.length ? lines : ["Aucune pratique prévue."]),
      ...gaps,
    ].join("\n")
  };
}

export function jpSection(entries: KnowledgeEntry[]): KnowledgeSection | null {
  const active = entries.filter((e) => e.state === "actif");
  if (!active.length) return null;
  return { key: "jp", title: "Ajouté par JP", source: "Base de connaissances de l'admin", text: active.map((e) => `${e.title}\n${e.answer}`).join("\n\n") };
}

/** Les sections que l'agent a le droit de lire et de dire : sans argent ni information confidentielle. */
export function shareableSections(sections: KnowledgeSection[]): KnowledgeSection[] {
  return sections.map((s) => ({ ...s, text: shareableText(s.text) })).filter((s) => s.text.trim());
}

/** Le texte complet donné à l'IA, une section par bloc avec sa clé (citée dans les faits du brouillon). */
export function knowledgeText(sections: KnowledgeSection[]): string {
  return sections.map((s) => `### [${s.key}] ${s.title}\n${s.text}`).join("\n\n");
}
