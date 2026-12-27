/** Cahier de charges des agents (demande de JP, 4 nov. 2026) : pour automatiser l'académie au maximum, chaque tâche
 *  répétitive est rangée dans la case d'UN agent, avec ce qui la déclenche, qui valide, ce qui existe déjà dans le site
 *  et ce qui reste à construire ; chaque agent reçoit ses accès exacts (tables lues, écrites, interdites), les fonctions
 *  du site qu'il a le droit d'appeler et les clés dont il a besoin (noms seulement, jamais les valeurs).
 *
 *  Le rôle, le niveau et les tâches du plan restent dans `data/mandalart.json` (section 5 du dossier) ; ce fichier les
 *  complète par agent (mêmes identifiants A01 à A12). `agentCan()` servira de garde d'accès quand on construira les agents.
 *  Le test `agents-blueprint.test.ts` vérifie que chaque table et chaque fonction citées existent vraiment. */

export type AgentId = "A01" | "A02" | "A03" | "A04" | "A05" | "A06" | "A07" | "A08" | "A09" | "A10" | "A11" | "A12" | "A13";

/** Comment la mission tourne une fois mûre : règle fixe du site (sans IA), brouillon de l'IA validé par un humain,
 *  ou IA qui agit seule dans des règles écrites (après 4 semaines sans erreur en brouillon). */
export type MissionMode = "regle" | "brouillon" | "autonome";
/** Où on en est dans le site. */
export type MissionState = "existe" | "partiel" | "a_construire";

export interface Mission {
  title: string;
  /** Quand elle se déclenche. */
  when: string;
  mode: MissionMode;
  state: MissionState;
  /** Qui valide (null = personne, règle fixe ou lecture seule). */
  validation: string | null;
  /** Ce qui existe déjà dans le site (module, page, cron). */
  existing?: string;
  /** Ce qui reste à construire pour qu'elle tourne seule. */
  missing?: string;
  /** Automatisation du plan liée (AU..). */
  automation?: string;
}

export interface AgentTool {
  /** Fichier de `src/lib` (sans .ts). */
  module: string;
  fn: string;
  why: string;
}

export interface AgentBlueprint {
  id: AgentId;
  /** Domaine couvert, en une phrase : ce qui rentre dans sa case. */
  scope: string;
  missions: Mission[];
  reads: string[];
  writes: string[];
  /** Tables qu'il ne doit jamais lire. */
  forbidden: string[];
  tools: AgentTool[];
  /** Canaux par lesquels il agit (courriel info@, robot MonClubSportif, Stripe en lecture…). */
  channels: string[];
  /** Variables d'environnement ou réglages chiffrés nécessaires (noms seulement). */
  secrets: string[];
  /** Documents qu'il doit connaître (sa « nourriture ») : règles, modèles, méthode. */
  knowledge: string[];
}

/** Ce que tous les agents partagent, à construire une seule fois avant le premier agent. */
export const AGENT_FOUNDATION: { title: string; state: MissionState; detail: string }[] = [
  { title: "Clé de l'IA enregistrée dans l'admin", state: "a_construire", detail: "ANTHROPIC_API_KEY saisie par JP dans un formulaire de l'admin et chiffrée dans app_settings (comme le compte robot MonClubSportif), sans ouvrir Vercel. Appels à l'IA côté serveur seulement." },
  { title: "Boîte de brouillons des agents", state: "a_construire", detail: "Table agent_drafts (agent, type, destinataire, sujet, texte, données liées, statut à valider / envoyé / rejeté, validé par) et un écran /admin/agents où JP corrige et envoie en un geste. Mode assistant de tous les agents." },
  { title: "Journal de chaque action", state: "partiel", detail: "audit_log existe (logAudit) : chaque action d'agent y est notée avec l'agent comme auteur, les données touchées et l'humain qui a validé." },
  { title: "Moteur des agents", state: "a_construire", detail: "Un cron /api/cron/agents qui réveille chaque agent selon ses déclencheurs, lui donne seulement ses tables et ses fonctions (agentCan), et dépose ses brouillons. Un agent à la fois, en commençant par A01." },
  { title: "Accès par agent", state: "a_construire", detail: "agentCan(agent, table, lecture/écriture) vérifié avant chaque lecture ou écriture ; une table interdite n'est jamais servie, même si l'IA la demande." }
];

const MAIL: AgentTool = { module: "resend", fn: "getResendClient", why: "Envoyer depuis info@newvalkyria.com (signature d'Annie ajoutée toute seule)." };
const AUDIT: AgentTool = { module: "audit-repo", fn: "logAudit", why: "Noter chaque action dans le journal." };

