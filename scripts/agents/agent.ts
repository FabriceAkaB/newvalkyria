/**
 * Les agents du contenu lancés par les tâches programmées de l'app Claude (sur le Mac de JP, avec son abonnement,
 * sans crédit d'API). Ils écrivent dans la même base que le site (.env.local).
 *
 *   npx tsx --conditions=react-server scripts/agents/agent.ts contexte            → contexte du scénariste (JSON)
 *   npx tsx --conditions=react-server scripts/agents/agent.ts scenariste [f.json] → range les 3 scripts (ceux de f.json
 *                                                                                    réécrits par Claude, sinon sans IA)
 *   npx tsx --conditions=react-server scripts/agents/agent.ts apprentissage      → lit les réseaux et tire la leçon
 *   npx tsx --conditions=react-server scripts/agents/agent.ts contacts            → les 10 contacts du jour
 *   npx tsx --conditions=react-server scripts/agents/agent.ts avatar              → recalcule l'avatar vivant et affiche ses chiffres (Markdown)
 *   npx tsx --conditions=react-server scripts/agents/agent.ts veille-contexte     → contexte de la veille du matin (JSON)
 *   npx tsx --conditions=react-server scripts/agents/agent.ts veille f.json       → range le rapport de veille du jour
 *   npx tsx --conditions=react-server scripts/agents/agent.ts brief <tâche>        → le brief complet de l'agent (JSON) :
 *                                                       contrainte n°1, priorités de JP, avatar, calendrier, Mandalart
 *   npx tsx --conditions=react-server scripts/agents/agent.ts contacts-contexte   → les 10 contacts (sans courriel ni téléphone)
 *   npx tsx --conditions=react-server scripts/agents/agent.ts contacts-messages f.json → messages réécrits par Claude
 *   npx tsx --conditions=react-server scripts/agents/agent.ts courriels-contexte  → relit info@ et donne les courriels à rédiger
 *   npx tsx --conditions=react-server scripts/agents/agent.ts courriels-brouillons f.json → range les réponses rédigées et relues
 *                                                       (le site décide : mode assistant, interrupteur « Envoi automatique » de JP)
 *   npx tsx --conditions=react-server scripts/agents/agent.ts bilan               → l'état de chaque agent du jour
 *   npx tsx --conditions=react-server scripts/agents/agent.ts passage <tâche> ok|erreur "résumé" → note le passage
 *
 * Les tâches programmées passent par `scripts/agents/run.sh <commande>` (une seule autorisation « Toujours autoriser »
 * pour toutes les commandes) ; un fichier « - » se lit sur l'entrée standard (heredoc), sans écrire dans /tmp.
 *
 * Rien ici ne publie ni ne répond à la place de JP : ces gestes restent au clic de JP dans l'admin. Seule exception :
 * l'agent des courriels laisse partir les réponses d'information vérifiées si JP a allumé « Envoi automatique ».
 */
import { readFileSync } from "node:fs";

for (const l of readFileSync(".env.local", "utf8").split("\n")) {
  const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}

/** Lit un fichier JSON, ou l'entrée standard si le nom est « - » (heredoc de la tâche programmée). */
function readInput(file: string | undefined): string | null {
  if (!file) return null;
  return readFileSync(file === "-" ? 0 : file, "utf8");
}

/** Note le passage de la tâche programmée (suivi de /admin/mandalart/agents) ; jamais bloquant. */
async function pass(taskId: string, step: "debut" | "fin", ok: boolean, summary: string) {
  const r = await import("../../src/lib/agents-daily-repo");
  await r.recordTaskPass(taskId, { step, ok, summary }).catch((e) => console.error("(passage non noté :", e instanceof Error ? e.message : e, ")"));
}

