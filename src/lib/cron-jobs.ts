/** Les tâches automatiques du site (une seule liste) : leur heure chez Vercel, la fenêtre pendant laquelle un passage
 *  de secours ne refait rien (Vercel a déjà roulé) et le délai après lequel « Aujourd'hui » alerte JP.
 *  Deux déclencheurs indépendants : Vercel Cron (vercel.json) et, 20 minutes plus tard, Supabase (pg_cron + pg_net,
 *  migration 20261135). Le 2e ne fait rien si le 1er a roulé. Pur, testé (cron-jobs.test.ts). */

/** `vercel: []` (22 déc. 2026) : tâche horaire lancée seulement par le secours Supabase. La formule gratuite de Vercel refuse toute
 *  mise en ligne qui contient une tâche plus fréquente qu'une fois par jour. */
export const CRON_JOBS = {
  "mcs-robot": { label: "Courriels programmés et robot MonClubSportif (chaque heure)", vercel: [] as string[], backup: ["25 * * * *"], windowMinutes: 50, maxGapHours: 2 },
  "charge-installments": { label: "Prélèvement des versements (chaque nuit)", vercel: ["0 4 * * *"], backup: ["20 4 * * *"], windowMinutes: 600, maxGapHours: 26 },
  "mandalart-lundi": { label: "Courriel Mandalart du lundi", vercel: ["0 11 * * 1"], backup: ["20 11 * * 1"], windowMinutes: 600, maxGapHours: 7 * 24 + 3 },
  pratiques: { label: "Éducateurs d'après MonClubSportif et rappel des pratiques à préparer (8 h et 16 h)", vercel: ["0 13 * * *", "0 21 * * *"], backup: ["20 13 * * *", "20 21 * * *"], windowMinutes: 180, maxGapHours: 15 },
  "presences-educateurs": { label: "Rappel des présences aux éducateurs", vercel: ["0 14 * * *", "0 23 * * *"], backup: ["20 14 * * *", "20 23 * * *"], windowMinutes: 180, maxGapHours: 17 },
  "mandalart-report": { label: "Report des tâches Mandalart (chaque matin)", vercel: ["0 9 * * *"], backup: ["20 9 * * *"], windowMinutes: 600, maxGapHours: 26 },
  "mcs-sync": { label: "Relecture des calendriers MonClubSportif (chaque matin)", vercel: ["0 10 * * *"], backup: ["20 10 * * *"], windowMinutes: 600, maxGapHours: 26 },
  arbitres: { label: "Invitation des arbitres (chaque jour)", vercel: ["0 15 * * *"], backup: ["20 15 * * *"], windowMinutes: 600, maxGapHours: 26 },
  reseaux: { label: "Lecture des réseaux sociaux pour le tableau de bord du contenu (chaque matin, 7 h)", vercel: ["0 12 * * *"], backup: ["20 12 * * *"], windowMinutes: 600, maxGapHours: 26 },
  courriels: { label: "Agent des courriels : lecture d'info@ et réponses préparées (chaque heure)", vercel: [] as string[], backup: ["55 * * * *"], windowMinutes: 50, maxGapHours: 3 }
} as const;

/** Tout ce que fait chaque tâche automatique, en mots simples (JP, 8 déc. 2026 : « toutes les automatisations stockées
 *  quelque part »). Affiché dans Communications › Messages et tâches programmés. Une nouvelle automatisation ajoutée
 *  dans une route api/cron/* s'écrit aussi ici (le test vérifie que chaque tâche a sa liste). */
