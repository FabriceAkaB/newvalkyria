import {
  GAP_LABEL,
  joinWords,
  VERDICT_LABEL,
  dollars,
  fundingExpected,
  gapsSentence,
  shortDate,
  type GapKey,
  type LaunchInputs,
  type LaunchResults,
  type PlanWho
} from "@/lib/launch-calculator";
import { JP_HOUR_TARGET_CENTS } from "@/lib/project-pipeline";

/** Lancer un projet (JP, 4 déc. 2026 : « nécessaire avant le lancement de n'importe quel projet, clair et concret,
 *  structuré ») : règles pures de la fiche du projet. Les 8 étapes de la fiche et ce qui manque à chacune, le plan de
 *  lancement daté (qui fait quoi, et quand), l'étape où en est chaque projet, la prochaine chose à faire, et les
 *  4 voyants de la réponse « bonne idée ? ». Aucun accès à la base : la page, la route et les tests l'utilisent tels quels. */

export interface PlanScenario {
  id: string;
  name: string;
  inputs: LaunchInputs;
  results: LaunchResults;
  checks: Record<string, boolean>;
  projectKey: string | null;
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// ── Les 8 étapes de la fiche ──────────────────────────────────────

export type FicheStepKey = "idee" | "quand" | "recoit" | "coute" | "paie" | "prix" | "familles" | "decider";

export interface FicheStep {
  n: number;
  key: FicheStepKey;
  title: string;
  /** Ancre de la carte dans la fiche (« lc-horaire » gardée : des liens y mènent déjà). */
  anchor: string;
  done: boolean;
  /** Ce qu'il reste à faire pour finir l'étape (null = finie). */
  todo: string | null;
}

export const FICHE_STEPS: { key: FicheStepKey; title: string; anchor: string }[] = [
  { key: "idee", title: "L'idée", anchor: "lc-idee" },
  { key: "quand", title: "Quand et où", anchor: "lc-horaire" },
  { key: "recoit", title: "Ce que la famille reçoit", anchor: "lc-inclus" },
  { key: "coute", title: "Ce que ça coûte", anchor: "lc-couts" },
  { key: "paie", title: "Qui d'autre paie ?", anchor: "lc-financement" },
  { key: "prix", title: "Prix et verdict", anchor: "lc-prix" },
  { key: "familles", title: "Les familles en veulent ?", anchor: "lc-familles" },
  { key: "decider", title: "Décider et préparer", anchor: "lc-decider" }
];

const COST_GAPS: GapKey[] = ["field", "coaches", "insurance", "marketing"];

export function ficheSteps(s: Pick<PlanScenario, "name" | "inputs" | "results" | "projectKey">): FicheStep[] {
  const i = s.inputs;
  const r = s.results;
  const todo: Record<FicheStepKey, string | null> = {
    idee: !s.name.trim() ? "Donne un nom au projet" : !i.pitch ? "Écris la promesse en une phrase" : !i.audience ? "Dis pour qui (âges, niveau)" : null,
    quand: !i.startDate
      ? "Fixe la date de début"
      : !i.endDate
        ? "Fixe la date de fin (la même pour une seule journée)"
        : i.endDate < i.startDate
          ? "La date de fin est avant la date de début"
          : !i.location
            ? "Choisis le lieu"
            : null,
    recoit: !i.includedItems.some((it) => it.optionPriceCents === null)
      ? "Dis ce qui est inclus pour les familles"
      : r.unpricedItems > 0
        ? `Chiffre ${r.unpricedItems} article${r.unpricedItems > 1 ? "s" : ""}`
        : null,
    coute: (() => {
      const g = r.gaps.filter((k) => COST_GAPS.includes(k));
      return g.length ? `Entre ${joinWords(g.map((k) => GAP_LABEL[k]))} (ou confirme 0 $)` : null;
    })(),
    paie: (() => {
      if (!i.fundingLines.length) return i.fundingNone ? null : "Dis si quelqu'un d'autre paie (ou « personne »)";
      const unnamed = i.fundingLines.find((f) => !f.name);
      if (unnamed) return "Nomme chaque organisme";
      const noDate = i.fundingLines.find((f) => f.status === "a_demander" && !f.deadline);
      return noDate ? `Trouve la date limite : ${noDate.name}` : null;
    })(),
    prix: !r.ready ? (r.missing === "costs" ? "Entre au moins un coût" : "Entre le prix et les places") : !(i.jpHours > 0) ? "Entre tes heures sur ce projet" : null,
    familles: s.projectKey || i.presales !== null ? null : "Relie la fiche au sondage, ou note les inscrites à ce jour",
    decider: i.decision ? null : "Décide : on y va, plus tard, ou on laisse tomber"
  };
  return FICHE_STEPS.map((st, k) => ({ n: k + 1, key: st.key, title: st.title, anchor: st.anchor, done: todo[st.key] === null, todo: todo[st.key] }));
}

// ── Plan de lancement ────────────────────────────────────────────

/** Étapes du plan (hors financement) : le délai avant le début, qui le fait par défaut, et la condition du responsable
 *  financier qu'elle coche (`checks`). Dates par défaut (critique du 4 déc. 2026) : lieu 4 mois avant (P5.5.04),
 *  vente le 15 janvier pour un projet d'été (la grille d'offres vend de janvier à mai), sinon 2 mois avant. */
export const PLAN_STEPS: { key: string; label: string; hint: string; who: PlanWho; daysBefore: number | "vente" | "page" }[] = [
  { key: "lieu", label: "Réserver le lieu et les heures", hint: "Contrat ou confirmation écrite du gymnase ou du terrain.", who: "JP", daysBefore: 120 },
  { key: "educateurs", label: "Confirmer les éducateurs (au moins 2 par groupe)", hint: "Règle de deux : jamais un adulte seul avec une mineure. Premiers soins et antécédents à jour.", who: "JP", daysBefore: 60 },
  { key: "taxes", label: "Valider les taxes avec le comptable", hint: "TPS/TVQ facturée ou exonérée pour ce projet.", who: "JP", daysBefore: 60 },
  { key: "assurance", label: "Confirmer l'assurance", hint: "Demander à l'assureur si le camp, le voyage ou le tournoi est couvert.", who: "JP", daysBefore: 45 },
  { key: "page", label: "Page d'inscription et paiement prêts", hint: "Programme créé dans l'admin, prix et places, lien de paiement testé.", who: "JP", daysBefore: "page" },
  { key: "vente", label: "Ouvrir la vente (les familles intéressées d'abord)", hint: "Écrire d'abord aux familles qui ont dit « Oui » au sondage, avec un prix hâtif, puis aux autres.", who: "Christine", daysBefore: "vente" },
  { key: "preventes", label: "Vérifier les préventes", hint: "Sous le nombre pour ne rien perdre : reporter, fusionner ou annuler. Au-dessus : confirmer éducateurs et matériel.", who: "JP", daysBefore: 14 }
];

/** Jour d'ouverture de la vente : le 15 janvier pour un projet qui commence en été, sinon 60 jours avant le début. */
export function saleOpenDate(start: string): string {
  const month = Number(start.slice(5, 7));
  const twoMonths = addDays(start, -60);
  if (month >= 6 && month <= 8) {
    const jan15 = `${start.slice(0, 4)}-01-15`;
    return jan15 < twoMonths ? jan15 : twoMonths;
  }
  return twoMonths;
}

export interface PlanStep {
  /** « lieu », « vente »… ou « financement:<ligne> ». */
  key: string;
  label: string;
  hint: string;
  /** Échéance (AAAA-MM-JJ), jamais ramenée à aujourd'hui : une étape en retard le reste. null = date de début à fixer. */
  due: string | null;
  who: PlanWho;
  done: boolean;
  /** Repère de la tâche (team_tasks.ref). */
  ref: string;
  funding: boolean;
}

export const planRef = (scenarioId: string, key: string) =>
  key.startsWith("financement:") ? `financement:${scenarioId}:${key.slice("financement:".length)}` : `lancement:${scenarioId}:${key}`;

/** Le plan de lancement d'un projet : les demandes de financement, puis les étapes datées d'après la date de début. */
export function launchPlan(s: Pick<PlanScenario, "id" | "inputs" | "checks">): PlanStep[] {
  const i = s.inputs;
  const start = i.startDate;
  const out: PlanStep[] = [];
  for (const f of i.fundingLines) {
    if (!fundingExpected(f.status) && f.status !== "accorde" && f.status !== "recu") continue;
    const key = `financement:${f.id}`;
    const name = f.name || "financement";
    out.push({
      key,
      label: f.deadline || f.status !== "a_demander" ? `Envoyer la demande : ${name}` : `Trouver la date limite : ${name}`,
      hint: f.deadline ? `Date limite le ${shortDate(f.deadline)} : envoyer 2 semaines avant.` : "Sans date limite, la demande risque de passer : la noter dans l'étape « Qui d'autre paie ? ».",
      due: f.deadline ? addDays(f.deadline, -14) : null,
      who: i.planWho[key] ?? "JP",
      done: f.status !== "a_demander",
      ref: planRef(s.id, key),
      funding: true
    });
  }
  const sale = start ? saleOpenDate(start) : null;
  for (const st of PLAN_STEPS) {
    const due = !start ? null : st.daysBefore === "vente" ? sale : st.daysBefore === "page" ? addDays(sale as string, -7) : addDays(start, -st.daysBefore);
    out.push({ key: st.key, label: st.label, hint: st.hint, due, who: i.planWho[st.key] ?? st.who, done: !!s.checks[st.key], ref: planRef(s.id, st.key), funding: false });
  }
  return out.sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
}

/** Clés de `checks` qu'on peut cocher dans le plan. */
export const PLAN_CHECK_KEYS = PLAN_STEPS.map((s) => s.key);

// ── Où en est le projet ──────────────────────────────────────────

export type ProjectStage = "a-completer" | "a-decider" | "lance" | "en-cours" | "bilan" | "termine" | "reporte" | "ecarte";

export const STAGES: { key: ProjectStage; label: string; hint: string }[] = [
  { key: "a-completer", label: "À compléter", hint: "Il manque des chiffres : le verdict n'est pas encore fiable." },
  { key: "a-decider", label: "À décider", hint: "Tout est chiffré : on y va, plus tard, ou on laisse tomber ?" },
  { key: "lance", label: "Lancés", hint: "On y va : le plan de lancement est dans les tâches." },
  { key: "en-cours", label: "En cours", hint: "Le projet a commencé." },
  { key: "bilan", label: "Bilan à faire", hint: "Le projet est fini : comparer au prévu et noter la leçon." },
  { key: "termine", label: "Terminés", hint: "Bilan fait." },
  { key: "reporte", label: "Reportés", hint: "Plus tard : on y reviendra." },
  { key: "ecarte", label: "Écartés", hint: "On a laissé tomber, avec la raison." }
];
export const stageLabel = (k: ProjectStage) => STAGES.find((s) => s.key === k)?.label ?? k;

/** La dernière journée du projet : la date de fin si elle est bonne, sinon une estimation (semaines du camp, ou séances
 *  réparties sur les jours choisis), pour qu'un projet sans date de fin ne passe pas au bilan le lendemain du début. */
export function estimatedEnd(i: Pick<LaunchInputs, "startDate" | "endDate" | "format" | "weeks" | "sessions" | "days">): string | null {
  if (!i.startDate) return null;
  if (i.endDate && i.endDate >= i.startDate) return i.endDate;
  const weeks = i.format === "camp" ? Math.max(1, i.weeks) : Math.max(1, Math.ceil(Math.max(1, i.sessions) / Math.max(1, i.days.length)));
  return addDays(i.startDate, weeks * 7 - 1);
}

export function projectStage(s: Pick<PlanScenario, "inputs" | "results">, today: string): ProjectStage {
  const i = s.inputs;
  const d = i.decision?.status;
  if (d === "annule") return "ecarte";
  if (d === "reporte") return "reporte";
  if (d === "go") {
    if (!i.startDate || today < i.startDate) return "lance";
    const end = estimatedEnd(i);
    if (end && today <= end) return "en-cours";
    return i.actuals ? "termine" : "bilan";
  }
  return !s.results.ready || s.results.provisional ? "a-completer" : "a-decider";
}


export interface NextAction {
  label: string;
  due: string | null;
  who: PlanWho;
  /** Ancre de la fiche où le faire. */
  anchor: string;
}

/** La prochaine chose à faire pour ce projet (null = rien : terminé ou écarté). */
export function nextAction(s: PlanScenario, today: string): NextAction | null {
  const stage = projectStage(s, today);
  if (stage === "ecarte" || stage === "termine" || stage === "reporte") return null;
  if (stage === "bilan") return { label: "Faire le bilan : inscrites, revenus, coûts réels et la leçon", due: addDays(estimatedEnd(s.inputs) ?? today, 7), who: "JP", anchor: "lc-decider" };
  const plan = launchPlan(s);
  // Une demande de financement à envoyer passe avant tout : sa date limite ne bouge pas.
  const funding = plan.find((p) => p.funding && !p.done);
  if (funding && (stage === "lance" || stage === "en-cours" || (funding.due !== null && funding.due <= addDays(today, 30)) || funding.due === null)) {
    return { label: funding.label, due: funding.due, who: funding.who, anchor: "lc-financement" };
  }
  if (stage === "lance" || stage === "en-cours") {
    const step = plan.find((p) => !p.done);
    return step ? { label: step.label, due: step.due, who: step.who, anchor: "lc-decider" } : null;
  }
  const missing = ficheSteps(s).find((st) => !st.done && st.key !== "decider");
  if (stage === "a-completer" && missing?.todo) return { label: missing.todo, due: null, who: "JP", anchor: FICHE_STEPS.find((f) => f.key === missing.key)?.anchor ?? "lc-idee" };
  const lieu = plan.find((p) => p.key === "lieu");
  return { label: "Décider : on y va, plus tard, ou on laisse tomber", due: lieu?.due ?? null, who: "JP", anchor: "lc-decider" };
}

// ── La réponse : bonne idée ? ────────────────────────────────────

export type SignalTone = "good" | "warn" | "bad" | "unknown";
export interface Signal {
  key: "rentable" | "familles" | "heure" | "financement";
  label: string;
  tone: SignalTone;
  detail: string;
}

/** Les 4 voyants de la réponse. `probable` = inscrites probables d'après le sondage (null = pas relié). */
export function answerSignals(s: Pick<PlanScenario, "inputs" | "results">, probable: number | null, demand: { sure: number; probable: number } | null = null): Signal[] {
  const i = s.inputs;
  const r = s.results;
  const out: Signal[] = [];

  if (!r.ready) out.push({ key: "rentable", label: "Rentable à 70 %", tone: "unknown", detail: r.missing === "costs" ? "Entre au moins un coût." : "Entre le prix et les places." });
  else {
    const tone: SignalTone = r.verdict === "go" ? "good" : r.verdict === "risque" ? "warn" : "bad";
    const margin = r.margin70 === null ? "" : ` (${Math.round(r.margin70 * 100)} % de marge)`;
    out.push({ key: "rentable", label: "Rentable à 70 %", tone, detail: `${VERDICT_LABEL[r.verdict]}${margin}${r.provisional ? ` · provisoire : ${gapsSentence(r.gaps)}` : ""}` });
  }

  const need = r.ready ? r.breakEvenCount : null;
  const have = i.presales ?? probable;
  const haveWord = i.presales !== null ? "inscrites à ce jour" : "probables d'après le sondage";
  if (need === null || have === null) {
    out.push({ key: "familles", label: "Les familles en veulent", tone: "unknown", detail: have === null ? "Relie la fiche au sondage ou note les inscrites à ce jour." : "Le nombre nécessaire viendra avec le verdict." });
  } else if (i.presales === null && demand) {
    // Filles rangées par les sondages (JP, 16 déc. 2026) : les sûres sont des places déjà vendues d'avance.
    const tone: SignalTone = demand.sure >= need ? "good" : have >= need ? "warn" : "bad";
    out.push({
      key: "familles",
      label: "Les familles en veulent",
      tone,
      detail: `${demand.sure} place${demand.sure > 1 ? "s" : ""} déjà promise${demand.sure > 1 ? "s" : ""} et ${demand.probable} probable${demand.probable > 1 ? "s" : ""} (${have} à compter) pour ${need} nécessaires (ne rien perdre)`
    });
  } else {
    const tone: SignalTone = have >= need ? "good" : have * 2 >= need ? "warn" : "bad";
    out.push({ key: "familles", label: "Les familles en veulent", tone, detail: `${have} ${haveWord} pour ${need} nécessaires (ne rien perdre)` });
  }

  if (!(i.jpHours > 0) || !r.ready) out.push({ key: "heure", label: `Ton heure vaut ${dollars(JP_HOUR_TARGET_CENTS)} ou plus`, tone: "unknown", detail: i.jpHours > 0 ? "Le calcul viendra avec le verdict." : "Entre tes heures sur ce projet." });
  else {
    const perHour = Math.round(r.profit70Cents / i.jpHours);
    const tone: SignalTone = perHour >= JP_HOUR_TARGET_CENTS ? "good" : perHour > 0 ? "warn" : "bad";
    out.push({ key: "heure", label: `Ton heure vaut ${dollars(JP_HOUR_TARGET_CENTS)} ou plus`, tone, detail: `${dollars(perHour)} par heure à 70 % (${Math.round(i.jpHours)} h de ton temps)` });
  }

  if (!i.fundingLines.length) {
    out.push({ key: "financement", label: "Financement sûr", tone: i.fundingNone ? "good" : "unknown", detail: i.fundingNone ? "Tout vient des familles." : "Dis si quelqu'un d'autre paie, ou « personne »." });
  } else if (i.fundingLines.some((f) => fundingExpected(f.status))) {
    // Le statut décide, pas le montant : une demande pas encore chiffrée reste une demande en attente.
    const ifF = r.ifFunded ? ` : ${VERDICT_LABEL[r.ifFunded.verdict]} si c'est confirmé` : "";
    const what = r.fundingExpectedCents > 0 ? `${dollars(r.fundingExpectedCents)} pas encore confirmés` : "Demande pas encore confirmée (montant à préciser)";
    out.push({ key: "financement", label: "Financement sûr", tone: "warn", detail: `${what}${ifF}` });
  } else {
    const ok = r.grantCents + r.fundingPerSignupCents > 0 || r.fixedLines.some((l) => l.coveredBy);
    const allRefused = i.fundingLines.every((f) => f.status === "refuse");
    out.push({
      key: "financement",
      label: "Financement sûr",
      tone: "good",
      detail: ok
        ? "Tout le financement compté est confirmé."
        : allRefused
          ? `${i.fundingLines.length > 1 ? "Les demandes ont été refusées" : "La demande a été refusée"} : tout vient des familles.`
          : "Tout vient des familles."
    });
  }
  return out;
}

/** Qui paie, en mots : « Les familles », « Les familles + École Hubert-Maisonneuve », « Emplois d'été Canada »… */
export function whoPays(i: LaunchInputs): string {
  const others = i.fundingLines.filter((f) => f.status !== "refuse").map((f) => f.name || "un organisme");
  if (!others.length) return "Les familles";
  return i.priceCents > 0 ? `Les familles + ${others.join(", ")}` : others.join(", ");
}