export const AGENT_BLUEPRINTS: AgentBlueprint[] = [
  {
    id: "A01",
    scope: "Tout l'administratif des familles, tous programmes confondus (saison filles, garçons privés, Sport-Études, essais) : inscriptions, paiements, relances, questions, annonces.",
    missions: [
      { title: "Répondre aux courriels des parents dans le même fil", when: "Courriel reçu sur info@ (lu chaque heure, cron « courriels »)", mode: "brouillon", state: "existe", validation: "JP ou Christine approuvent d'un clic (mode assistant) ; argent, information confidentielle, sécurité, annulation : JP, toujours. Interrupteur « Envoi automatique » de JP : les réponses d'information vérifiées partent seules de 5 h à minuit", existing: "Agent des courriels (JP, 16 déc. 2026) : inbox-agent.ts, inbox-agent-repo.ts, base de connaissances academy-knowledge.ts, /admin/communications/courriels ; rédaction et relecture par Claude (API) ou par la tâche programmée nv-agent-courriels", missing: "Clé ANTHROPIC_API_KEY dans Vercel pour rédiger sans le Mac ; mesurer les heures sauvées (P8.5.02)", automation: "AU16" },
      { title: "Alerte : question d'un parent qui attend une réponse", when: "Toutes les heures", mode: "regle", state: "existe", validation: null, existing: "Section « Courriels de familles à répondre » d'Aujourd'hui, tâche courriel:<message-id> pour chaque courriel qui attend JP, tâche courriels:a-approuver", automation: "AU16" },
      { title: "Bienvenue et confirmation après une inscription payée", when: "Paiement Stripe reçu (webhook)", mode: "regle", state: "existe", validation: null, existing: "sendConfirmationEmail, sendPrivateProgramConfirmationEmail, avis à JP (sendPaidRegistrationNotification)", missing: "Vidéo de bienvenue de JP dans le courriel" },
      { title: "Confirmer un essai, rappel la veille, offre de conversion après l'essai", when: "Essai réservé ; veille de l'essai ; 1 et 3 jours après", mode: "brouillon", state: "partiel", validation: "JP pour le prix ou la bourse", existing: "sendSeasonTrialConfirmationEmail, sendBoysTrialConfirmationEmail, lien trial-conversion (paiement en plusieurs versements)", missing: "Rappel de la veille et suite de relances après l'essai" },
      { title: "Versements échelonnés : prélever, reçu, échec, relances 1-7-14 jours, signalement à 30 jours", when: "Chaque jour à 4 h", mode: "regle", state: "partiel", validation: "JP pour une entente de paiement", existing: "Cron charge-installments, sendInstallmentReceiptEmail, sendPaymentPlanFailedEmail, lien installment-retry", missing: "Relances à 7 et 14 jours et signalement à 30 jours", automation: "AU04" },
      { title: "Inscriptions commencées mais non payées : renvoyer le lien de paiement", when: "48 h après l'inscription, puis 7 jours", mode: "brouillon", state: "a_construire", validation: "JP voit la liste avant l'envoi", missing: "Liste des inscriptions « en attente » sans paiement et relance" },
      { title: "Relances et offres aux familles non inscrites (avec vérification par nom)", when: "Période d'inscription ; place libérée ; demande de JP", mode: "brouillon", state: "partiel", validation: "JP approuve la liste et l'offre", existing: "Offres spéciales /offre/[token], journal outreach_log, skill relance", missing: "Proposition automatique de la liste chaude" },
      { title: "Liste d'attente : offrir la place libérée à la suivante", when: "Annulation ou place ajoutée dans un groupe", mode: "brouillon", state: "a_construire", validation: "JP", existing: "sendWaitlistConfirmationEmail, capacité par groupe (max_places)", missing: "Détection de la place libérée et offre à la première de la liste" },
      { title: "Dossier d'inscription incomplet : demander les infos manquantes", when: "Inscription payée avec champs manquants", mode: "regle", state: "existe", validation: null, existing: "registration_completions, sendRegistrationCompletionRequestEmail" },
      { title: "Annonces et rappels aux familles d'un groupe ou d'un programme", when: "Demande de JP ; changement d'horaire ; matchs ajoutés", mode: "brouillon", state: "partiel", validation: "JP voit le texte et la liste avant un envoi de masse", existing: "resolveAudience, logCommunication, skill courriel-familles" },
      { title: "Parrainage « Amène ton amie » et remerciements", when: "7 jours avant chaque séance amie ; inscription d'une amie référée", mode: "regle", state: "partiel", validation: null, existing: "Codes de parrainage, crédits famille, campagne de parrainage", missing: "Envoi automatique 7 jours avant", automation: "AU09" },
      { title: "Réinscription : ouvrir l'avantage fidèle 4 semaines avant la fin de saison", when: "4 semaines avant la fin de chaque saison", mode: "brouillon", state: "a_construire", validation: "JP approuve l'offre", automation: "AU09" },
      { title: "Remboursement ou annulation demandée", when: "Demande d'un parent", mode: "brouillon", state: "partiel", validation: "JP, toujours (argent réel)", existing: "Skill paiement (Stripe live), annulation dans l'admin", missing: "Dossier prêt à approuver (qui, combien, pourquoi)" }
    ],
    reads: ["inbox_messages", "coach_activities", "coaches", "match_team_profiles", "sponsors", "registrations", "programs", "birth_categories", "time_slot_templates", "seasons", "registration_payment_plans", "registration_payment_plan_installments", "registration_completions", "session_programs", "session_program_registrations", "session_program_payment_plans", "sport_etudes_registrations", "boys_trials", "trial_slots", "leads", "special_offers", "outreach_log", "communications", "referral_codes", "family_credit_ledger", "shop_orders"],
    writes: ["inbox_messages", "team_tasks", "outreach_log", "communications", "special_offers", "registration_completions", "referral_codes", "audit_log"],
    forbidden: ["lab_submissions", "player_evaluations", "coach_sessions", "employee_contracts", "revenue_expenses", "staff_members"],
    tools: [MAIL, AUDIT, { module: "inbox-agent-repo", fn: "runInboxAgent", why: "Lire info@, préparer et relire les réponses, envoyer ce qui peut partir." }, { module: "inbox-agent-repo", fn: "approveAndSend", why: "Envoyer une réponse approuvée dans le même fil." }, { module: "academy-knowledge-repo", fn: "getAcademyKnowledge", why: "La base de connaissances de l'académie (seule source des faits d'une réponse)." }, { module: "outreach", fn: "logOutreach", why: "Une ligne par joueuse pour chaque relance, offre, réponse ou excuse." }, { module: "communications-repo", fn: "resolveAudience", why: "Trouver les familles d'un groupe ou d'un programme." }, { module: "communications-repo", fn: "logCommunication", why: "Garder l'historique des annonces." }, { module: "special-offers", fn: "fullGroupsForOffer", why: "Ne jamais offrir une place dans un groupe complet." }, { module: "season-admin-repo", fn: "getDueInstallments", why: "Versements à prélever ou en retard." }, { module: "season-admin-repo", fn: "searchRegistrations", why: "Vérifier par nom qu'une joueuse n'est pas déjà inscrite." }, { module: "referrals-repo", fn: "getOrCreateReferralCode", why: "Lien personnel de parrainage." }, { module: "payment-plan", fn: "parsePlanSchedule", why: "Lire un calendrier de versements." }],
    channels: ["Courriel info@newvalkyria.com (Gmail)", "Liens de paiement Stripe (création par JP ou validation)", "Christine en copie des annonces"],
    secrets: ["Réglage chiffré email_settings (Gmail)", "STRIPE_LIVE_SYNC_KEY (lecture et liens validés)", "ANTHROPIC_API_KEY"],
    knowledge: ["Base de connaissances de l'agent des courriels (/admin/communications/courriels/contexte : FAQ, lieux, saison, pratiques, espace famille, bulletin, ajouts de JP)", "Politique d'annulation et de remboursement (P7.1)", "Prix et programmes de la saison (season-2027.ts)", "Modèles de messages approuvés par JP", "Règles de relance (vérifier la joueuse par nom et courriel)"]
  },
  {
    id: "A02",
    scope: "La préparation et le suivi des pratiques : plan annuel PSG, thème de la semaine, banque d'exercices, diapos, sondage de fin, bilan de la semaine.",
    missions: [
      { title: "Préparer chaque pratique 48 h d'avance selon le plan PSG et le thème de la semaine", when: "48 h avant chaque pratique (cron 2 fois par jour)", mode: "brouillon", state: "partiel", validation: "JP approuve la pratique ; le coach peut l'ajuster", existing: "Cron pratiques (vert, jaune, rouge), thèmes de la saison, skill pratique-diapos", missing: "Composition automatique à partir de la banque d'exercices", automation: "AU21" },
      { title: "Monter les diapos de la pratique et la décomposer en blocs dans le site", when: "Pratique approuvée", mode: "brouillon", state: "partiel", validation: "JP", existing: "Diapos claude.ai (skill pratique-diapos), blocs activity_session_blocks, lien deck_url" },
      { title: "Adapter aux groupes multi-âges, au nombre de joueuses et au terrain", when: "Présences connues le jour même", mode: "brouillon", state: "a_construire", validation: "Coach sur le terrain" },
      { title: "Noter les exercices utilisés et recalculer leur statut dans la banque", when: "Rapport du coach après la séance", mode: "regle", state: "existe", validation: "Approbation : 2 éducateurs ≥ 8 et JP", existing: "exercise_ratings, statut calculé (exercise-bank.ts)", automation: "AU06" },
      { title: "Sondage de fin : présence, plaisir, fatigue, envies ; tendance de la semaine", when: "Après chaque pratique ; résumé le lundi", mode: "regle", state: "partiel", validation: null, existing: "Sondage /admin/sondage, getSurveyTrend", missing: "Résumé hebdomadaire envoyé à JP" },
      { title: "Historique : pratiques non déposées, analyse, note de pertinence du thème (≥ 8 : galerie)", when: "Chaque jour", mode: "regle", state: "existe", validation: "JP note sur 10", existing: "Historique des pratiques, section Aujourd'hui" },
      { title: "Bilan de la semaine (3 questions) prérempli avec les données", when: "Chaque lundi", mode: "brouillon", state: "partiel", validation: "JP répond", existing: "weekly_reviews, rappel du lundi", missing: "Pistes de réponse tirées des sondages et des rapports" }
    ],
    reads: ["season_themes", "exercises", "exercise_ratings", "coach_activities", "activity_session_blocks", "activity_player_attendance", "coach_assignments", "coaching_method_docs", "method_gestures", "weekly_reviews"],
    writes: ["coach_activities", "activity_session_blocks", "exercises", "weekly_reviews", "audit_log"],
    forbidden: ["registrations", "registration_payment_plans", "revenue_income", "revenue_expenses", "coach_sessions", "lab_submissions"],
    tools: [AUDIT, { module: "practices-repo", fn: "listPractices", why: "Pratiques à venir et leur état de préparation." }, { module: "exercises-repo", fn: "getExercisesForPlanning", why: "Exercices approuvés utilisables cette semaine." }, { module: "exercises-repo", fn: "assertExerciseUsable", why: "Refuser un exercice « à changer » ou déjà utilisé la même semaine." }, { module: "season-themes-repo", fn: "getThemeForDate", why: "Thème PSG de la semaine." }, { module: "coaching-method-repo", fn: "getComponents", why: "Composantes obligatoires de chaque pratique." }, { module: "practice-survey-repo", fn: "getSurveyTrend", why: "Plaisir et fatigue des dernières pratiques." }, { module: "practice-history-repo", fn: "depositPractice", why: "Déposer la pratique faite (diapos, analyse)." }],
    channels: ["Diapos claude.ai (type Slides)", "Portail des éducateurs"],
    secrets: ["ANTHROPIC_API_KEY"],
    knowledge: ["Planification annuelle PSG (psg-planification.md)", "Méthode Valkyria : structure, principes, composantes obligatoires", "Règle des groupes multi-âges", "Pratique modèle « Jouer entre les lignes » (2 novembre)"]
  },
  {
    id: "A03",
    scope: "La progression de chaque joueuse et ce que la famille en voit : évaluations, points et niveaux, Valkyria Lab, présence, photos, bulletins, sondages.",
    missions: [
      { title: "Rapport mensuel par joueuse : forces, une correction, prochain défi", when: "Fin de chaque mois", mode: "brouillon", state: "a_construire", validation: "Le coach valide ; JP publie", existing: "Évaluations rapides, objectifs, routines, bulletin (getBulletinData)", automation: "AU07" },
      { title: "Valkyria Lab : vidéo reçue, coach avisé, retour au parent", when: "Le parent envoie la vidéo du défi", mode: "brouillon", state: "partiel", validation: "Le coach commente", existing: "Valkyria Lab (envoi, dossier privé, commentaire)", automation: "AU08" },
      { title: "Alerte de présence : 2 absences de suite ou baisse de séances", when: "Chaque jour", mode: "regle", state: "a_construire", validation: null, missing: "Tâche « appeler la famille sous 48 h » dans Aujourd'hui", automation: "AU03" },
      { title: "Points, niveaux et récompenses de chaque joueuse", when: "Présence ou victoire notée", mode: "regle", state: "existe", validation: null, existing: "player_points, niveaux Recrue à Légende, récompenses au seuil" },
      { title: "Photo de chaque joueuse (avec consentement)", when: "Jour de pratique", mode: "regle", state: "existe", validation: null, existing: "Tâche « photos à prendre » dans Aujourd'hui, consentement à l'image" },
      { title: "Message hebdomadaire aux parents par groupe : thème, défi maison, lien du Lab", when: "Chaque dimanche à 17 h (approuvé le vendredi)", mode: "brouillon", state: "a_construire", validation: "JP ou le coordonnateur", automation: "AU13" },
      { title: "Anniversaires : rappel 7 jours avant", when: "Chaque jour", mode: "regle", state: "a_construire", validation: null, automation: "AU12" },
      { title: "Voix des familles : sondages, familles à rappeler", when: "Sondage envoyé ; réponses reçues", mode: "brouillon", state: "partiel", validation: "JP", existing: "Sondages /admin/sondages, getFamiliesToCall", automation: "AU17" },
      { title: "Liste des familles à appeler pour la réinscription", when: "4 semaines avant la fin de saison", mode: "brouillon", state: "a_construire", validation: "JP" }
    ],
    reads: ["players", "player_evaluations", "player_objectives", "player_routines", "player_points", "point_rewards", "skill_tests", "skill_test_results", "activity_player_attendance", "lab_submissions", "lab_routines", "lab_access", "surveys", "survey_responses", "registrations"],
    writes: ["player_objectives", "player_routines", "lab_routines", "surveys", "survey_invites", "audit_log"],
    forbidden: ["revenue_income", "revenue_expenses", "coach_sessions", "employee_contracts", "registration_payment_plans"],
    tools: [MAIL, AUDIT, { module: "coach-portal-repo", fn: "getBulletinData", why: "Données du bulletin d'une joueuse." }, { module: "coach-portal-repo", fn: "getPlayerAttendanceHistory", why: "Repérer les absences." }, { module: "player-points-repo", fn: "getPointsSummaries", why: "Niveau et points de chaque joueuse." }, { module: "valkyria-lab", fn: "listSubmissions", why: "Vidéos du Lab à regarder." }, { module: "surveys-repo", fn: "getFamiliesToCall", why: "Familles qui demandent un appel." }],
    channels: ["Courriel aux parents (après validation)", "Espace parent /compte"],
    secrets: ["ANTHROPIC_API_KEY"],
    knowledge: ["Standards de progression (P1.2)", "Gestes de la méthode", "Loi 25 : vidéos et photos privées, consentement à l'image"]
  },
  {
    id: "A04",
    scope: "L'argent : encaissements, dépenses à payer, rapprochement Stripe, marges par programme et par match, contrats, inventaire, paie à préparer, verdict GO ou NO-GO.",
    missions: [
      { title: "Rapprochement de la semaine : Stripe contre les revenus du site", when: "Chaque lundi", mode: "regle", state: "partiel", validation: "JP ; le CPA pour les chiffres officiels", existing: "Skill fin-de-mois, module Revenus", automation: "AU18" },
      { title: "Solde Stripe et remboursements en attente faute de fonds", when: "Chaque jour", mode: "regle", state: "a_construire", validation: null, missing: "Alerte dans Aujourd'hui (ex. remboursement bloqué par un solde négatif)" },
      { title: "Dépenses à payer : arbitres, terrains (Rosemère), fournisseurs", when: "7 jours avant chaque échéance", mode: "regle", state: "partiel", validation: "JP paie", existing: "revenue_expenses « à payer », getRefereesToPay, tâches Mandalart à date fixe" },
      { title: "Bilan de chaque match et de chaque programme (prévu contre réel, marge < 35 %)", when: "Match passé ; fin de session", mode: "regle", state: "partiel", validation: null, existing: "matchFinance, historique et marges (academy-history)" },
      { title: "Calculateur GO ou NO-GO avant tout nouveau programme", when: "Nouveau programme ou idée de revenu", mode: "brouillon", state: "existe", validation: "JP décide", existing: "Lancer un projet /admin/lancement (fiche du projet en 8 étapes, plan de lancement)", automation: "AU11" },
      { title: "Échéances des contrats (terrains, assurances, commandites)", when: "Chaque lundi ; 90 jours avant l'échéance", mode: "regle", state: "partiel", validation: "JP", existing: "Registre des contrats, alertes", automation: "AU10" },
      { title: "Inventaire : matériel à remplacer et fonds de remplacement", when: "Chaque mois", mode: "regle", state: "existe", validation: "JP achète", existing: "Inventaire /admin/inventaire, alertes" },
      { title: "Paie des éducateurs : heures retenues, rapports manquants, fichier prêt", when: "Avant chaque paie", mode: "regle", state: "partiel", validation: "JP paie", existing: "coach-payroll-data, export de paie" },
      { title: "Fin de mois : bilan et dossier pour le comptable", when: "Début de chaque mois", mode: "brouillon", state: "partiel", validation: "JP, puis le CPA", existing: "Skill fin-de-mois, export des revenus" }
    ],
    reads: ["revenue_income", "revenue_expenses", "revenue_budgets", "revenue_goals", "revenue_monthly_goals", "revenue_settings", "registration_payment_plans", "registration_payment_plan_installments", "stripe_events", "venue_rentals", "contract_registry", "inventory_items", "launch_scenarios", "match_slots", "match_slot_bookings", "referee_assignments", "coach_sessions", "coach_type_rates", "sponsor_payments"],
    writes: ["revenue_expenses", "revenue_income", "launch_scenarios", "contract_registry", "inventory_items", "audit_log"],
    forbidden: ["player_evaluations", "lab_submissions", "players", "survey_responses", "employee_contracts"],
    tools: [AUDIT, { module: "stripe", fn: "getStripeClient", why: "Lecture du solde, des paiements et des versements (clé restreinte live)." }, { module: "revenue-repo", fn: "getRevenueExpenses", why: "Dépenses et échéances." }, { module: "revenue-repo", fn: "getIncomeEntries", why: "Revenus saisis." }, { module: "referees-repo", fn: "matchFinance", why: "Bilan d'un match." }, { module: "launch-calculator", fn: "computeLaunch", why: "Verdict GO ou NO-GO." }, { module: "contracts-registry", fn: "getContractAlerts", why: "Contrats qui arrivent à échéance." }, { module: "inventory-repo", fn: "getInventoryAlerts", why: "Matériel à remplacer." }, { module: "coach-payroll-data", fn: "missingBeforePayroll", why: "Ce qui bloque la paie." }],
    channels: ["Rapport à JP (courriel du lundi, Aujourd'hui)"],
    secrets: ["STRIPE_LIVE_SYNC_KEY (lecture seulement, jamais de paiement)", "ANTHROPIC_API_KEY"],
    knowledge: ["$100M Money Models (Alex Hormozi) : offre d'attraction, montée en gamme, offre de repli, offre continue ; chaque offre a son rôle dans le modèle d'argent (P7.5.03)", "Vrais coûts (terrains, coachs, matériel)", "Règle des 35 % de marge", "Trajectoire 1,5 M$ (section 3 bis du plan)"]
  },
  {
    id: "A05",
    scope: "Le contenu et l'image : quoi filmer, quand, avec quelles joueuses (consentement), quoi publier.",
    missions: [
      { title: "Plan de captation de la semaine : pratiques, matchs, événements", when: "Chaque dimanche", mode: "brouillon", state: "partiel", validation: "JP approuve", existing: "Espace Contenu /admin/contenu : quotas, ball mastery 360° à chaque pratique, photos à chaque match (content_captures), calendrier de publication" },
      { title: "Brouillons de publications et de légendes", when: "Vidéo ou photo prête", mode: "brouillon", state: "partiel", validation: "JP publie", existing: "Publications et réseaux /admin/reseaux (marketing_posts)" },
      { title: "Vérifier le consentement à l'image avant toute publication d'une joueuse", when: "Avant chaque publication", mode: "regle", state: "partiel", validation: null, existing: "players.image_consent" },
      { title: "Projet entrevues avant/après et études des meilleurs clubs", when: "Chaque mois", mode: "brouillon", state: "partiel", validation: "JP", existing: "Entrevues /admin/contenu/entrevues : journées, invitations, suivi (content_interviews)" },
      { title: "Scénariste : 3 scripts de reels d'essai par jour (accroche × corps × appel), d'après ce qui fait 5 fois la normale chez les comptes de référence et la pratique du jour, réécrits pour le parent d'une fille de 8 à 14 ans des Laurentides", when: "Chaque matin à 7 h (tâche programmée de l'app Claude nv-agent-scenariste ; le cron reseaux écrit la version sans IA si le Mac est fermé)", mode: "brouillon", state: "existe", validation: "JP choisit ce qu'il filme", existing: "content-machine.ts (draftScripts, sanitizeDraft), runScenariste, scripts/agents/agent.ts, /admin/contenu/agents/scripts" },
      { title: "Publicateur : reel d'essai Instagram (trial_params, montré aux non-abonnés) préparé avec vidéo, légende et heure", when: "Toutes les heures (cron mcs-robot), seulement après « Approuver »", mode: "brouillon", state: "existe", validation: "JP (bouton Approuver ; interrupteur « publier » activé par lui-même) ; jamais avant le 14 déc. 2026", existing: "publishDueReels, createReelContainer, publishBlockers, stockage privé reels-a-publier", missing: "Essai réel avec le compte Instagram une fois branché" },
      { title: "Apprentissage : vues et rétention des reels, leçon (famille, format, appel, crochet court ou question) qui nourrit le scénariste du lendemain", when: "Chaque soir à 21 h (tâche programmée nv-agent-apprentissage) et à 7 h (cron reseaux)", mode: "regle", state: "existe", validation: null, existing: "learnFrom, runApprentissage (app_settings « agent_apprentissage »), weekRanking et Reprise du gagnant du tableau de bord" },
      { title: "Gestionnaire de communauté : une réponse préparée pour chaque commentaire et message privé Instagram", when: "Toutes les heures (cron mcs-robot), si JP a activé la communauté", mode: "brouillon", state: "partiel", validation: "JP ou Christine (Valider et envoyer)", existing: "social_inbox, replyIntent, suggestReply, /admin/contenu/agents/communaute", missing: "Permissions Meta instagram_manage_comments et instagram_manage_messages accordées au branchement" },
      { title: "Contacts du jour ($100M Leads) : 10 familles à joindre (actuelles pour une amie, anciennes pour l'été, essais pour un merci, prospects, réseau de Christine), vérifiées par le nom et le courriel, message prêt à copier", when: "Chaque matin à 7 h (cron reseaux) ; résumé à 7 h 30 (tâche programmée nv-agent-contacts-du-jour)", mode: "brouillon", state: "existe", validation: "JP ou Christine envoient eux-mêmes, « C'est envoyé » note dans outreach_log", existing: "buildDailyContacts, getDailyContacts, markContactDone, /admin/relances/contacts" },
      { title: "Aimant à prospects : la routine de ball mastery de 10 minutes contre le courriel du parent", when: "Formulaire /routine-maison", mode: "regle", state: "existe", validation: null, existing: "createMagnetLead : fiche trial_prospects + tâche prospect:<id> + routine par courriel (Christine en copie)" },
      // Section 16 de la stratégie (JP, 10 déc. 2026) : 7 agents de plus, en mode assistant.
      { title: "Monteur : vidéo brute de Will → sous-titres, crochet écrit les 3 premières secondes, une version par crochet (A, B, C) en vertical 1080 × 1920, légende de chaque réseau, rangée dans la file", when: "Quand Will dépose une vidéo brute (/admin/contenu/agents/monteur)", mode: "brouillon", state: "partiel", validation: "JP approuve chaque version", existing: "content-agents-core.ts (cuesFromText, networkCaptions, NETWORK_SPECS), makeEditKit, claimForQueue, montage dans le navigateur (canvas + MediaRecorder)", missing: "Transcription automatique : clé OPENAI_API_KEY pas encore entrée (sinon le texte du script, corrigeable)" },
      { title: "Publicateur multi-réseaux : Facebook Reels, YouTube Shorts et TikTok après le même clic de JP qu'Instagram", when: "Toutes les heures (cron mcs-robot), seulement les vidéos approuvées", mode: "brouillon", state: "partiel", validation: "JP (Approuver + case d'autorisation ; un interrupteur par réseau)", existing: "publishNetworksDue, networkBlockers, publishFacebookReel, publishYoutubeShort, publishTiktok", missing: "Rebrancher Meta, YouTube et TikTok avec la permission de publier ; YouTube et TikTok en privé ou en brouillon tant que leur app n'est pas vérifiée" },
      { title: "Vigie internationale : vidéos à 5 fois la normale de leur compte (États-Unis, Angleterre, Espagne, Brésil, France), concept réécrit pour nos parents, 2 par semaine au labo des formats (3 essais chacun) ; on copie l'idée, jamais la vidéo, la musique ni le texte", when: "Chaque lundi à 7 h (cron reseaux) et « Chercher maintenant »", mode: "brouillon", state: "partiel", validation: "JP choisit et écrit les 3 crochets", existing: "runVigie, searchYoutubeWatch (recherche YouTube officielle), comptes Instagram étrangers par Business Discovery, retainConcept, applyTrialCap, content_watch", missing: "Brancher YouTube ; JP ajoute les comptes Instagram étrangers à suivre ; centre créatif de TikTok ouvert par JP (pas d'API publique)" },
      { title: "Veille du matin : tendances du contenu court (soccer, soccer féminin, autres sports, sources publiques de tendances), percées analysées (crochet des 3 premières secondes, façon de filmer, format, son, appel), 3 idées pour nos parents sans visage, données au Scénariste de 7 h ; percées mesurées à 5 fois la normale ajoutées à la vigie", when: "Chaque matin à 6 h (tâche programmée de l'app Claude nv-agent-veille, recherche web sur le Mac de JP)", mode: "brouillon", state: "existe", validation: "Personne (le Scénariste s'en sert ; JP lit et peut l'arrêter)", existing: "normalizeVeilleReport, getVeilleContext, saveVeilleReport, getVeilleForScenariste, scripts/agents/agent.ts veille-contexte | veille, app_settings « veille_rapports », /admin/contenu/agents/vigie#veille", missing: "Normale des comptes mesurée seulement quand YouTube ou Meta est branché (sinon « — »)" },
      { title: "Gardien de la réserve : 14 jours de vidéos prêtes, sinon alerte dans Aujourd'hui et ce que Will filme d'abord", when: "Chaque lecture d'Aujourd'hui, dès le 14 déc. 2026", mode: "regle", state: "existe", validation: null, existing: "getReserve, contentReserve, shootFirst, alerte « Contenu : 14 jours d'avance »" },
      { title: "Rapport du lundi : abonnés contre le rythme, gagnant, règle des 100, réserve, une décision", when: "Chaque lundi à 7 h (cron reseaux)", mode: "regle", state: "existe", validation: "JP lit et décide (tâche contenu:rapport:<lundi>)", existing: "buildMondayReport, mondayReport, runMondayReport" },
      { title: "Recycleur : les 10 % meilleures vidéos ressorties après 60 jours avec un nouveau crochet de la banque", when: "Dès fin janvier 2027 (60 jours de publications)", mode: "brouillon", state: "existe", validation: "JP (Ressortir, puis Approuver)", existing: "getRecycleProposals, recyclePicks, newHookFor, recycleVideo" },
      { title: "Pubs : une pub par gagnant, dépense et coût par essai ; 20 $ par jour, jusqu'à 100 $ seulement si un essai coûte moins de 30 $", when: "Dès le 1er févr. 2027", mode: "brouillon", state: "partiel", validation: "JP approuve chaque dollar ; il lance la pub lui-même dans Meta", existing: "content_ads, approveAd, adBlockers, /admin/contenu/agents/pubs", missing: "Lecture automatique de la dépense (API Marketing de Meta, permission ads_read) : notée à la main pour l'instant" }
    ],
    reads: ["coach_activities", "mcs_events", "match_slots", "marketing_posts", "marketing_channel_stats", "players", "jp_video_shoots", "content_captures", "content_interviews", "content_interview_slots", "social_inbox", "trial_prospects", "outreach_log", "method_gestures", "season_themes", "content_watch", "content_ads"],
    writes: ["marketing_posts", "jp_video_shoots", "audit_log", "social_inbox", "trial_prospects", "outreach_log", "content_watch", "content_ads"],
    forbidden: ["registrations", "registration_payment_plans", "revenue_income", "lab_submissions", "player_evaluations"],
    tools: [
      AUDIT,
      { module: "marketing-posts", fn: "listPosts", why: "Publications prévues et faites." },
      { module: "marketing-posts", fn: "addPost", why: "Déposer un brouillon de publication." },
      { module: "mcs-teams-repo", fn: "getEventsBetween", why: "Matchs et événements à filmer." },
      { module: "content-machine-repo", fn: "getScriptContext", why: "Ce que le scénariste lit le matin (références 5×, pratique du jour, crochets C0xx, leçon d'hier)." },
      { module: "content-machine-repo", fn: "runScenariste", why: "Ranger les 3 scripts du jour dans jp_video_shoots." },
      { module: "content-machine-repo", fn: "runApprentissage", why: "Tirer la leçon des reels." },
      { module: "content-machine-repo", fn: "publishDueReels", why: "Publier les reels approuvés par JP (jamais avant le 14 déc. 2026)." },
      { module: "content-machine-repo", fn: "syncInbox", why: "Lire les commentaires et messages, préparer les réponses." },
      { module: "content-machine-repo", fn: "getDailyContacts", why: "Les 10 contacts du jour." },
      { module: "content-agents-repo", fn: "makeEditKit", why: "Monteur : sous-titres et légendes de chaque réseau." },
      { module: "content-agents-repo", fn: "publishNetworksDue", why: "Publier sur Facebook, YouTube et TikTok ce que JP a approuvé." },
      { module: "content-agents-repo", fn: "runVigie", why: "Vigie internationale : vidéos à 5 fois la normale." },
      { module: "content-agents-repo", fn: "getVeilleContext", why: "Veille du matin : règles, sources et mesures du site données à la tâche de 6 h." },
      { module: "content-agents-repo", fn: "saveVeilleReport", why: "Ranger le rapport de veille du jour (lecture seule ailleurs : rien n'est publié)." },
      { module: "content-agents-repo", fn: "getVeilleForScenariste", why: "Les 3 idées de la veille données au Scénariste." },
      { module: "content-agents-repo", fn: "retainConcept", why: "Ajouter un concept étranger au labo (après le choix de JP)." },
      { module: "content-agents-repo", fn: "getReserve", why: "Gardien de la réserve." },
      { module: "content-agents-repo", fn: "runMondayReport", why: "Rapport du lundi et sa décision." },
      { module: "content-agents-repo", fn: "getRecycleProposals", why: "Recycleur : les 10 % meilleures vidéos après 60 jours." },
      { module: "content-agents-repo", fn: "approveAd", why: "Pubs : le montant approuvé par JP." }
    ],
    channels: ["Réseaux sociaux (publication après le clic de JP)", "Tâches programmées de l'app Claude sur le Mac de JP (abonnement, sans crédit d'API)"],
    secrets: ["Jeton Meta chiffré (app_settings « reseau_meta »)", "Jetons YouTube et TikTok chiffrés (app_settings « reseau_youtube », « reseau_tiktok »)", "OPENAI_API_KEY (transcription du monteur, facultatif)"],
    knowledge: ["$100M Leads (Alex Hormozi) : Core Four (contacts chauds, contenu, contacts froids, pub), règle des 100 par jour, Lead Getters (parents, partenaires), aimant à prospects", "Reel de @neofromone (10 déc. 2026) : vidéos 5 fois la normale, réécrites pour un client idéal précis, reels d'essai aux non-abonnés, apprendre des statistiques", "docs/marketing/hormozi/ (accroches × corps × appels)", "$100M Offers (Alex Hormozi) : équation de valeur, garantie, bonus, rareté, urgence", "Concours « toi et ton amie gagnez » et Bourse Valkyria (P3.1.06, P3.6.04)", "Voix et image de marque Valkyria", "Loi 25 : aucun nom d'enfant sans consentement écrit"]
  },
  {
    id: "A06",
    scope: "Les chiffres d'acquisition : d'où viennent les essais et les inscriptions, ce que coûte une inscription par canal.",
    missions: [
      { title: "Source d'acquisition de chaque inscription et essai", when: "Chaque formulaire", mode: "regle", state: "existe", validation: null, existing: "Champ source obligatoire (acquisition)", automation: "AU05" },
      { title: "Rapport du lundi : essais, inscriptions et coût par canal", when: "Chaque lundi", mode: "regle", state: "partiel", validation: null, existing: "getAcquisitionStats, statistiques des canaux", automation: "AU14" },
      { title: "Indicateurs du Mandalart mis à jour", when: "Chaque lundi", mode: "regle", state: "partiel", validation: null, existing: "computeKpis, mandalart_kpi_values" }
    ],
    reads: ["registrations", "leads", "marketing_channel_stats", "marketing_posts", "mandalart_kpi_values"],
    writes: ["mandalart_kpi_values", "marketing_channel_stats", "audit_log"],
    forbidden: ["players", "player_evaluations", "lab_submissions", "registration_payment_plans"],
    tools: [AUDIT, { module: "acquisition", fn: "getAcquisitionStats", why: "Inscriptions et essais par source." }, { module: "mandalart-kpis", fn: "computeKpis", why: "Indicateurs du plan." }, { module: "marketing-stats", fn: "getChannelStats", why: "Abonnés et portée par canal." }],
    channels: ["Rapport à JP et à l'agent marketing"],
    secrets: [],
    knowledge: ["Liste des canaux et des sources", "Aucune donnée nominative d'enfant dans les rapports"]
  },
  {
    id: "A07",
    scope: "Seulement l'analyse de la concurrence : offres, prix, remplissage, marketing, forces et faiblesses de chaque concurrent ; ce qu'on copie, ce qu'on évite, où on attaque. Rapports rangés dans docs/concurrence/.",
    missions: [
      { title: "Fiche de chaque concurrent tenue à jour (offre, prix, villes, clientèle, marketing, forces et faiblesses)", when: "Une fois par mois", mode: "brouillon", state: "partiel", validation: "JP", existing: "docs/concurrence/footie-elite-2026-10.md (26 oct. 2026)", missing: "Une fiche par concurrent de nos secteurs, même gabarit" },
      { title: "Relevé du remplissage des concurrents dans nos villes (tunnel de réservation, sans s'inscrire ni payer)", when: "Une fois par mois", mode: "brouillon", state: "a_construire", validation: null, missing: "Relevé daté par ville et par groupe d'âge (Boisbriand, Mirabel, Saint-Jérôme, Terrebonne)" },
      { title: "Alerte : un concurrent ouvre un groupe filles 9-12 ans, une ville ou une offre dans nos secteurs", when: "Dès que le relevé le voit", mode: "regle", state: "a_construire", validation: null },
      { title: "Idées à copier, chacune passée au calculateur", when: "Idée retenue par JP", mode: "brouillon", state: "a_construire", validation: "JP", existing: "Calculateur de lancement" }
    ],
    reads: ["launch_scenarios"],
    writes: ["launch_scenarios", "audit_log"],
    forbidden: ["registrations", "players", "revenue_income", "revenue_expenses"],
    tools: [AUDIT, { module: "launch-calculator", fn: "computeLaunch", why: "Premier calcul d'une idée." }],
    channels: ["Web public seulement"],
    secrets: ["ANTHROPIC_API_KEY"],
    knowledge: ["Dossier « Analyse de la concurrence » (docs/concurrence/), dont Footie Elite (26 oct. 2026)", "Échelle d'offres (P2.4)", "Prix actuels de la saison", "$100M Offers (Alex Hormozi) : comparer la valeur perçue, pas seulement le prix"]
  },
  {
    id: "A08",
    scope: "Les partenaires externes : commanditaires, subventions, écoles, et les clubs à qui on vend des matchs.",
    missions: [
      { title: "Prospection des commanditaires : 100 contacts par mois en période de vente", when: "Avril à août", mode: "brouillon", state: "partiel", validation: "JP présente et signe", existing: "Commandites 2027, offres de partenariat /partenariat/[token]" },
      { title: "Rapport aux commanditaires aux 3 à 4 mois", when: "Fin automne, fin hiver, fin été", mode: "brouillon", state: "a_construire", validation: "JP", automation: "AU15" },
      { title: "Vendre les plages de match libres aux clubs : relance avec le lien de paiement direct", when: "Plage libre à 3 semaines ou moins du match", mode: "brouillon", state: "partiel", validation: "JP approuve la liste des clubs", existing: "Clubs inscrits (match_team_profiles), liens de paiement direct par plage", missing: "Liste des clubs à relancer et brouillons" },
      { title: "Approuver ou refuser les demandes de match hors catégorie", when: "Demande reçue", mode: "brouillon", state: "existe", validation: "JP", existing: "Demandes de match dans l'admin, courriel de décision" },
      { title: "Subventions et écoles (parascolaire) : échéances et dossiers", when: "Échéance d'une demande", mode: "brouillon", state: "a_construire", validation: "JP" }
    ],
    reads: ["sponsors", "sponsor_slots_2027", "sponsor_payments", "partnership_offers", "partnership_offer_options", "match_team_profiles", "match_slots", "match_slot_bookings", "match_slot_requests", "contract_registry"],
    writes: ["sponsors", "partnership_offers", "match_slot_requests", "outreach_log", "audit_log"],
    forbidden: ["players", "registrations", "player_evaluations", "lab_submissions"],
    tools: [MAIL, AUDIT, { module: "match-links", fn: "matchLinks", why: "Lien de paiement direct d'une plage." }, { module: "match-slots-repo", fn: "getSlotsWithAvailability", why: "Plages libres à vendre." }, { module: "match-slots-repo", fn: "getAllTeamProfiles", why: "Clubs déjà connus." }, { module: "sponsors-repo", fn: "getSponsors", why: "Commanditaires et leur statut." }, { module: "outreach", fn: "logOutreach", why: "Noter chaque prospection." }],
    channels: ["Courriel info@ avec Christine en copie", "Liens de paiement de plages et d'offres de partenariat"],
    secrets: ["ANTHROPIC_API_KEY"],
    knowledge: ["Dossier de commandite (P6.2)", "Prix des plages et règles d'admissibilité par équipe"]
  },
  {
    id: "A09",
    scope: "Les opérations : terrains et gymnases, plages de match côté logistique, arbitres, location de terrains, matériel et uniformes à remettre.",
    missions: [
      { title: "Arbitres : postes ouverts quand un match est vendu, invitation 2 semaines avant s'il en manque", when: "Plage vendue ; chaque jour à 15 h", mode: "regle", state: "existe", validation: null, existing: "Postes d'arbitre, cron arbitres (autoInviteReferees), page /arbitres/match/[id]", automation: "AU22" },
      { title: "Payer les arbitres après le match (dépense à payer)", when: "Lendemain du match", mode: "regle", state: "existe", validation: "JP fait le virement", existing: "getRefereesToPay, dépense « à payer »" },
      { title: "Conflits d'horaire : une plage n'est jamais vendue quand l'équipe est prise", when: "Chaque lecture de MonClubSportif", mode: "regle", state: "existe", validation: null, existing: "getSlotConflicts (même âge, déplacement, match de la plage elle-même)" },
      { title: "Réservations de terrains : contrats, versements dus, plages par site", when: "Nouveau contrat ; 7 jours avant un versement", mode: "regle", state: "partiel", validation: "Le coordonnateur confirme", existing: "venue_rentals, location de terrains au public (terrain_rentals)" },
      { title: "Uniformes et sacs à remettre à la prochaine pratique", when: "Commande payée", mode: "regle", state: "partiel", validation: null, existing: "Commandes à distribuer (getOrdersToDistribute), kits d'uniformes", missing: "Rappel au coach du groupe le jour de la pratique" },
      { title: "Matériel par site et par semaine (camps multisites)", when: "Une semaine avant chaque camp", mode: "brouillon", state: "a_construire", validation: "Coordonnateur" }
    ],
    reads: ["match_slots", "match_slot_bookings", "referees", "referee_assignments", "mcs_events", "mcs_teams", "venue_rentals", "terrains", "terrain_rentals", "shop_orders", "registration_uniform_kits", "inventory_items", "coach_activities"],
    writes: ["referee_assignments", "match_slots", "shop_orders", "registration_uniform_kits", "audit_log"],
    forbidden: ["player_evaluations", "lab_submissions", "registration_payment_plans", "employee_contracts"],
    tools: [MAIL, AUDIT, { module: "referees-repo", fn: "autoInviteReferees", why: "Inviter les arbitres quand il en manque." }, { module: "referees-repo", fn: "openPositions", why: "Ouvrir les postes d'un match vendu." }, { module: "mcs-teams-repo", fn: "getSlotConflicts", why: "Bloquer une plage déjà prise." }, { module: "shop-repo", fn: "getOrdersToDistribute", why: "Ce qu'il faut remettre aux joueuses." }, { module: "terrain-rentals-repo", fn: "getRentals", why: "Locations de terrains." }],
    channels: ["Courriel aux arbitres", "Portail des éducateurs (remises de matériel)"],
    secrets: [],
    knowledge: ["Adresses et terrains de chaque site", "Contrats de terrains (Rosemère, Terrebonne)"]
  },
  {
    id: "A10",
    scope: "Les éducateurs : recrutement, contrats, présences et heures, confirmations, remplacements, suivi de la qualité.",
    missions: [
      { title: "Présences des éducateurs : confirmation de chaque activité, relance à 24 h", when: "Fin de chaque activité ; 2 fois par jour", mode: "regle", state: "existe", validation: null, existing: "Cron presences-educateurs, coach_assignments", automation: "AU20" },
      { title: "Remplaçant pour un coach absent", when: "Absence signalée", mode: "brouillon", state: "a_construire", validation: "Le coordonnateur confirme" },
      { title: "Recrutement : besoins, candidats, convocations", when: "Poste à combler ; début de saison", mode: "brouillon", state: "partiel", validation: "JP embauche", existing: "Dossier Structure et recrutement", automation: "AU23" },
      { title: "Contrats d'embauche à signer en ligne", when: "Embauche décidée", mode: "regle", state: "existe", validation: "JP", existing: "Contrats /contrat/[token], copie signée" },
      { title: "Certifications et vérification des antécédents qui expirent", when: "60 jours avant l'expiration", mode: "regle", state: "partiel", validation: "JP", existing: "getExpiringCertifications" },
      { title: "Suivi des éducateurs : observations, rapports de fin, qualité des pratiques", when: "Chaque semaine", mode: "brouillon", state: "partiel", validation: "JP", existing: "Observations des éducateurs, rapports du portail" }
    ],
    reads: ["coaches", "coach_assignments", "coach_activities", "coach_certifications", "coach_observations", "staff_members", "recruitment_needs", "recruitment_candidates", "employee_contracts"],
    writes: ["coach_assignments", "coach_observations", "recruitment_needs", "recruitment_candidates", "audit_log"],
    forbidden: ["registrations", "registration_payment_plans", "revenue_income", "lab_submissions"],
    tools: [MAIL, AUDIT, { module: "coaches-repo", fn: "getAllAssignments", why: "Qui coache quoi." }, { module: "structure-repo", fn: "getExpiringCertifications", why: "Certifications à renouveler." }, { module: "structure-repo", fn: "getStructure", why: "Postes, besoins, candidats." }, { module: "coach-observations-repo", fn: "listObservations", why: "Suivi de chaque éducateur." }],
    channels: ["Courriel aux éducateurs", "Portail des éducateurs"],
    secrets: ["ANTHROPIC_API_KEY"],
    knowledge: ["Règle de deux adultes", "Taux horaires par type d'activité", "NAS chiffré : jamais lu par un agent"]
  },
  {
    id: "A11",
    scope: "La direction : une seule page chaque lundi qui résume tout, et la journée de JP chaque matin.",
    missions: [
      { title: "Courriel du lundi : niveau, tâches en retard, 5 priorités, indicateurs", when: "Chaque lundi à 6 h", mode: "regle", state: "existe", validation: null, existing: "Cron mandalart-lundi", automation: "AU02" },
      { title: "Report des tâches non faites au lendemain, plan réorganisé", when: "Chaque matin", mode: "regle", state: "existe", validation: null, existing: "Cron mandalart-report (mandalart-reschedule)" },
      { title: "Aujourd'hui : la prochaine action de JP et les sections du jour", when: "JP ouvre l'admin", mode: "regle", state: "existe", validation: null, existing: "/admin/aujourdhui (getTodayActions)" },
      { title: "Compiler les rapports des autres agents en une page", when: "Chaque lundi", mode: "brouillon", state: "a_construire", validation: null, missing: "Les autres agents" }
    ],
    reads: ["mandalart_tasks_state", "mandalart_tasks_custom", "mandalart_kpi_values", "mandalart_events", "mandalart_agent_state", "weekly_reviews", "audit_log"],
    writes: ["mandalart_tasks_state", "mandalart_snapshots", "audit_log"],
    forbidden: ["players", "player_evaluations", "lab_submissions", "registration_payment_plans", "employee_contracts"],
    tools: [AUDIT, { module: "mandalart-repo", fn: "getMandalartOverview", why: "Avancement du plan." }, { module: "admin-today", fn: "getTodayActions", why: "Ce que JP a à faire aujourd'hui." }, { module: "weekly-review-repo", fn: "getReviews", why: "Bilans de semaine." }],
    channels: ["Courriel à JP", "Admin"],
    secrets: [],
    knowledge: ["Le Mandalart complet (data/mandalart.json)"]
  },
  {
    id: "A12",
    scope: "MonClubSportif tenu à jour sans JP, dès qu'une joueuse paie : équipes, invitations, calendrier, photos, adversaires, présences et rappels. Règles par club (app_settings « mcs_rules »), balises du site MCS dans mcs-site-map.ts : duplicable pour un autre club.",
    missions: [
      { title: "Lire le calendrier de chaque équipe et signaler les écarts avec le site", when: "Chaque heure et à l'ouverture de l'admin", mode: "regle", state: "existe", validation: null, existing: "16 liens « Sync », cron mcs-robot (horaire) et mcs-sync, page Équipes MonClubSportif" },
      { title: "Dès le paiement : la joueuse entre dans ses équipes (groupe de pratique + équipe de matchs), le parent reçoit l'invitation, elle reçoit tout le calendrier", when: "Paiement Stripe (webhook, tout de suite) ; chaque heure pour rattraper", mode: "autonome", state: "partiel", validation: "JP active le robot après l'essai (mode assistant d'abord)", existing: "Robot mcs-robot.ts + mcs-robot-runner.ts, correspondance équipes ↔ plages et programmes dans mcs_teams, déclenché par le webhook et le cron", missing: "Compte robot à enregistrer dans l'admin puis « Activer le robot »", automation: "AU19" },
      { title: "Écrire le nom de l'adversaire sur le match dès qu'il a payé sa plage", when: "Plage de match payée (webhook) ; chaque heure", mode: "autonome", state: "partiel", validation: null, existing: "syncOpponents (formulaire du match MCS)", missing: "Activation du robot" },
      { title: "Mettre la bonne photo sur le profil de chaque jeune, par défaut", when: "À l'ajout de la joueuse ; chaque heure pour les nouvelles photos", mode: "autonome", state: "partiel", validation: null, existing: "Photos des joueuses (players.photo_url), setPicture, liste « Photos à mettre dans MonClubSportif »", missing: "Activation du robot" },
      { title: "Présences modifiables en tout temps (aucun verrou avant les matchs et les pratiques)", when: "Chaque heure", mode: "regle", state: "partiel", validation: null, existing: "unlockPresences (paramètres de l'équipe MCS)", missing: "Activation du robot" },
      { title: "Rappels aux familles qui n'ont pas mis leur présence : 48 h, 24 h, puis 2 fois le jour même", when: "Chaque heure", mode: "regle", state: "partiel", validation: null, existing: "sendPresenceReminders (lit la grille des présences MCS, un courriel par parent avec le lien de l'événement)", missing: "Activation du robot" },
      { title: "Créer ou déplacer les matchs, activités et tournois", when: "Activité créée ou modifiée sur le site", mode: "autonome", state: "a_construire", validation: "JP pour une suppression" },
      { title: "Retirer une joueuse remboursée", when: "Remboursement ou annulation", mode: "brouillon", state: "a_construire", validation: "Selon la règle du club (par défaut : JP valide chaque retrait)" },
      { title: "Lire les présences des éducateurs dans MonClubSportif pour leurs heures", when: "Après chaque activité", mode: "regle", state: "a_construire", validation: "JP pour la paie", missing: "Lecture de la grille des présences des entraîneurs" }
    ],
    reads: ["mcs_teams", "mcs_events", "mcs_sync_items", "players", "registrations", "session_program_registrations", "programs", "birth_categories", "seasons", "time_slot_templates", "match_slots", "match_slot_bookings", "coach_activities", "coach_assignments", "app_settings"],
    writes: ["mcs_teams", "mcs_events", "mcs_sync_items", "audit_log"],
    forbidden: ["registration_payment_plans", "revenue_income", "player_evaluations", "lab_submissions", "employee_contracts"],
    tools: [AUDIT, MAIL, { module: "mcs-robot-runner", fn: "runMcsRobot", why: "Faire tout ce qui manque dans MonClubSportif (ou montrer ce qu'il ferait)." }, { module: "mcs-robot-runner", fn: "sendPresenceReminders", why: "Rappels de présence dus." }, { module: "mcs-rules-repo", fn: "getMcsRules", why: "Règles du club." }, { module: "mcs-teams-repo", fn: "syncStaleTeams", why: "Relire les calendriers." }, { module: "mcs-sync", fn: "getMcsStatus", why: "Membres et événements à importer ou retirer." }, { module: "mcs-sync", fn: "markPhotoSent", why: "Cocher la photo mise sur le profil du jeune." }, { module: "mcs-robot-config", fn: "getRobotCredentials", why: "Compte robot (déchiffré côté serveur, jamais affiché)." }],
    channels: ["Calendriers iCal « Sync » (lecture)", "Site MonClubSportif avec le compte robot administrateur (écriture, formulaires)", "Courriel info@ pour les rappels de présence"],
    secrets: ["Compte robot MonClubSportif chiffré (app_settings)"],
    knowledge: ["Balises du site MonClubSportif (mcs-site-map.ts)", "Règles du club (mcs_rules)", "Correspondance des équipes MonClubSportif et des groupes du site (mcs_teams)", "Conditions d'utilisation de MonClubSportif (accord demandé à devops@)"]
  },
  {
    id: "A13",
    scope: "L'identité visuelle : qu'on reconnaisse une publication de l'académie en une seconde (couleurs, polices, gabarits, façon de filmer et de titrer).",
    missions: [
      { title: "Tenir la charte graphique Valkyria : logo, couleurs, polices, gabarits reel, carrousel, story, affiche", when: "Une fois, puis à chaque campagne", mode: "brouillon", state: "a_construire", validation: "JP approuve la charte" },
      { title: "Vérifier chaque publication contre la charte et la corriger avant que JP publie", when: "Avant chaque publication", mode: "brouillon", state: "a_construire", validation: "JP publie", existing: "Publications et réseaux /admin/reseaux (marketing_posts)" },
      { title: "Gabarits de chaque campagne (concours, bourse, entrevues, inscriptions)", when: "Nouvelle campagne", mode: "brouillon", state: "a_construire", validation: "JP" },
      { title: "Revue du fil Instagram : cohérence d'ensemble", when: "Une fois par mois", mode: "brouillon", state: "a_construire", validation: null }
    ],
    reads: ["marketing_posts", "marketing_channel_stats"],
    writes: ["marketing_posts", "audit_log"],
    forbidden: ["registrations", "registration_payment_plans", "revenue_income", "players", "player_evaluations", "lab_submissions"],
    tools: [AUDIT, { module: "marketing-posts", fn: "listPosts", why: "Publications à vérifier." }, { module: "marketing-posts", fn: "addPost", why: "Déposer une version corrigée ou un gabarit." }],
    channels: ["Brouillons de publications ; publication par JP"],
    secrets: ["ANTHROPIC_API_KEY"],
    knowledge: ["Charte graphique Valkyria (à écrire, P3.2.10)", "Logo et couleurs du site (mauve New Valkyria)", "Loi 25 : aucune photo d'enfant sans consentement à l'image"]
  }
];

