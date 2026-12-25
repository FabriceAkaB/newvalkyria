/** Ce qu'une académie partenaire reçoit pour ses parents (JP, 24 déc. 2026) : l'entente en clair, un courriel à transférer,
 *  les textos et la photo. Un lien différent par moyen, pour voir lequel amène des filles. Fichier PUR (testé). */

import { dollars, shareSentence, type PartnerTerms, type Reward } from "@/lib/club-partners";
import type { PartnerLead } from "@/lib/partner-trial";

/* ── Les moyens ────────────────────────────────────────── */

export const CHANNELS = [
  { id: "courriel", label: "Courriel" },
  { id: "texto", label: "Texto" },
  { id: "photo", label: "Photo" },
  { id: "site", label: "Son site" },
  { id: "amie", label: "Invitée par une amie" },
  { id: "autre", label: "Lien simple" }
] as const;
export type Channel = (typeof CHANNELS)[number]["id"];
export const parseChannel = (raw: unknown): Channel => CHANNELS.find((c) => c.id === raw)?.id ?? "autre";
export const channelLink = (link: string, c: Channel) => (c === "autre" ? link : `${link}?par=${c}`);

export interface ChannelRow {
  id: Channel;
  label: string;
  visits: number;
  leads: number;
  trials: number;
  signed: number;
}
/** Une famille compte une fois, pour le premier moyen qui l'a amenée. Les moyens jamais utilisés restent à zéro ; « Lien
 *  simple » et « amie » n'apparaissent que s'ils ont servi. */
export function channelStats(visits: unknown, leads: (PartnerLead & { channel: Channel; ref: string | null })[], signedRefs: Set<string>, since: string): ChannelRow[] {
  const v = (visits && typeof visits === "object" ? visits : {}) as Record<string, Record<string, unknown>>;
  const mine = leads.filter((l) => l.createdAt.slice(0, 10) >= since);
  return CHANNELS.map(({ id, label }) => {
    const l = mine.filter((x) => x.channel === id);
    const seen = Object.entries(v[id] ?? {}).reduce((s, [d, n]) => (d >= since && typeof n === "number" ? s + n : s), 0);
    return { id, label, visits: seen, leads: new Set(l.map((x) => x.email)).size, trials: l.filter((x) => x.done).length, signed: l.filter((x) => x.ref && signedRefs.has(x.ref)).length };
  }).filter((r) => (r.id !== "amie" && r.id !== "autre") || r.visits + r.leads > 0);
}

/* ── Les filles potentielles, d'après nos notes (interne seulement) ── */

const WORDS: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10 };
export interface PotentialGirls {
  /** « U8 » ou « 2018 », comme c'est écrit dans la note. */
  label: string;
  year: number;
  count: number;
  /** Combien de cette année sont déjà venues par sa page. */
  came: number;
  group: string;
}
export function groupFor(year: number): string {
  if (year >= 2016 && year <= 2018) return "Mercredi soir, ou Terrebonne";
  if (year === 2014 || year === 2015) return "Lundi soir, ou Terrebonne";
  if (year === 2012 || year === 2013) return "Club des Recrues, samedi";
  return "Pas de groupe pour son âge en ce moment";
}
/** « Ils ont deux filles U8… Une fille U11 » → 2 filles 2018, 1 fille 2015. Pour chaque âge, la note la plus
 *  récente fait foi ; une phrase sur les garçons ne compte jamais. U8 en 2026 = née en 2018. */
export function potentialGirls(notes: { text: string; on: string }[], cameYears: number[]): { on: string; girls: PotentialGirls[] } | null {
  const all = new Map<number, PotentialGirls>();
  let on = "";
  for (const n of [...notes].sort((a, b) => b.on.localeCompare(a.on))) {
    const found = new Map<number, PotentialGirls>();
    for (const phrase of n.text.split(/[.…;\n!?]+/)) {
      if (!/filles?|joueuses?/i.test(phrase) || /gar[cç]on|\bgars\b/i.test(phrase)) continue;
      for (const m of phrase.matchAll(/(\d{1,2}|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)\s+(?:nouvelles?\s+|autres?\s+)?(?:filles?\s+|joueuses?\s+)?(?:de\s+|en\s+|du\s+|nées?\s+en\s+)?(U\s?-?\d{1,2}|20[01]\d)\b/gi)) {
        const u = m[2].match(/^U\s?-?(\d+)/i);
        const year = u ? Number(n.on.slice(0, 4)) - Number(u[1]) : Number(m[2]);
        const count = WORDS[m[1].toLowerCase()] ?? Number(m[1]);
        if (!count) continue;
        const had = found.get(year);
        found.set(year, { label: u ? `U${u[1]}` : m[2], year, count: count + (had?.count ?? 0), came: 0, group: groupFor(year) });
      }
    }
    if (found.size && !on) on = n.on;
    for (const [year, g] of found) if (!all.has(year)) all.set(year, g);
  }
  return all.size ? { on, girls: [...all.values()].map((g) => ({ ...g, came: cameYears.filter((y) => y === g.year).length })).sort((a, b) => b.year - a.year) } : null;
}