async function main() {
  const [cmd, file, ...rest] = process.argv.slice(2);
  if (cmd === "brief") {
    const r = await import("../../src/lib/agents-daily-repo");
    console.log(JSON.stringify(await r.getAgentBrief(file ?? ""), null, 2));
    return;
  }
  if (cmd === "passage") {
    const [status, ...words] = rest;
    if (!file || !["ok", "erreur"].includes(status ?? "")) throw new Error('Usage : passage <tâche> ok|erreur "résumé"');
    await pass(file, "fin", status === "ok", words.join(" ") || (status === "ok" ? "Tâche du jour faite." : "Erreur."));
    console.log(`Passage noté pour ${file} (${status}).`);
    return;
  }
  if (cmd === "bilan") {
    const r = await import("../../src/lib/agents-daily-repo");
    const b = await r.getDailyAgentsBoard();
    for (const row of b.rows) console.log(`- ${row.agent.name} (${row.agent.schedule}) : ${row.state.label}${row.state.dueDay ? ` [${row.state.dueDay}]` : ""} · ${row.state.detail}`);
    console.log(b.alerts.length ? `${b.alerts.length} alerte(s) dans Aujourd'hui.` : "Aucune alerte.");
    console.log("https://www.newvalkyria.com/admin/mandalart/agents#chaque-jour");
    return;
  }
  if (cmd === "contacts-contexte") {
    const r = await import("../../src/lib/agents-daily-repo");
    console.log(JSON.stringify(await r.getContactsForAgent(), null, 2));
    return;
  }
  if (cmd === "contacts-messages") {
    const raw = readInput(file);
    if (!raw) throw new Error("Donne le JSON des messages : contacts-messages - (heredoc) ou un fichier.");
    const r = await import("../../src/lib/agents-daily-repo");
    const res = await r.rewriteContactMessages(JSON.parse(raw));
    console.log(`${res.changed} message(s) personnalisé(s).`);
    for (const x of res.refused) console.log(`- refusé ${x.cle} : ${x.raison}`);
    await pass("nv-agent-contacts-du-jour", "fin", true, `10 contacts prêts, ${res.changed} message(s) personnalisé(s) par Claude.`);
    return;
  }
  if (cmd === "decisions") {
    // Comment JP a déjà réglé des situations : à lire avant de lui poser une question.
    const { getDecisions } = await import("../../src/lib/jp-decisions-repo");
    return void console.log(JSON.stringify(await getDecisions(), null, 2));
  }
  if (cmd === "decision-noter") {
    // Une décision que JP vient de prendre dans une conversation : { situation, decision, why, reply, category }.
    const raw = readInput(file);
    if (!raw) throw new Error("Donne le JSON : decision-noter - (heredoc) { situation, decision, why, reply, category }.");
    const { saveDecision } = await import("../../src/lib/jp-decisions-repo");
    for (const d of [JSON.parse(raw)].flat()) {
      const saved = await saveDecision({ ...d, id: undefined, source: "conversation" });
      console.log(`Retenu : ${saved.decision}`);
    }
    return;
  }
  if (cmd === "courriels-contexte") {
    // L'agent des courriels (A01) : relit info@ d'abord, puis donne les courriels à rédiger, la base et les règles.
    const r = await import("../../src/lib/inbox-agent-repo");
    const settings = await r.getAgentSettings();
    if (settings.paused) return void console.log(JSON.stringify({ arrete: "L'agent des courriels est arrêté dans l'admin : rien à faire." }));
    const sync = await r.syncInbox().catch((e) => ({ error: String(e?.message ?? e) }));
    await r.draftPending({ max: 20 }).catch(() => null);
    const files = await r.getAgentCaseFiles(10);
    console.log(JSON.stringify({ lecture: sync, aRediger: files.courriels.length, ...files }, null, 2));
    await pass("nv-agent-courriels", "debut", true, `Boîte lue : ${files.courriels.length} courriel(s) à rédiger.`);
    return;
  }
  if (cmd === "courriels-brouillons") {
    const raw = readInput(file);
    if (!raw) throw new Error("Donne le JSON des brouillons : courriels-brouillons - (heredoc) ou un fichier.");
    const r = await import("../../src/lib/inbox-agent-repo");
    const res = await r.submitAgentDrafts(JSON.parse(raw), "Claude (tâche programmée nv-agent-courriels)");
    const sent = await r.sendReadyReplies().catch((e) => ({ sent: 0, held: String(e?.message ?? e), errors: [] }));
    console.log(`${res.saved.length} courriel(s) rangé(s) : ${res.saved.map((x) => x.status).join(", ") || "—"}.`);
    for (const x of res.refused) console.log(`- refusé ${x.id} : ${x.reason}`);
    console.log(sent.held ? `Envoi automatique : ${sent.held}` : `${sent.sent} réponse(s) envoyée(s) automatiquement.`);
    console.log("https://www.newvalkyria.com/admin/communications/courriels");
    await pass("nv-agent-courriels", "fin", true, `${res.saved.length} courriel(s) rédigé(s) et relu(s), ${res.refused.length} refusé(s).`);
    return;
  }
  const m = await import("../../src/lib/content-machine-repo");
  const core = await import("../../src/lib/content-machine");
  if (cmd === "contexte") {
    const ctx = await m.getScriptContext();
    const out = {
      consigne:
        "Écris exactement 3 scripts de reels d'essai (JSON : tableau de 3 objets). Chaque idée de référence (5 fois la normale d'abord) est réécrite pour le client idéal, spécifique plutôt que général. Accroche = le texte du crochet C0xx donné (garde son hookId), retouché au besoin. Corps = la pratique du jour (thème, exercices), seconde par seconde, 30 s. Appel = un seul geste (cta : essai, ete ou dm). Toujours sans visage reconnaissable (format : pieds-ballon, texte-ecran, titres-animes, voix-off) : lis « autorisationPhoto », c'est une règle de la Loi 25, pas une préférence. Jamais les garçons, jamais de prix, jamais de chiffre inventé, jamais de nom d'enfant. Français du Québec, tutoiement du parent. Si « veilleDuJour » existe, au moins un des 3 scripts part d'une de ses 3 idées (concept et façon de filmer gardés, crochet réécrit avec nos mots ; dans « angle », nomme l'idée de la veille et son lien). Chaque script vise UNE douleur ou UN désir de « clientIdeal » (l'avatar vivant, tiré des sondages, avis et courriels des parents) : « angle » commence par « Vise : <nom du thème> » (par exemple « Vise : La confiance »), et l'accroche ou le corps reprend un des « motsDesParents » de ce thème, sans nom ni détail qui ferait reconnaître une famille.",
      champs: { title: "court", hook: "≤ 200 caractères", hookId: "C0xx", body: "lignes « 0 à 3 s : … »", cta: "essai | ete | dm", format: "pieds-ballon | texte-ecran | titres-animes | voix-off", shots: "liste des plans", angle: "d'où vient l'idée et comment elle est réécrite", caption: "≤ 2 200 caractères, finit par l'appel et 5 mots-clics" },
      autorisationPhoto: await m.consentBrief(),
      // L'avant-après, arme n°1 (JP, 10 déc. 2026) : une fois par semaine au moins, un des 3 scripts annonce ou
      // prépare l'avant-après du cycle de 10 semaines (pieds et ballon, semaine 0 puis semaine 10).
      avantApres: await (async () => {
        const ba = await import("../../src/lib/before-after");
        const { getBeforeAfterCycle } = await import("../../src/lib/progress-videos-repo");
        const cycle = await getBeforeAfterCycle();
        const day = core.torontoDay(new Date());
        return { cycle: ba.cycleLabel(cycle, day), crochets: ba.BA_HOOKS.map((h) => h.replace("{w}", String(cycle.weeks))), anglePub: ba.BA_AD_ANGLE.replace("{w}", String(cycle.weeks)), regle: "Le lundi, un des 3 scripts est de la famille « avant-après » (format pieds-ballon) : avant la semaine 10, il annonce le défi (« On filme ses pieds aujourd'hui, on revient dans 10 semaines ») ; ensuite, il montre le résultat." };
      })(),
      // La veille du matin (6 h, nv-agent-veille) : tendances et 3 idées du jour (JP, 16 déc. 2026).
      veilleDuJour: await (await import("../../src/lib/content-agents-repo")).getVeilleForScenariste().catch(() => null),
      clientIdeal: await (await import("../../src/lib/avatar-repo")).getAvatarBrief().catch(() => core.ICP),
      appels: core.CTAS,
      formats: core.FACELESS_FORMATS,
      ...ctx,
      brouillonSansIA: core.draftScripts(ctx)
    };
    console.log(JSON.stringify(out, null, 2));
    await pass("nv-agent-scenariste", "debut", true, "Contexte du jour lu.");
    return;
  }
  if (cmd === "scenariste") {
    const raw = readInput(file);
    const drafts = raw ? JSON.parse(raw) : undefined;
    const res = await m.runScenariste({ drafts: Array.isArray(drafts) ? drafts : undefined, by: drafts ? "Claude (tâche programmée)" : "Scénariste (sans IA)" });
    console.log(res.skipped ? "Scripts du jour déjà commencés par JP : rien de remplacé." : `${res.created} scripts rangés (${res.replaced} remplacés).`);
    for (const s of res.scripts) console.log(`- ${s.hookId ?? ""} ${s.hook}`);
    if (drafts) await pass("nv-agent-scenariste", "fin", true, res.skipped ? "JP avait déjà commencé les scripts du jour : rien remplacé." : `${res.created} scripts écrits par Claude : ${res.scripts.map((x) => x.hookId).filter(Boolean).join(", ")}.`);
    return;
  }
  if (cmd === "apprentissage") {
    const { syncSocial } = await import("../../src/lib/social-board-repo");
    const sync = await syncSocial().catch((e) => ({ error: String(e?.message ?? e) }));
    const l = await m.runApprentissage();
    console.log(JSON.stringify({ lecture: sync, lecon: l }, null, 2));
    await pass("nv-agent-apprentissage", "fin", true, l?.sample ? `Leçon tirée de ${l.sample} reels (${l.rules.length} règle(s)).` : "Aucun reel publié avec des vues : pas encore de leçon.");
    return;
  }
  if (cmd === "contacts") {
    const s = await m.getDailyContacts();
    console.log(`${s.items.length} familles à joindre le ${s.day} (${Object.keys(s.done).length} déjà faites) : https://www.newvalkyria.com/admin/relances/contacts`);
    for (const c of s.items) console.log(`- ${core.contactKindLabel(c.kind)} : ${c.girl} ${c.lastName ?? ""}`.trim());
    await pass("nv-agent-contacts-du-jour", "debut", true, `${s.items.length} familles choisies.`);
    return;
  }
  if (cmd === "avatar") {
    // L'avatar vivant : recalculé, puis la section « chiffres vivants » du récit (docs/marketing/avatar-client.md).
    const repo = await import("../../src/lib/avatar-repo");
    const { avatarMarkdown } = await import("../../src/lib/avatar-core");
    const stored = await repo.refreshAvatar();
    console.log(avatarMarkdown(stored.avatar));
    return;
  }
  if (cmd === "veille-contexte") {
    const agents = await import("../../src/lib/content-agents-repo");
    // La vigie (YouTube officiel, comptes Instagram par Business Discovery) se relit chaque matin avec la veille.
    const vigie = await agents.runVigie(new Date(), { force: true }).catch((e) => ({ error: String(e?.message ?? e) }));
    console.log(JSON.stringify({ ...(await agents.getVeilleContext()), vigieDuMatin: vigie }, null, 2));
    await pass("nv-agent-veille", "debut", true, "Contexte de la veille lu.");
    return;
  }
  if (cmd === "veille") {
    if (!file) throw new Error("Donne le rapport JSON : run.sh veille - (heredoc) ou un fichier.");
    const agents = await import("../../src/lib/content-agents-repo");
    const res = await agents.saveVeilleReport(JSON.parse(readInput(file)!), { by: "Claude (tâche programmée nv-agent-veille)" });
    if (res.paused) return void console.log("La veille du matin est arrêtée dans l'admin : rien de rangé.");
    if (!res.saved) {
      console.log(`Rapport refusé : ${res.errors.join(" ")}${res.warnings.length ? ` Avertissements : ${res.warnings.join(" ")}` : ""}`);
      await pass("nv-agent-veille", "fin", false, `Rapport refusé : ${res.errors.join(" ")}`);
      process.exit(3);
    }
    const r = res.report!;
    console.log(`Rapport du ${r.day} rangé : ${r.trends.length} tendances, ${r.breakouts.length} percées, ${r.sources.length} sources, ${res.watchAdded} percée(s) à 5 fois la normale ajoutée(s) à la vigie.`);
    for (const i of r.ideas) console.log(`- ${i.title} : ${i.hook}`);
    await pass("nv-agent-veille", "fin", true, `Rapport du ${r.day} : ${r.ideas.map((i) => i.title).join(" · ")}.`);
    if (res.warnings.length) console.log(`Avertissements : ${res.warnings.join(" ")}`);
    console.log("https://www.newvalkyria.com/admin/contenu/agents/vigie#veille");
    return;
  }
  if (cmd === "decisions-bilan") {
    const g = await (await import("../../src/lib/growth-repo")).getGrowth();
    console.log(JSON.stringify({ lecons: g.lessons, decisions: g.judged, chiffres: g.readings.slice(-120), changements: g.changes }, null, 2));
    return;
  }
  if (cmd === "visibilite-contexte") {
    const v = await import("../../src/lib/visibility");
    console.log(JSON.stringify({ motsCles: v.KEYWORDS.map((k) => k.q), comptes: v.ACCOUNTS.map((a) => ({ account: a.name, liens: a.links })), forme: { ranks: [{ q: "mot-clé exact", position: "rang parmi les sites de la 1re page (un site compte une fois, sans la carte ni l'IA), null si absents", sites: ["domaines dans l'ordre"] }], social: [{ account: "nom exact", network: "instagram|facebook|tiktok|youtube", followers: 0, posts: "nombre de publications, si affiché" }], report: { summary: "3 phrases simples", networks: [{ network: "instagram", situation: "où on en est, d'après les chiffres", actions: ["2 ou 3 gestes précis"] }], google: ["2 ou 3 gestes pour monter"], pistes: ["3 à 5 pistes : quoi changer sur le site ou ailleurs, ou quoi arrêter, avec le chiffre qui le montre"] } }, derniereSemaine: await (await import("../../src/lib/visibility-repo")).getVisibility() }, null, 2));
    return;
  }
  if (cmd === "visibilite") {
    if (!file) throw new Error("Donne le relevé JSON : run.sh visibilite - (heredoc).");
    const { saveVisibility } = await import("../../src/lib/visibility-repo");
    console.log(JSON.stringify(await saveVisibility(JSON.parse(readInput(file)!))));
    return;
  }
  console.error("Commande inconnue : brief <tâche> | contexte | scenariste [f.json|-] | apprentissage | contacts | contacts-contexte | contacts-messages <f.json|-> | courriels-contexte | courriels-brouillons <f.json|-> | decisions | decision-noter <f.json|-> | veille-contexte | veille <f.json|-> | avatar | bilan | passage <tâche> ok|erreur \"résumé\"");
  process.exit(2);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error("ERREUR", e instanceof Error ? e.message : e);
    process.exit(1);
  }
);