export function blueprintOf(id: string): AgentBlueprint | null {
  return AGENT_BLUEPRINTS.find((b) => b.id === id) ?? null;
}

/** Garde d'accès d'un agent : une table interdite ou non listée n'est jamais servie. L'écriture implique la lecture. */
export function agentCan(id: string, table: string, op: "read" | "write"): boolean {
  const b = blueprintOf(id);
  if (!b || b.forbidden.includes(table)) return false;
  if (op === "write") return b.writes.includes(table);
  return b.reads.includes(table) || b.writes.includes(table);
}

/** Totaux pour l'écran : missions par état et par mode. */
export function blueprintSummary(list: AgentBlueprint[] = AGENT_BLUEPRINTS) {
  const missions = list.flatMap((b) => b.missions);
  const count = (f: (m: Mission) => boolean) => missions.filter(f).length;
  return {
    missions: missions.length,
    existe: count((m) => m.state === "existe"),
    partiel: count((m) => m.state === "partiel"),
    aConstruire: count((m) => m.state === "a_construire"),
    regle: count((m) => m.mode === "regle"),
    brouillon: count((m) => m.mode === "brouillon"),
    autonome: count((m) => m.mode === "autonome")
  };
}

/* ── Les agents qui tournent chaque jour (tâches programmées de l'app Claude sur le Mac de JP) ─────────────────────
 *  JP, 16 déc. 2026 : « ils manquent de contexte et d'autonomie ». Chaque agent a sa liste de tâches du jour (ce qu'il
 *  produit, où, à quelle heure), son lien avec le Mandalart (objectifs, tâches, indicateurs qu'il sert) et les
 *  permissions que JP accepte une fois (« Toujours autoriser »). Le suivi (dernier passage, production, tâche ratée)
 *  est calculé par `agents-daily.ts` et montré dans /admin/mandalart/agents et dans Aujourd'hui. */

