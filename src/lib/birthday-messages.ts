/** Anniversaires des filles (JP, 17 déc. 2026) : un message de bonne fête pré-enregistré et pré-autorisé pour chaque
 *  fille connue de l'académie (inscrite, venue à l'essai, ancienne), envoyé tout seul au parent le matin de sa fête.
 *  But : la motiver, lui souhaiter une belle journée et lui montrer qu'elle fait partie des meilleures.
 *  Règles pures (aucun accès à la base) : qui reçoit quoi, quel jour, quel texte. Jamais d'offre ni de prix. */

export type BirthdayRelation = "membre" | "ancienne" | "essai" | "contact";

export type BirthdayFacts = {
  firstName: string;
  age: number | null;
  relation: BirthdayRelation;
  /** Nom du groupe ou du programme de la saison en cours (« Team Valkyria Avancé »). */
  group?: string | null;
  /** Nombre de saisons ou programmes payés avec nous. */
  seasons?: number;
  /** Pratiques où elle était présente depuis le début de la saison. */
  practices?: number;
  /** Titres de championne du jour. */
  championTitles?: number;
  /** Matchs joués avec le maillot. */
  matches?: number;
  /** Mois de l'essai (« en novembre »), pour une fille venue à l'essai. */
  trialMonth?: string | null;
};

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** Date « AAAA-MM-JJ » d'une valeur de base (Date, ISO ou texte). Une date de naissance invalide = null. */
export function dobOf(value: unknown): string | null {
  if (!value) return null;
  const s = value instanceof Date ? value.toISOString() : String(value);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  // Les dates de la base arrivent à minuit heure de Montréal (04 h ou 05 h UTC) : le jour écrit est le bon.
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/** Âge le jour donné (AAAA-MM-JJ). */
export function ageOn(dob: string, day: string): number {
  const [y, m, d] = dob.split("-").map(Number);
  const [ty, tm, td] = day.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

/** Une date de naissance plausible pour une joueuse de l'académie (3 à 19 ans aujourd'hui). */
export function plausibleDob(dob: string | null, today: string): dob is string {
  if (!dob) return false;
  const age = ageOn(dob, today);
  return age >= 3 && age <= 19;
}

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Sa fête tombe-t-elle ce jour-là ? Une fille née un 29 février est fêtée le 28 les années non bissextiles. */
export function isBirthday(dob: string, day: string): boolean {
  const [, m, d] = dob.split("-").map(Number);
  const [ty, tm, td] = day.split("-").map(Number);
  if (m === 2 && d === 29 && !isLeap(ty)) return tm === 2 && td === 28;
  return m === tm && d === td;
}

/** Prochaine fête à partir du jour donné (le jour même compte). */
export function nextBirthday(dob: string, from: string): string {
  const [, m, d] = dob.split("-").map(Number);
  const [fy] = from.split("-").map(Number);
  for (const y of [fy, fy + 1]) {
    const dd = m === 2 && d === 29 && !isLeap(y) ? 28 : d;
    const iso = `${y}-${String(m).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
    if (iso >= from) return iso;
  }
  return `${fy + 1}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function monthLabel(iso: string | null | undefined): string | null {
  const m = String(iso ?? "").match(/^\d{4}-(\d{2})/);
  return m ? `en ${MONTHS[Number(m[1]) - 1]}` : null;
}

/** Petit nombre stable tiré du nom : deux sœurs ou deux coéquipières n'ont pas le même texte. */
function pick<T>(seed: string, list: T[], salt = 0): T {
  let h = 2166136261 + salt;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return list[Math.abs(h) % list.length];
}

const fois = (n: number) => (n === 1 ? "1 fois" : `${n} fois`);

/** Les phrases tirées de ce qu'on sait d'elle, de la plus forte à la plus simple. */
export function personalLines(f: BirthdayFacts): string[] {
  const out: string[] = [];
  if ((f.championTitles ?? 0) >= 1) {
    out.push(f.championTitles === 1 ? "Tu as déjà été championne du jour avec nous. Ce n'est pas de la chance : c'est ton travail et ton attitude." : `Tu as déjà été championne du jour ${fois(f.championTitles!)} avec nous. Ce n'est pas de la chance : c'est ton travail et ton attitude.`);
  }
  if ((f.practices ?? 0) >= 5) {
    out.push(`Depuis le début de la saison, tu étais là à ${f.practices} séances avec nous, et chacune t'a rendue un peu plus forte.`);
  }
  if ((f.matches ?? 0) >= 1) {
    out.push(f.matches === 1 ? "Tu as déjà joué un match avec le maillot New Valkyria, et ce n'est que le début." : `Tu as déjà joué ${f.matches} matchs avec le maillot New Valkyria, et ce n'est que le début.`);
  }
  if ((f.seasons ?? 0) >= 2) {
    out.push(`C'est ta ${f.seasons}e saison avec nous : on est fiers du chemin que tu fais.`);
  }
  if (out.length < 2 && f.group) {
    out.push(`Avec tes coéquipières de ${f.group}, tu fais partie d'un groupe de filles qui travaillent fort et qui s'entraident.`);
  }
  return out;
}

/** Le message à la fille (tutoiement), en paragraphes séparés par une ligne vide. */
export function buildBirthdayMessage(key: string, f: BirthdayFacts): { subject: string; body: string; personalized: boolean } {
  const name = f.firstName.trim();
  const ageText = f.age ? `${f.age} ans` : null;
  const opening = pick(key, [
    ageText ? `Joyeux anniversaire, ${name} ! ${ageText} aujourd'hui, ça se fête.` : `Joyeux anniversaire, ${name} ! Aujourd'hui, c'est ta journée.`,
    ageText ? `${name}, toute l'équipe New Valkyria te souhaite un très joyeux anniversaire ! ${ageText}, déjà !` : `${name}, toute l'équipe New Valkyria te souhaite un très joyeux anniversaire !`,
    ageText ? `Bonne fête, ${name} ! ${ageText} : une nouvelle année commence, et elle va être belle.` : `Bonne fête, ${name} ! Une nouvelle année commence, et elle va être belle.`
  ]);

  const paragraphs: string[] = [opening];
  let personalized = false;

  if (f.relation === "membre" || f.relation === "ancienne") {
    const lines = f.relation === "membre" ? personalLines(f).slice(0, 2) : [];
    if (lines.length) {
      personalized = true;
      paragraphs.push(lines.join(" "));
    }
    if (f.relation === "ancienne") {
      paragraphs.push("Tu fais toujours un peu partie de la famille Valkyria, et on pense à toi aujourd'hui.");
    }
    paragraphs.push(
      pick(key, [
        "N'oublie jamais qui tu es : une Valkyrie. Courageuse, travaillante, qui se relève quand c'est difficile et qui se tient avec ses coéquipières. Tu fais partie des meilleures.",
        "Tu fais partie des meilleures : des filles qui osent, qui travaillent fort et qui n'abandonnent jamais. Continue de croire en toi, on y croit à fond.",
        "Le soccer, comme la vie, récompense celles qui osent. Toi, tu oses, tu travailles et tu progresses. C'est ça, être une vraie Valkyrie."
      ], 1)
    );
    paragraphs.push(
      f.relation === "membre"
        ? pick(key, ["Passe une magnifique journée, profite de chaque moment. On a hâte de te voir sur le terrain !", "Profite à fond de ta journée, tu le mérites. À très bientôt sur le terrain !"], 2)
        : "Continue de jouer, de t'amuser et de croire en toi. Passe une magnifique journée !"
    );
  } else if (f.relation === "essai") {
    personalized = Boolean(f.trialMonth);
    paragraphs.push(
      `On se souvient que tu es venue essayer une pratique avec nous${f.trialMonth ? ` ${f.trialMonth}` : ""}. Oser venir jouer avec un nouveau groupe, c'est exactement le courage d'une Valkyrie.`
    );
    paragraphs.push("Continue de jouer, de t'amuser et de croire en toi : tu as tout ce qu'il faut pour aller loin. Passe une magnifique journée !");
  } else {
    paragraphs.push("Toute l'équipe New Valkyria pense à toi aujourd'hui. Continue de jouer, de t'amuser et de croire en toi : tu as tout ce qu'il faut pour aller loin.");
    paragraphs.push("Passe une magnifique journée !");
  }

  return { subject: `Joyeux anniversaire, ${name} !`, body: paragraphs.join("\n\n"), personalized };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Le courriel au parent : une phrase pour lui, puis le mot à lire ou à montrer à sa fille. Aucune signature
 *  (celle d'Annie est ajoutée à l'envoi), aucun lien, aucune offre. */
export function birthdayEmail(input: { parentName?: string | null; firstName: string; age: number | null; body: string }): { html: string; text: string } {
  const parentFirst = String(input.parentName ?? "").trim().split(/\s+/)[0] || "";
  const hello = parentFirst ? `Bonjour ${parentFirst},` : "Bonjour,";
  const intro = input.age
    ? `Aujourd'hui, ${input.firstName} fête ses ${input.age} ans ! Voici un petit mot de toute l'équipe New Valkyria, à lui lire ou à lui montrer :`
    : `Aujourd'hui, c'est la fête de ${input.firstName} ! Voici un petit mot de toute l'équipe New Valkyria, à lui lire ou à lui montrer :`;
  const paras = input.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const html =
    `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1d1730;line-height:1.6;max-width:620px">` +
    `<p>${esc(hello)}</p><p>${esc(intro)}</p>` +
    `<div style="background:#f4eefa;border-left:4px solid #5b2a86;border-radius:10px;padding:16px 20px;margin:16px 0">` +
    paras.map((p, i) => `<p style="margin:${i ? "12px" : "0"} 0 0;${i === 0 ? "font-size:17px;font-weight:bold;color:#5b2a86" : ""}">${esc(p)}</p>`).join("") +
    `</div><p>L'équipe New Valkyria</p></div>`;
  const text = `${hello}\n\n${intro}\n\n${paras.join("\n\n")}\n\nL'équipe New Valkyria`;
  return { html, text };
}