export const CRON_DOES: Record<keyof typeof CRON_JOBS, string[]> = {
  "mcs-robot": [
    "Envoie les courriels et les publications MonClubSportif programmés",
    "Page de liens de JP Coach : une seule tâche à JP dit combien de personnes attendent un mot ; une fille dont le parent n'a pas fini depuis 30 minutes entre dans les prospects de l'académie (aucun courriel ne part)",
    "Invitations de match aux clubs : relance à 24 h, 2 jours et 4 jours, au 5e jour la plage passe au club suivant, et le cycle recommence tant que personne n'a payé",
    "Plages de match réservées pour un club : la veille de la date limite (5 jours avant le match si aucune date), une tâche et un courriel à Christine si le club n'a pas payé ; la plage reste réservée",
    "Fête d'un membre de l'équipe dans 2 jours : courriel à JP et à Christine (jamais à la personne fêtée)",
    "Envoi de masse (5 courriels ou plus) : Christine reçoit un seul exemplaire",
    "Tournois : une place pas payée à la date limite passe à la famille suivante",
    "Relances des sondages aux familles (2, 5 et 7 jours)",
    "Le matin d'un essai réservé par la page d'une académie partenaire (7 h à midi) : l'heure, le lieu, arriver 20 minutes avant et l'uniforme en cadeau",
    "Rappel de l'essai la veille (16 h) : quand, où, quoi apporter, bouton pour confirmer ; noté dans l'entonnoir des essais",
    "Accueil des nouvelles familles (30 premiers jours, si activé)",
    "Courriels refusés rangés pour Aujourd'hui",
    "Robot MonClubSportif : équipes, invitations, calendrier, photos ; qui est dans quelle équipe (aux 3 heures)",
    "Présences du jour et du soir lues dans MonClubSportif",
    "À 22 h et 23 h, vérification du soir : éducateurs présents ou pas, rapports manquants, en retard ou près de leur limite de 3 jours, et budget paie ; un relevé par jour dans Suivi du soir",
    "Vidéo du match pas encore chez les parents 6 h après le match : tâche pour JP, cochée toute seule à la publication",
    "À 23 h : présence exacte de chaque fille pour son bulletin, relue dans toutes les pratiques de MonClubSportif depuis le début de la période",
    "Rappels des tâches confiées (la veille, puis aux 2 jours) et liste du mois le 1er",
    "Invitations à l'avancé (absences annoncées) et ajout des « oui » dans MonClubSportif",
    "Demandes de vidéos de progression du jour (tâche cochée toute seule)",
    "Rappel aux éducateurs de noter les exercices, avis « rapport fini »",
    "Résumé du jour aux parents à 18 h et message de la semaine (si activé)",
    "Anniversaires des filles : à 7 h, un message pré-autorisé créé pour chaque nouvelle fille et refait avec ses données du jour ; le jour de sa fête, entre 8 h et 20 h, il part au parent (une fois par année)",
    "Anniversaires des éducateurs : le mot de l'académie part le matin de leur fête ; le parent est prévenu 7 jours avant et choisit le jour (avant, le jour même ou après) ; gâteaux des filles : 7 jours avant la pratique où on la fête, la commande part au commerce ou une tâche avec la liste arrive (chaque envoi seulement s'il est coché dans Anniversaires) ; un courriel de fête pas parti se voit dans Aujourd'hui",
    "Terrains : le lendemain de la fin d'un contrat, à 10 h, un merci part tout seul au gestionnaire (une seule fois, Christine en copie, avec la photo de groupe si JP en a déposé une) ; courriel du gestionnaire inconnu 14 jours avant la fin : une tâche",
    "Vidéos Veo rangées et copiées dans notre stockage",
    "Machine à contenu : publie les reels d'essai Instagram que JP a approuvés (jamais avant le 14 déc. 2026, seulement si la permission de publier est activée) et prépare une réponse pour chaque nouveau commentaire ou message (rien ne part sans un clic)",
    "Publicateur multi-réseaux : publie aussi sur Facebook (Reels), YouTube (Shorts) et TikTok (brouillon dans l'appli tant que l'app TikTok n'est pas vérifiée) les vidéos que JP a approuvées, seulement sur les réseaux qu'il a activés"
  ],
  "charge-installments": ["Prélève les versements dus (programmes et saison)", "Rappel 3 jours avant le 2e versement des programmes garçons", "Versement refusé : lien à la famille pour payer avec une autre carte", "Relit Stripe : les frais et les remboursements de chaque mois deviennent des dépenses, et le dossier financier montre ce qui est vraiment déposé en banque"],
  "mandalart-lundi": ["Courriel Mandalart du lundi et instantané de la semaine", "Résumé de la boîte à idées (s'il y en a eu)", "Rappel du bilan de la semaine"],
  pratiques: [
    "Prochaine saison : chaque semaine, la tâche « réservations de la semaine » de l'ouverture des ventes au début de la saison ; rien n'est envoyé",
    "Gym de JP : chaque semaine, la tâche « te peser et lire ton bilan », cochée toute seule à la pesée",
    "Commanditaires : la prochaine attention (post, merci, invitation, chiffres) dans les tâches de JP ; rien ne leur est envoyé",
    "Filet de sécurité des courriels programmés (8 h et 16 h)",
    "Éducateurs assignés d'après MonClubSportif ; moins de 2 = tâche et courriel à JP",
    "Rappel de la veille aux éducateurs (16 h)",
    "Équipes et capitaines préparés 3 jours d'avance",
    "Points Valkyria : rappel 21 jours avant la fin de saison, cadeau par défaut après",
    "Accueil des familles : appel du 7e jour et sondage des 30 jours (tâches)",
    "Commande des maillots de la saison (tâche 45 jours avant)",
    "Vœux des Fêtes et de la nouvelle année : une tâche pour les relire et les valider ; rien ne part sans le clic de JP",
    "Académies partenaires : une tâche à JP quand une part est à verser, ou quand une offre est sans réponse depuis 4 jours"
  ],
  "presences-educateurs": ["Rappel aux éducateurs d'entrer les présences de leurs pratiques", "Rapport près de sa limite de 3 jours : un courriel à l'éducateur, une fois par rapport (seulement si JP l'a allumé dans Suivi du soir)"],
  "mandalart-report": ["Reporte au lendemain les tâches Mandalart pas faites (sauf celles à date fixe)"],
  "mcs-sync": ["Relit tout le calendrier de la saison dans MonClubSportif (pratiques données, à venir, annulées)"],
  arbitres: ["Invite les arbitres aux matchs à venir qui n'en ont pas encore"],
  reseaux: [
    "Recalcule l'avatar client vivant : toutes les voix des parents (sondages, avis, boîte à idées, courriels des familles, problèmes des parents) rangées par douleur, désir et frein, avec leurs mots exacts sans nom d'enfant, et les chiffres des inscriptions (âges, villes, programmes, enfants, d'où elles viennent) ; le Scénariste, la veille, les Contacts du jour et les pubs le lisent (/admin/acquisition/avatar)",
    "Lit Instagram, Facebook, YouTube et TikTok branchés : abonnés du jour, publications, vues, % qui restent, enregistrements et partages",
    "Relie les publications au calendrier 90 jours (le crochet retrouvé dans la légende) pour trouver le crochet gagnant",
    "Relit ce qui cartonne chez les comptes de référence (Instagram)",
    "Lit aussi les comptes personnels de JP une fois branchés (Espace JP › Ma marque), gardés à part de l'académie",
    "Une tâche de JP pour chaque réseau pas encore branché, cochée toute seule une fois branché",
    "Machine à contenu : la leçon des reels publiés (ce qui retient le mieux), les 3 scripts du jour sans IA (réécrits par la tâche programmée de l'app Claude quand le Mac est ouvert) et les 10 contacts du jour",
    "Le lundi : la vigie internationale (vidéos de soccer à 5 fois la normale de leur compte aux États-Unis, en Angleterre, en Espagne, au Brésil et en France, par la recherche YouTube et les comptes Instagram suivis ; JP choisit 2 concepts pour le labo) et le rapport du lundi du contenu (abonnés contre le rythme, gagnant, règle des 100, réserve, une décision dans les tâches de JP)",
    "Chaque matin : garde chaque publication lue 72 h après sa sortie (verdicts du labo des formats)",
    "Décisions et résultats : note les chiffres du jour (visites, temps passé, essais, inscriptions, abonnés), ce qui a changé sur le site, compare avant et après chaque décision, et crée une tâche quand un verdict tombe"
  ],
  courriels: [
    "Lit la boîte info@ (10 derniers jours) et garde les courriels de familles, d'éducateurs et de partenaires sans réponse ; jamais les infolettres, avis automatiques ni nos propres envois",
    "Reconnaît la famille (inscriptions, horaire MonClubSportif, derniers envois) et prépare la réponse à partir de la base de connaissances de l'académie, puis la relit (répond-elle vraiment ? chaque fait vient-il de la base ?)",
    "Range chaque courriel par type (problème technique, paiement, matchs, inscriptions, horaire, absences, éducateurs, partenaires, fournisseurs, avis) et pose l'étiquette Gmail « NV/… » dans info@",
    "Familles, éducateurs et prospects : la réponse vérifiée part seule, de 5 h à minuit tous les jours, dans le même fil : 5 minutes après un premier message, 3 minutes au deuxième, puis presque tout de suite (2 à 3 minutes si la réponse est longue) ; un courriel de la nuit reçoit sa réponse tôt le matin ; plainte ou santé envoyée seule = tâche de suivi pour JP",
    "Partenaires, commanditaires et clubs : réponse prête, JP ou Christine l'envoient d'un clic. Tout ce qui touche l'argent, les finances, nos projets, les accès ou une autre personne, plus la sécurité, une annulation ou une réponse pas certaine : dans les urgences de JP, rien ne part",
    "En plus du passage de chaque heure, un passage rapide toutes les 2 minutes (Supabase, « nv-courriels-rapide ») relit les 2 derniers jours et envoie ce qui est prêt",
    "Un courriel répondu dans Gmail sort de la file tout seul ; le texte des courriels est effacé après 120 jours (Loi 25)"
  ]
};