/* ── Les textes ────────────────────────────────────────── */

export interface KitInput {
  club: string;
  contact: string;
  /** Lien des familles, sans moyen. */
  link: string;
  /** Page privée de l'académie. */
  page: string;
  site: string;
  code: string;
  terms: PartnerTerms;
  reward: Reward;
  transfer: boolean;
  /** Filles différentes déjà entraînées, et note des parents ; null = on n'en parle pas. */
  girls: number | null;
  score: { average: number; families: number } | null;
}
export interface Mail {
  subject: string;
  html: string;
  text: string;
}
export interface PartnerKit {
  welcome: Mail;
  family: Mail;
  sms: string;
  smsReminder: string;
  photoText: string;
  /** Le texto de JP au responsable, pour qu'il aille voir sa page. */
  toPartner: string;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const plain = (h: string) => h.replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, (_, u, t) => (u === t ? u : `${t} : ${u}`)).replace(/<li[^>]*>/g, "- ").replace(/<\/li>/g, "\n").replace(/<br>/g, "\n").replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
const shell = (blocks: string[]) => `<div style="font-family:Arial,sans-serif;font-size:16px;color:#1d1730;line-height:1.55;max-width:600px">${blocks.join("")}</div>`;
const p = (h: string) => `<p style="margin:0 0 16px">${h}</p>`;
const h2 = (t: string) => `<h2 style="font-size:19px;line-height:1.3;margin:26px 0 8px;color:#1d1730">${t}</h2>`;
const ul = (xs: string[]) => `<ul style="margin:0 0 16px;padding-left:22px">${xs.map((x) => `<li style="margin:0 0 8px">${x}</li>`).join("")}</ul>`;
const button = (url: string, t: string) => `<p style="margin:22px 0"><a href="${esc(url)}" style="display:inline-block;background:#5b2a86;color:#ffffff;text-decoration:none;padding:16px 28px;border-radius:10px;font-weight:bold;font-size:17px">${t}</a></p>`;
const copyBox = (t: string) => `<p style="margin:0 0 16px;padding:14px 16px;background:#f5f1fa;border-radius:10px">${esc(t).replace(/\n/g, "<br>")}</p>`;
const mail = (subject: string, blocks: string[]): Mail => ({ subject, html: shell(blocks), text: blocks.map(plain).filter(Boolean).join("\n\n") });
const roundDown = (n: number) => (n >= 100 ? `Plus de ${Math.floor(n / 50) * 50}` : String(n));