/** Comment le site sait qu'un agent a produit sa tâche du jour. */
export type AgentOutput = "veille" | "scenariste" | "contacts" | "apprentissage" | "revue" | "courriels";

export interface DailyMission {
  /** Heure locale (Montréal), « 7 h 05 ». */
  at: string;
  title: string;
  /** Ce qu'il produit, en mots simples. */
  produces: string;
  /** Où JP le voit dans l'admin. */
  where: string;
}

export interface ScheduledAgent {
  /** Identifiant de la tâche programmée de l'app Claude. */
  taskId: string;
  name: string;
  /** Agent du contenu correspondant (bouton Arrêter de l'admin), s'il y en a un. */
  contentAgent: string | null;
  /** Case du cahier de charges (A01 à A13). */
  blueprint: AgentId;
  /** Expression cron locale (doit égaler la tâche programmée). */
  cron: string;
  schedule: string;
  /** Jours où il doit tourner (0 = dimanche) ; vide = chaque jour. */
  days: number[];
  /** Premier jour où la tâche existait (rien n'est « raté » avant). */
  since: string;
  /** Heure prévue (minutes depuis minuit) et délai après lequel la tâche du jour est ratée. */
  dueMinutes: number;
  graceMinutes: number;
  output: AgentOutput;
  /** Ce qu'il doit faire chaque fois, dans l'ordre. */
  missions: DailyMission[];
  /** Le Mandalart qu'il sert : objectifs (P3.2…), tâches (P3.2.25…) et indicateurs. */
  mandalart: { objectives: string[]; tasks: string[]; kpis: string[] };
  /** Les commandes de `scripts/agents/run.sh` qu'il lance. */
  commands: string[];
  /** Ce que JP accepte une fois dans l'app (« Toujours autoriser ») pour qu'il tourne seul. */
  permissions: string[];
}

