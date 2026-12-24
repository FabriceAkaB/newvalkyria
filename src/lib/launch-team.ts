/** L'équipe d'une saison (JP, 23 déc. 2026) : comment on garde les coachs, comment on en trouve, combien de formations et
 *  d'évaluations, et quand. Règles pures ; ce que ça coûte entre dans le résultat de la saison. */

export interface TeamIdea {
  id: string;
  label: string;
  /** null = pas encore chiffré ; 0 = ne coûte rien. */
  cents: number | null;
  /** Retenue par JP : seule une idée retenue compte. */
  on: boolean;
}
export interface TeamSession {
  id: string;
  label: string;
  on: string | null;
  /** Heures payées à chaque coach. */
  hours: number;
  /** Formateur, salle, matériel. */
  cents: number | null;
}
export interface TeamPlan {
  keep: TeamIdea[];
  recruit: TeamIdea[];
  trainings: TeamSession[];
  evaluations: TeamSession[];
  /** Rapport et analyse après chaque pratique, payés à leur propre taux, moins cher que le terrain (JP, 23 déc. 2026). */
  analysis: { hourlyCents: number | null; hours: number; coaches: number };
  /** Coach → date d'arrivée dans l'équipe de la saison. */
  arrivals: Record<string, string>;
}

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const shift = (iso: string | null, days: number) => (iso ? new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10) : null);

/** Le point de départ : aucune idée n'est retenue à la place de JP ; les dates suivent le début et la fin de la saison. */
export function defaultTeam(startsOn: string | null, endsOn: string | null): TeamPlan {
  const middle = startsOn && endsOn ? shift(startsOn, Math.round((Date.parse(endsOn) - Date.parse(startsOn)) / 86_400_000 / 2)) : null;
  const idea = (id: string, label: string, cents: number | null): TeamIdea => ({ id, label, cents, on: false });
  const session = (id: string, label: string, on: string | null, hours: number, cents: number | null = 0): TeamSession => ({ id, label, on, hours, cents });
  return {
    keep: [
      idea("rencontre", "Un café de 10 minutes avec chaque coach chaque mois : ce qui va, ce qui bloque", 0),
      idea("choix", "Celles qui reviennent choisissent leurs plages en premier", 0),
      idea("progression", "Un plan écrit pour chaque coach : assistante, principale, responsable d'une ville, avec le taux de chaque marche", 0),
      idea("merci", "Le message d'un parent content lu à la coach concernée, chaque semaine", 0),
      idea("souper", "Un souper d'équipe au début et à la fin de la saison", null),
      idea("retour", "Une prime versée à la première pratique de la saison suivante", null),
      idea("diplome", "Un diplôme d'entraîneur payé à celles qui s'engagent pour deux saisons", null)
    ],
    recruit: [
      idea("pros", "Deux joueuses professionnelles comme coachs, avec un petit contrat (JP, 23 déc. 2026)", null),
      idea("reserve", "Une réserve de 3 remplaçantes déjà rencontrées, prêtes à venir", 0),
      idea("joueuses", "Écrire aux équipes féminines des cégeps et universités", 0),
      idea("video", "Une courte vidéo de l'équipe : « viens coacher des filles qui veulent progresser »", 0),
      idea("grandes", "Nos joueuses de 15 à 17 ans comme aides, puis comme coachs", 0),
      idea("essai", "Une pratique d'essai payée avant d'embaucher", null),
      idea("reference", "Une prime à la coach qui en amène une autre, versée après 2 mois", null)
    ],
    trainings: [
      session("methode", "La méthode, les exercices et le portail", shift(startsOn, -14), 3),
      session("securite", "Sécurité, blessures et parents", shift(startsOn, -7), 2),
      session("ajuster", "Mi-saison : ce qu'on garde, ce qu'on change", middle, 2)
    ],
    evaluations: [
      session("depart", "Observation sur le terrain, puis 10 minutes de retour", shift(startsOn, 14), 0),
      session("milieu", "Évaluation de mi-saison, avec les réponses des filles et des parents", middle, 0.5),
      session("fin", "Bilan de fin de saison et place pour la suivante", shift(endsOn, -7), 0.5)
    ],
    analysis: { hourlyCents: null, hours: 1, coaches: 1 },
    arrivals: {}
  };
}