export function partnerKit(i: KitInput): PartnerKit {
  const first = i.contact.trim().split(/\s+/)[0] ?? "";
  const by = (c: Channel) => channelLink(i.link, c);
  const me = first ? `C'est ${first}, de ${i.club}.` : `C'est ${i.club}.`;
  const after = i.transfer ? "Si elle s'inscrit, elle continue son soccer avec New Valkyria." : `Elle reste une joueuse de ${i.club} et s'y entraîne en plus.`;

  const sms = `Bonjour ! ${me} On veut le mieux pour votre fille, alors on vous recommande New Valkyria, une école de soccer juste pour les filles. Son essai est gratuit, et un uniforme complet l'attend en cadeau. Choisissez sa date ici, ça prend une minute : ${by("texto")}`;
  const smsReminder = `Bonjour ! ${me} Avez-vous vu mon message pour l'essai gratuit de votre fille chez New Valkyria ? Elle joue avec des filles de son âge et garde son uniforme, même si elle ne continue pas. Les dates sont ici : ${by("texto")}`;
  const photoText = `Du soccer juste entre filles. ${i.club} vous recommande New Valkyria : essai gratuit et uniforme complet en cadeau. Choisissez la date de votre fille : ${by("photo")}`;

  const toPartner = `Bonjour${first ? ` ${first}` : ""} ! C'est Jean-Paul, de New Valkyria. Votre page est prête : l'entente, les messages à envoyer à vos parents et votre part, toujours à jour. ${i.transfer ? "Une fille qui s'inscrit devient une joueuse de New Valkyria" : "Vos filles restent vos joueuses"}, et vous recevez ${shareSentence(i.terms)}. Regardez ça ici et dites-moi ce que vous en pensez : ${i.page}`;

  const proof = [i.girls ? `${roundDown(i.girls)} filles s'y sont déjà entraînées.` : "", i.score ? `Les parents lui donnent ${i.score.average.toLocaleString("fr-CA", { maximumFractionDigits: 1 })} sur 10 quand on leur demande s'ils la recommandent (${i.score.families} familles).` : ""].filter(Boolean).join(" ");
  const family = mail("Pour votre fille : un essai gratuit et un uniforme en cadeau", [
    `<p style="margin:0 0 20px"><a href="${esc(by("courriel"))}"><img src="${esc(`${i.site}/api/avec/${i.code}/image`)}" width="600" alt="${esc(`${i.club} et New Valkyria : essai gratuit pour les filles`)}" style="display:block;width:100%;max-width:600px;height:auto;border-radius:12px;border:0"></a></p>`,
    p("Bonjour,"),
    p("Votre fille est-elle souvent la seule fille de son groupe ?"),
    p(`Chez ${esc(i.club)}, on veut le mieux pour elle. C'est pour ça qu'on vous recommande <b>New Valkyria</b>, une école de soccer 100 % filles.`),
    h2("Ce qui change pour elle"),
    ul(["<b>Elle n'est plus la seule.</b> Elle joue avec des filles de son âge.", "<b>Elle touche le ballon sans arrêt</b>, à chaque pratique.", "<b>Une coach lui dit</b> ce qu'elle fait bien, et quoi travailler."]),
    ...(proof ? [p(proof)] : []),
    `<p style="margin:0 0 16px"><img src="${esc(`${i.site}/brand/google/2-photo-toutes-les-filles.jpg`)}" width="600" alt="Toutes les filles de New Valkyria sur le terrain" style="display:block;width:100%;max-width:600px;height:auto;border-radius:12px"></p>`,
    h2("Son essai est gratuit"),
    p("Elle vient à une vraie pratique et repart avec un <b>uniforme complet, en cadeau</b>. Aucune carte demandée, aucun engagement. Elle garde son uniforme, même si elle ne continue pas."),
    button(by("courriel"), "Choisir la date de son essai"),
    p("Ça prend une minute. Elle a une amie ? Une fois sa date réservée, vous recevez un lien pour l'inviter au même essai."),
    p(esc(after)),
    p(`À bientôt,<br>L'équipe ${esc(i.club)}`),
    `<p style="margin:0;font-size:13px;color:#6b6478">${esc(i.club)} est partenaire de New Valkyria et reçoit une part de l'inscription. Votre prix reste le même.</p>`
  ]);

  const cap = i.terms.capCents ? `, jusqu'à ${dollars(i.terms.capCents)} par programme` : "";
  const welcome = mail(`${i.club} et New Valkyria : votre part, et les messages prêts à envoyer`, [
    p(first ? `Bonjour ${esc(first)},` : "Bonjour,"),
    p("Merci de vouloir le mieux pour vos filles. Tout est prêt de notre côté. Voici l'entente en clair, puis les messages à envoyer. Comptez cinq minutes."),
    h2("Ce que vos filles reçoivent"),
    ul(["Un essai gratuit, avec des filles de leur âge.", "Un uniforme complet en cadeau, qu'elles gardent.", esc(i.transfer ? "Si elles s'inscrivent, elles deviennent des joueuses de New Valkyria. On dit à leurs parents que c'est vous qui les avez recommandées." : `Elles restent des joueuses de ${i.club}, et elles s'entraînent chez nous en plus.`)]),
    h2("Ce que vous recevez"),
    p(`Pour chaque fille inscrite : <b>${esc(shareSentence(i.terms))}</b>${cap}, ${i.reward === "credit" ? "en crédit chez nous" : "versé 30 jours après le paiement de la famille"}.`),
    p("Nous faisons tout le reste : les questions des parents, l'essai, l'uniforme et l'inscription."),
    h2("Ce que vous avez à faire"),
    p("On vous recommande d'envoyer <b>le courriel et le texto</b>. Le courriel explique, le texto se lit tout de suite."),
    p("<b>1. Le courriel.</b> Il arrive juste après celui-ci. Cliquez sur « Transférer », mettez les adresses de vos parents en copie cachée (Cci), et envoyez."),
    p("<b>2. Le texto.</b> Envoyez-le le même jour. Copiez, collez :"),
    copyBox(sms),
    p("<b>3. Trois jours plus tard,</b> aux parents qui n'ont pas répondu :"),
    copyBox(smsReminder),
    p(`<b>En plus, si vous voulez :</b> une photo pour votre groupe ou votre page Facebook. <a href="${esc(`${i.site}/api/avec/${i.code}/photo`)}" style="color:#5b2a86">Ouvrir la photo</a>. Le texte à mettre avec :`),
    copyBox(photoText),
    p("Gardez les liens tels quels : chacun est différent, et on pourra vous dire lequel marche le mieux."),
    h2("Votre page"),
    p(`Tous ces messages y sont, avec le nombre de filles, votre part et les règles au complet, toujours à jour : <a href="${esc(i.page)}" style="color:#5b2a86">${esc(i.page)}</a>`),
    p("Quel jour pensez-vous envoyer le message à vos parents ? Répondez-nous, on sera prêts à les accueillir."),
    p("Merci de faire grandir le soccer féminin avec nous.<br>L'équipe New Valkyria")
  ]);
  return { welcome, family, sms, smsReminder, photoText, toPartner };
}
