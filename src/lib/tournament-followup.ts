/** Suivi des tournois et compétitions (JP, 30 nov. 2026) : règles pures. Le suivi vit avec le tournoi
 *  (`presentation.tournament.followup`). Deux façons : on y participe, ou on l'organise et on vend des places
 *  à d'autres clubs (comme la vente de matchs). */

export type TournamentMode = "participe" | "organise";
export const MODES: { key: TournamentMode; label: string }[] = [
  { key: "participe", label: "On y participe" },
  { key: "organise", label: "On l'organise et on vend des places" }
];

export interface FollowupStep {
  key: string;
  label: string;
  hint: string;
}

export const FOLLOWUP_STEPS: Record<TournamentMode, FollowupStep[]> = {
  participe: [
    { key: "decision", label: "Décision prise : on y va", hint: "Assez de filles disponibles, dates bonnes, coût par famille correct." },
    { key: "inscription", label: "Équipe inscrite chez l'organisateur", hint: "Note le nom de l'équipe, la catégorie et la date limite d'inscription." },
    { key: "paiement", label: "Inscription payée à l'organisateur", hint: "Note le montant et la date." },
    { key: "confirmation", label: "Place confirmée par l'organisateur", hint: "Courriel de confirmation reçu." },
    { key: "familles", label: "Familles : toutes les places payées", hint: "Le go envoie à chaque famille son lien de paiement." },
    { key: "educateurs", label: "Éducateurs confirmés", hint: "Qui part, transport et hébergement compris." },
    { key: "hebergement", label: "Hôtel et transport annoncés aux familles", hint: "Hôtel suggéré, covoiturage ou autobus." },
    { key: "mcs", label: "Dans MonClubSportif, seulement les filles qui y vont", hint: "Une fille pas assignée ne voit pas le tournoi dans son espace." },
    { key: "infos", label: "Horaire des matchs et consignes envoyés", hint: "Heures, terrain, uniforme, quoi apporter." },
    { key: "resultats", label: "Résultats, photos et leçons notés", hint: "Scores, ce qui a marché, est-ce qu'on y retourne." }
  ],
  organise: [
    { key: "decision", label: "Décision prise : dates, catégories, format", hint: "Années, nombre d'équipes, durée des matchs." },
    { key: "terrain", label: "Terrain réservé et confirmé", hint: "Note le lieu et le coût." },
    { key: "prix", label: "Prix par équipe et seuil de rentabilité fixés", hint: "Le calculateur de lancement donne le nombre d'équipes minimum." },
    { key: "offre", label: "Invitation envoyée aux clubs", hint: "Commencer par les clubs du carnet des clubs (Vente de matchs)." },
    { key: "equipes", label: "Assez d'équipes inscrites", hint: "Note combien, et lesquelles." },
    { key: "encaisse", label: "Toutes les équipes ont payé", hint: "Pas payé = pas dans l'horaire." },
    { key: "arbitres", label: "Arbitres réservés", hint: "Onglet Arbitres et bilan." },
    { key: "horaire", label: "Horaire envoyé aux clubs et aux familles", hint: "Matchs, terrains, règlements." },
    { key: "equipe", label: "Équipe du jour et matériel prêts", hint: "Accueil, table, médailles, premiers soins." },
    { key: "resultats", label: "Résultats et bilan financier notés", hint: "Encaissé, dépensé, est-ce qu'on recommence." }
  ]
};

export interface StepState {
  at: string;
  by: string;
}
export interface Followup {
  mode: TournamentMode;
  done: Record<string, StepState>;
  notes: Record<string, string>;
}

export function readFollowup(presentation: unknown): Followup {
  const t = ((presentation as any)?.tournament ?? {}) as Record<string, any>;
  const f = (t.followup ?? {}) as Record<string, any>;
  const done: Record<string, StepState> = {};
  for (const [k, v] of Object.entries((f.done ?? {}) as Record<string, any>)) if (v?.at) done[k] = { at: String(v.at), by: String(v.by ?? "JP") };
  const notes: Record<string, string> = {};
  for (const [k, v] of Object.entries((f.notes ?? {}) as Record<string, any>)) if (typeof v === "string" && v.trim()) notes[k] = v.trim();
  return { mode: f.mode === "organise" ? "organise" : "participe", done, notes };
}

export function followupProgress(f: Followup): { done: number; total: number; next: FollowupStep | null } {
  const steps = FOLLOWUP_STEPS[f.mode];
  return { done: steps.filter((s) => f.done[s.key]).length, total: steps.length, next: steps.find((s) => !f.done[s.key]) ?? null };
}

/* ── Le sondage : qui a dit quoi, date par date ────────────────────────────── */

export interface SurveyAnswer {
  player: string;
  /** Équipe de matchs de la fille dans MonClubSportif (« Équipe 2015 AV »), ou null. */
  team: string | null;
  parentName: string;
  stance: "oui" | "peut-etre" | "non" | null;
  dates: string[];
  comment: string | null;
}

export interface DateInterest {
  option: string;
  name: string;
  when: string;
  dates: string[];
  teams: { team: string; yes: SurveyAnswer[]; maybe: SurveyAnswer[] }[];
}

const MONTHS: Record<string, number> = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** « Youth World Cup : 3 et 4 juillet 2027 » → nom, texte de la date et dates AAAA-MM-JJ. */
export function parseOption(option: string): { name: string; when: string; dates: string[] } {
  const i = option.indexOf(" : ");
  const name = (i > 0 ? option.slice(0, i) : option).trim();
  const rest = i > 0 ? option.slice(i + 3) : "";
  const m = plain(rest).match(/(\d{1,2})(?:\s+(?:et|au)\s+(\d{1,2}))?\s+([a-z]+)\s+(20\d\d)/);
  const month = m ? MONTHS[m[3]] : undefined;
  const iso = (d: string) => `${m![4]}-${String(month).padStart(2, "0")}-${d.padStart(2, "0")}`;
  return { name, when: rest.replace(/\s*\(.*\)\s*$/, "").trim(), dates: m && month ? [m[1], m[2]].filter(Boolean).map((d) => iso(d)) : [] };
}

export const stanceOf = (v: unknown): SurveyAnswer["stance"] => {
  const t = plain(String(v ?? ""));
  return /^oui/.test(t) ? "oui" : /^peut/.test(t) ? "peut-etre" : /^non/.test(t) ? "non" : null;
};

/** Par date : les oui et les peut-être de chaque équipe (une famille qui a dit « Non » ne compte jamais, même avec des dates cochées). */
export function interestByDate(options: string[], answers: SurveyAnswer[]): DateInterest[] {
  return options.map((option) => {
    const list = answers.filter((a) => a.dates.includes(option) && (a.stance === "oui" || a.stance === "peut-etre"));
    const order = (t: string) => (/\bAV\b/.test(t) ? 0 : /\bINT\b/.test(t) ? 1 : 2);
    const teams = [...new Set(list.map((a) => a.team ?? "Autres"))].sort((a, b) => order(a) - order(b) || a.localeCompare(b, "fr"));
    return { option, ...parseOption(option), teams: teams.map((team) => ({ team, yes: list.filter((a) => (a.team ?? "Autres") === team && a.stance === "oui"), maybe: list.filter((a) => (a.team ?? "Autres") === team && a.stance === "peut-etre") })) };
  });
}