export type CronName = keyof typeof CRON_JOBS;
export const CRON_NAMES = Object.keys(CRON_JOBS) as CronName[];
export const cronPath = (name: CronName) => `/api/cron/${name}`;

/** Le passage de secours ne refait rien si la tâche a déjà roulé dans sa fenêtre. */
export function backupShouldSkip(name: CronName, lastOkRunAt: string | null, now: Date): boolean {
  if (!lastOkRunAt) return false;
  return now.getTime() - Date.parse(lastOkRunAt) < CRON_JOBS[name].windowMinutes * 60_000;
}

export interface CronRunRow {
  name: string;
  source: string;
  ok: boolean;
  ran_at: string;
}

export interface CronAlert {
  name: CronName;
  label: string;
  detail: string;
}

/** Tâches en retard (aucun passage réussi depuis plus que leur délai) et refus du secret Vercel (CRON_SECRET absent ou différent). */
export function cronAlerts(runs: CronRunRow[], now: Date, watchingSince: string | null): CronAlert[] {
  const out: CronAlert[] = [];
  for (const name of CRON_NAMES) {
    const job = CRON_JOBS[name];
    const mine = runs.filter((r) => r.name === name);
    const lastOk = mine.filter((r) => r.ok).map((r) => r.ran_at).sort().at(-1) ?? null;
    const since = lastOk ?? watchingSince;
    if (since && now.getTime() - Date.parse(since) > job.maxGapHours * 3_600_000) {
      const hours = Math.round((now.getTime() - Date.parse(since)) / 3_600_000);
      out.push({ name, label: job.label, detail: lastOk ? `Aucun passage depuis ${hours} h.` : `Jamais roulé depuis la mise en place de la surveillance (${hours} h).` });
    }
    const lastVercel = mine.filter((r) => r.source === "vercel").sort((a, b) => a.ran_at.localeCompare(b.ran_at)).at(-1);
    if (lastVercel && !lastVercel.ok && now.getTime() - Date.parse(lastVercel.ran_at) < 26 * 3_600_000) {
      out.push({ name, label: job.label, detail: "Vercel appelle la tâche mais son secret est refusé : CRON_SECRET à vérifier dans Vercel (le secours Supabase prend le relais)." });
    }
  }
  return out;
}