const RUN_SH = "Bash : scripts/agents/run.sh (une seule autorisation pour toutes ses commandes)";

export const SCHEDULED_AGENTS: ScheduledAgent[] = [
  {
    taskId: "nv-agent-veille",
    name: "Veille du matin",
    contentAgent: "veille",
    blueprint: "A05",
    cron: "0 6 * * *",
    schedule: "Chaque jour à 6 h",
    days: [],
    since: "2026-12-16",
    dueMinutes: 6 * 60,
    graceMinutes: 180,
    output: "veille",
    missions: [
      { at: "6 h", title: "Lire son contexte du jour", produces: "Brief (contrainte n°1, priorités de JP, avatar, calendrier) + idées déjà proposées", where: "—" },
      { at: "6 h 05", title: "Chercher ce qui perce (soccer, soccer féminin, 3 autres sports, sources de tendances)", produces: "4 à 8 tendances et 3 à 8 percées analysées, avec leurs liens", where: "/admin/contenu/agents/vigie#veille" },
      { at: "6 h 30", title: "Tirer 3 idées pour Mélanie (la maman de Léa), sans visage", produces: "3 idées (concept, crochet, façon de filmer), au moins une d'un autre sport et une qui sert l'été 2027", where: "/admin/contenu/agents/vigie#veille" }
    ],
    mandalart: { objectives: ["P3.2", "P8.7"], tasks: ["P3.2.25", "P3.8.21", "P8.7.04"], kpis: ["publications_semaine", "abonnes_reseaux"] },
    commands: ["brief", "veille-contexte", "veille", "passage"],
    permissions: [RUN_SH, "WebSearch (recherche web)", "WebFetch (lire une page publique)"]
  },
  {
    taskId: "nv-agent-scenariste",
    name: "Scénariste",
    contentAgent: "scenariste",
    blueprint: "A05",
    cron: "0 7 * * *",
    schedule: "Chaque jour à 7 h",
    days: [],
    since: "2026-12-10",
    dueMinutes: 7 * 60,
    graceMinutes: 180,
    output: "scenariste",
    missions: [
      { at: "7 h", title: "Lire son contexte : pratique du jour, crochets C0xx, leçon d'hier, veille de 6 h, brief", produces: "—", where: "—" },
      { at: "7 h 05", title: "Écrire 3 scripts de reels d'essai (crochet × corps × un appel)", produces: "3 scripts sans visage, dont un tiré de la veille, un qui pousse l'été 2027 (prévente de février) et, le lundi, un avant-après", where: "/admin/contenu/agents/scripts" },
      { at: "7 h 10", title: "Les ranger pour le prochain tournage (lundi ou jeudi)", produces: "3 lignes du calendrier (agent « scenariste »), jamais par-dessus ce que JP a commencé", where: "/admin/contenu/agents/scripts" }
    ],
    mandalart: { objectives: ["P3.2", "P3.8"], tasks: ["P3.2.25", "P3.2.29", "P3.8.21"], kpis: ["publications_semaine", "videos_semaine", "essais_semaine"] },
    commands: ["brief", "contexte", "scenariste", "passage"],
    permissions: [RUN_SH]
  },
  {
    taskId: "nv-agent-contacts-du-jour",
    name: "Contacts du jour",
    contentAgent: "contacts",
    blueprint: "A01",
    cron: "30 7 * * *",
    schedule: "Chaque jour à 7 h 30",
    days: [],
    since: "2026-12-10",
    dueMinutes: 7 * 60 + 30,
    graceMinutes: 180,
    output: "contacts",
    missions: [
      { at: "7 h 30", title: "Bâtir la liste des 10 familles (vérifiées par nom et courriel contre les inscriptions payées)", produces: "3 familles actuelles (une amie à l'essai), 2 anciennes (été 2027), 2 essais (merci seulement), 2 prospects, 1 du réseau de Christine", where: "/admin/relances/contacts" },
      { at: "7 h 35", title: "Relire et personnaliser chaque message (sauf les essais : merci seulement)", produces: "10 messages prêts à copier, au « tu », sans prix ni offre écrite", where: "/admin/relances/contacts" }
    ],
    mandalart: { objectives: ["P3.6", "P3.1"], tasks: ["P3.6.09", "P3.6.02", "P3.1.08", "P3.8.13"], kpis: ["prospects_semaine", "essais_semaine", "retour_saison"] },
    commands: ["brief", "contacts", "contacts-contexte", "contacts-messages", "passage"],
    permissions: [RUN_SH]
  },
  {
    taskId: "nv-agent-apprentissage",
    name: "Leçon du soir",
    contentAgent: "apprentissage",
    blueprint: "A06",
    cron: "0 21 * * *",
    schedule: "Chaque jour à 21 h",
    days: [],
    since: "2026-12-10",
    dueMinutes: 21 * 60,
    graceMinutes: 180,
    output: "apprentissage",
    missions: [
      { at: "21 h", title: "Relire les réseaux branchés et relier chaque reel à son script", produces: "Vues, rétention, partages de chaque reel d'essai", where: "/admin/contenu/tableau" },
      { at: "21 h 05", title: "Écrire la leçon du jour pour le Scénariste de demain", produces: "Gagnant, crochets, formats et appels qui retiennent le mieux (jamais un chiffre inventé)", where: "/admin/contenu/agents" },
      { at: "21 h 10", title: "Faire le bilan des agents du jour", produces: "Qui a tourné, qui a produit, qui a raté (dit dans son résumé)", where: "/admin/mandalart/agents#chaque-jour" }
    ],
    mandalart: { objectives: ["P3.8", "P8.7"], tasks: ["P3.8.21", "P3.8.18", "P8.7.03"], kpis: ["publications_semaine", "abonnes_reseaux", "cout_par_prospect"] },
    commands: ["brief", "apprentissage", "bilan", "passage"],
    permissions: [RUN_SH]
  },
  {
    taskId: "nv-agent-courriels",
    name: "Courriels des familles",
    contentAgent: null,
    blueprint: "A01",
    // Premier passage du jour ; la tâche programmée tourne toutes les 10 minutes de 5 h à minuit (« */10 5-23 * * * »).
    cron: "0 5 * * *",
    schedule: "Toutes les 10 minutes, de 5 h à minuit (tant que la clé ANTHROPIC_API_KEY n'est pas dans Vercel)",
    days: [],
    since: "2026-12-17",
    dueMinutes: 5 * 60,
    graceMinutes: 14 * 60,
    output: "courriels",
    missions: [
      { at: "Chaque heure", title: "Lire info@ et sortir les courriels à rédiger (run.sh courriels-contexte)", produces: "Courriels de familles, d'éducateurs et de partenaires sans réponse, avec ce que le site sait de chaque personne et la base de connaissances", where: "/admin/communications/courriels" },
      { at: "Chaque heure", title: "Rédiger chaque réponse, puis la relire comme un autre (répond-elle vraiment ? chaque fait vient-il de la base ?)", produces: "Brouillons rangés par run.sh courriels-brouillons ; argent, confidentiel, sécurité, annulation : brouillon prudent dans les urgences de JP", where: "/admin/communications/courriels" }
    ],
    mandalart: { objectives: ["P8.5", "P4.5", "P3.6"], tasks: ["P8.5.01", "P4.5.02", "P3.6.10"], kpis: ["delai_reponse_familles", "prospects_semaine"] },
    commands: ["brief", "courriels-contexte", "courriels-brouillons", "passage"],
    permissions: [RUN_SH]
  },
  {
    taskId: "revue-hebdo-admin-newvalkyria",
    name: "Revue de la semaine (admin)",
    contentAgent: null,
    blueprint: "A11",
    cron: "0 7 * * 1",
    schedule: "Chaque lundi à 7 h",
    days: [1],
    since: "2026-12-14",
    dueMinutes: 7 * 60,
    graceMinutes: 240,
    output: "revue",
    missions: [
      { at: "7 h", title: "Relire le code ajouté dans la semaine", produces: "Doublons, pages difficiles à trouver, oublis de la recherche", where: "docs/revues/" },
      { at: "7 h 30", title: "Proposer 3 simplifications à JP", produces: "Rapport docs/revues/AAAA-MM-JJ.md + tâche « Revue de la semaine »", where: "/admin/aujourdhui" }
    ],
    mandalart: { objectives: ["P8.7"], tasks: ["P8.7.08"], kpis: ["taches_confiees"] },
    commands: ["passage"],
    permissions: ["Bash (git log, lecture du code)", "Écrire dans docs/revues/", "Bash : npx vitest run (la tâche de JP)"]
  }
];