export function normalizeTeam(raw: unknown, fallback: TeamPlan): TeamPlan {
  if (!raw || typeof raw !== "object") return fallback;
  const r = raw as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object").slice(0, 40) : null) as Record<string, unknown>[] | null;
  const cents = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), 100_000_000) : null);
  const base = (x: Record<string, unknown>, i: number) => ({ id: typeof x.id === "string" && x.id ? x.id.slice(0, 40) : `l${i}`, label: typeof x.label === "string" ? x.label.slice(0, 200) : "", cents: cents(x.cents) });
  const ideas = (v: unknown, d: TeamIdea[]) => list(v)?.map((x, i) => ({ ...base(x, i), on: x.on === true })) ?? d;
  const sessions = (v: unknown, d: TeamSession[]) =>
    list(v)?.map((x, i) => ({ ...base(x, i), on: isDate(x.on) ? x.on : null, hours: typeof x.hours === "number" && Number.isFinite(x.hours) ? Math.min(40, Math.max(0, x.hours)) : 0 })) ?? d;
  const a = (r.analysis && typeof r.analysis === "object" ? r.analysis : {}) as Record<string, unknown>;
  const num = (v: unknown, max: number, d: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(max, v) : d);
  const analysis = { hourlyCents: cents(a.hourlyCents), hours: num(a.hours, 10, fallback.analysis.hours), coaches: Math.round(num(a.coaches, 20, fallback.analysis.coaches)) };
  const arrivals = Object.fromEntries(Object.entries((r.arrivals && typeof r.arrivals === "object" ? r.arrivals : {}) as Record<string, unknown>).filter((x): x is [string, string] => isDate(x[1])).slice(0, 60).map(([k, v]) => [k.slice(0, 80), v]));
  return { keep: ideas(r.keep, fallback.keep), recruit: ideas(r.recruit, fallback.recruit), trainings: sessions(r.trainings, fallback.trainings), evaluations: sessions(r.evaluations, fallback.evaluations), analysis, arrivals };
}

export interface TeamMoney {
  /** Heures de formation et d'évaluation payées à toute l'équipe. */
  hours: number;
  hoursCents: number;
  otherCents: number;
  /** Heures d'analyse de toutes les pratiques ; 0 $ tant que leur taux n'est pas choisi. */
  analysisHours: number;
  analysisCents: number;
  cents: number;
  missing: string[];
}

/** `hourlyCents` = taux moyen de l'équipe, tiré des fiches des programmes ; `practices` = pratiques données dans la saison, sans les camps. */
export function teamMoney(p: TeamPlan, coaches: number, hourlyCents: number, practices = 0): TeamMoney {
  const sessions = [...p.trainings, ...p.evaluations];
  const ideas = [...p.keep, ...p.recruit].filter((x) => x.on);
  const hours = sessions.reduce((s, x) => s + x.hours, 0) * coaches;
  const hoursCents = Math.round(hours * hourlyCents);
  const otherCents = [...sessions, ...ideas].reduce((s, x) => s + (x.cents ?? 0), 0);
  const analysisHours = practices * p.analysis.hours * p.analysis.coaches;
  const analysisCents = Math.round(analysisHours * (p.analysis.hourlyCents ?? 0));
  return { hours, hoursCents, otherCents, analysisHours, analysisCents, cents: hoursCents + otherCents + analysisCents, missing: [...(analysisHours && p.analysis.hourlyCents === null ? ["Taux de l'heure d'analyse"] : []), ...[...sessions, ...ideas].filter((x) => x.cents === null).map((x) => x.label)] };
}

/** Ce qui manque pour valider l'équipe : une date partout, et une façon de garder et de trouver des coachs. */
export function teamGaps(p: TeamPlan): string[] {
  return [
    ...(p.keep.some((x) => x.on) ? [] : ["une façon de garder tes coachs"]),
    ...(p.recruit.some((x) => x.on) ? [] : ["une façon d'en trouver"]),
    ...(p.trainings.length ? [] : ["une formation"]),
    ...(p.evaluations.length ? [] : ["une évaluation"]),
    ...([...p.trainings, ...p.evaluations].some((x) => !x.on) ? ["la date de chaque formation et évaluation"] : [])
  ];
}