export const scheduledAgentOf = (taskId: string) => SCHEDULED_AGENTS.find((a) => a.taskId === taskId) ?? null;

/** Ce que JP veut que chaque agent garde en tête (JP, 16 déc. 2026). Donné à chaque agent dans son brief du jour,
 *  dans cet ordre : la contrainte n°1 d'abord, puis la saison 2027-2028. À tenir à jour quand JP change de cap. */
export const JP_PRIORITIES: { title: string; detail: string; until?: string }[] = [
  { title: "Contrainte n°1 : les prospects de l'été 2027", detail: "Une machine d'acquisition qui amène assez de familles à l'essai pour remplir les 2 camps de jour d'été, Valkyria Été (soir) et la saison 2027-2028. Cible : 40 nouvelles familles intéressées et 12 essais réservés par semaine, une publication par jour.", until: "2027-02-28" },
  { title: "Une équipe qui livre sans JP", detail: "JP est absent des pratiques les semaines du 18 janv., du 1er févr. et du 15 févr. 2027 : l'équipe donne les pratiques seule. Ne jamais planifier JP comme éducateur nécessaire ces semaines-là.", until: "2027-02-28" },
  { title: "L'été 2027 se vend en février", detail: "Inscriptions de tous les programmes d'été ouvertes en février 2027 (prévente aux familles actuelles en janvier, prix hâtifs), début en mai. Tout le contenu de janvier prépare cette ouverture." },
  { title: "Saison 2027-2028 : chaque programme complet, avec liste d'attente", detail: "Chaque programme rempli à sa taille maximale, au point d'avoir des familles en liste d'attente. Jamais de surréservation : au-delà du maximum, la famille va en liste d'attente." },
  { title: "Offre de lancement 2027-2028 : l'imperméable", detail: "Les 30 premières inscrites de la saison 2027-2028 reçoivent un imperméable New Valkyria gratuit (en plus du maillot), comme le sac à dos de cette saison. On en parle sans prix." },
  { title: "Les parents, notre plus gros canal", detail: "Parrainage de l'été 2027 (25 % pour l'amie, 25 % pour la famille ; calcul dans docs/strategie/offre-parrainage-ete-2027.md) et « Amène ton amie » (n°1 annoncée le 11 janv., semaine du 25 au 31 janv. ; n°2 vers le 8 mars)." },
  { title: "Le contenu publie dès le 4 janvier 2027", detail: "Toujours 14 jours de vidéos prêtes d'avance ; tournages des Fêtes du 21 au 31 déc. ; l'avant-après est l'arme n°1 (cycle de 10 semaines depuis le 14 déc.)." }
];

/** Les règles que tous les agents suivent, sans exception. */
export const AGENT_HARD_RULES: string[] = [
  "Rien ne part tout seul : ni courriel, ni message, ni publication, ni paiement. L'agent prépare, JP ou Christine cliquent. Seule exception : les réponses d'information de l'agent des courriels, vérifiées deux fois, une fois que JP a lui-même allumé « Envoi automatique ».",
  "Aux familles de l'essai : seulement un merci de leur présence. Jamais d'offre ni de prix.",
  "Loi 25 : aucune fille reconnaissable sans l'autorisation photo de sa famille (presque aucune ne l'a) ; donc sans visage par défaut. Jamais de nom d'enfant dans le contenu public.",
  "Jamais les garçons dans le contenu.",
  "Jamais un chiffre, un lien ou une citation inventés : « — » quand on ne sait pas.",
  "Avant tout message à une famille « non inscrite » : vérifier la fille par son nom ET le courriel du parent contre les inscriptions payées.",
  "La TPS et la TVQ (14,975 %) ne sont jamais de l'argent de l'académie : tout prix, vente, profit ou paie se dit avant taxes, et les taxes à percevoir se montrent à part. L'entraînement vendu par une compagnie est taxable, même pour des enfants ; un camp seulement peut être exempté, si le comptable le confirme.",
  "Tout ce qui reste à faire pour JP devient une tâche (team_tasks), jamais une phrase perdue dans un résumé.",
  "Ne jamais afficher une clé ni un mot de passe ; ne jamais se connecter à un compte à la place de JP."
];

/** Les agents qui manquent pour des tâches que JP fait encore lui-même (JP, 16 déc. 2026). Tous en mode assistant :
 *  l'agent prépare, un humain clique. Aucun ne touche à l'argent ni n'envoie en masse sans le clic de JP. Ils partent
 *  des agents du plan (section 5 du dossier) et des missions encore vides du cahier de charges ; on les construit un à
 *  la fois, dans l'ordre, après que les 5 agents actuels tournent seuls une semaine sans faute. */
export const PROPOSED_AGENTS: { order: number; name: string; blueprint: AgentId; schedule: string; does: string; validates: string; serves: string; needs: string; existing: string }[] = [
  { order: 2, name: "Point du matin de la contrainte n°1", blueprint: "A11", schedule: "Chaque jour à 7 h 45", does: "Compare la semaine en cours aux cibles (40 prospects, 12 essais réservés, 7 publications, essais contactés en 24 h) et écrit LA chose à faire aujourd'hui pour rattraper l'écart, avec le lien.", validates: "Personne (lecture), JP décide", serves: "Contrainte n°1 · prospects_semaine, essais_semaine, publications_semaine", needs: "Une commande « point » qui lit getAcquisitionGoals et l'entonnoir des essais, et une seule tâche du jour pour JP.", existing: "Objectifs d'acquisition (acquisition-goals-repo), entonnoir des essais, rapport du lundi du contenu" },
  { order: 3, name: "Remplissage 2027-2028 et liste d'attente", blueprint: "A01", schedule: "Chaque lundi à 8 h", does: "Programme par programme : places, réinscriptions sûres et probables (sondage du bulletin), essais à convertir ; dit quels groupes seront complets, lesquels manquent de filles et à qui écrire en premier (liste montrée à JP, jamais envoyée). Compte les 30 premières inscrites pour l'imperméable.", validates: "JP approuve la liste avant tout envoi", serves: "Saison 2027-2028 complète avec liste d'attente · remplissage, retour_saison", needs: "Une commande qui lit getReturnOverview et la capacité (max_places) ; un compteur des 30 premières inscrites dès l'ouverture.", existing: "Qui revient la saison prochaine, Clientes déjà là (return-intents), capacité des plages" },
  { order: 4, name: "Essais sans perte", blueprint: "A01", schedule: "Chaque jour à 9 h", does: "Repère chaque demande d'essai pas contactée depuis 24 h, chaque essai fait sans offre préparée, chaque relance du jour 3, 7 ou 14 due ; prépare le texte à copier et la tâche de la bonne personne.", validates: "JP ou Christine envoient", serves: "P3.6.10 · essais_semaine", needs: "Une commande qui lit getTrialFunnel et prépare les textes (trialFollowUpMessages existe).", existing: "Entonnoir des essais, offre après l'essai, rappel de la veille automatique" },
  { order: 5, name: "Équipe sans JP (semaines du 18 janv., 1er et 15 févr.)", blueprint: "A10", schedule: "Le jeudi à 18 h avant chaque semaine sans JP", does: "Vérifie que chaque pratique de la semaine a 2 éducateurs dont un coach principal, que les pratiques sont prêtes (diapos déposées) et lues ; tâche de JP pour chaque trou.", validates: "JP", serves: "P8.3.08, P1.4.14 · pratiques_annulees_jp", needs: "Une commande qui lit les pratiques à venir, les assignations et la prise de connaissance.", existing: "Pratiques préparées d'avance (vert / jaune / rouge), syncCoachSchedule, alerte à moins de 2 éducateurs" }
];
