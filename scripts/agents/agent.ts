/**
 * Les agents du contenu lancés par les tâches programmées de l'app Claude (sur le Mac de JP, avec son abonnement,
 * sans crédit d'API). Ils écrivent dans la même base que le site (.env.local).
 *
 *   npx tsx --conditions=react-server scripts/agents/agent.ts contexte            → contexte du scénariste (JSON)
 *   npx tsx --conditions=react-server scripts/agents/agent.ts scenariste [f.json] → range les 3 scripts (ceux de f.json
 *                                                                                    réécrits par Claude, sinon sans IA)
 *   npx tsx --conditions=react-server scripts/agents/agent.ts apprentissage      → lit les réseaux et tire la leçon
 *   npx tsx --conditions=react-server scripts/agents/agent.ts contacts            → les 10 contacts du jour
 *   npx tsx --conditions=react-server scripts/agents/agent.ts veille-contexte     → contexte de la veille du matin (JSON)
 *   npx tsx --conditions=react-server scripts/agents/agent.ts veille f.json       → range le rapport de veille du jour
 *
 * Rien ici ne publie, n'envoie de courriel ni ne répond : ces gestes restent au clic de JP dans l'admin.
 */
import { readFileSync } from "node:fs";

for (const l of readFileSync(".env.local", "utf8").split("\n")) {
  const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}

async function main() {
  const [cmd, file] = process.argv.slice(2);
  const m = await import("../../src/lib/content-machine-repo");
  const core = await import("../../src/lib/content-machine");
  if (cmd === "contexte") {
    const ctx = await m.getScriptContext();
    const out = {
      consigne:
        "Écris exactement 3 scripts de reels d'essai (JSON : tableau de 3 objets). Chaque idée de référence (5 fois la normale d'abord) est réécrite pour le client idéal, spécifique plutôt que général. Accroche = le texte du crochet C0xx donné (garde son hookId), retouché au besoin. Corps = la pratique du jour (thème, exercices), seconde par seconde, 30 s. Appel = un seul geste (cta : essai, ete ou dm). Toujours sans visage reconnaissable (format : pieds-ballon, texte-ecran, titres-animes, voix-off) : lis « autorisationPhoto », c'est une règle de la Loi 25, pas une préférence. Jamais les garçons, jamais de prix, jamais de chiffre inventé, jamais de nom d'enfant. Français du Québec, tutoiement du parent. Si « veilleDuJour » existe, au moins un des 3 scripts part d'une de ses 3 idées (concept et façon de filmer gardés, crochet réécrit avec nos mots ; dans « angle », nomme l'idée de la veille et son lien).",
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
      clientIdeal: core.ICP,
      appels: core.CTAS,
      formats: core.FACELESS_FORMATS,
      ...ctx,
      brouillonSansIA: core.draftScripts(ctx)
    };
    console.log(JSON.stringify(out, null, 2));
    return;
  }
  if (cmd === "scenariste") {
    const drafts = file ? JSON.parse(readFileSync(file, "utf8")) : undefined;
    const res = await m.runScenariste({ drafts: Array.isArray(drafts) ? drafts : undefined, by: drafts ? "Claude (tâche programmée)" : "Scénariste (sans IA)" });
    console.log(res.skipped ? "Scripts du jour déjà commencés par JP : rien de remplacé." : `${res.created} scripts rangés (${res.replaced} remplacés).`);
    for (const s of res.scripts) console.log(`- ${s.hookId ?? ""} ${s.hook}`);
    return;
  }
  if (cmd === "apprentissage") {
    const { syncSocial } = await import("../../src/lib/social-board-repo");
    const sync = await syncSocial().catch((e) => ({ error: String(e?.message ?? e) }));
    const l = await m.runApprentissage();
    console.log(JSON.stringify({ lecture: sync, lecon: l }, null, 2));
    return;
  }
  if (cmd === "contacts") {
    const s = await m.getDailyContacts();
    console.log(`${s.items.length} familles à joindre le ${s.day} (${Object.keys(s.done).length} déjà faites) : https://www.newvalkyria.com/admin/relances/contacts`);
    for (const c of s.items) console.log(`- ${core.contactKindLabel(c.kind)} : ${c.girl} ${c.lastName ?? ""}`.trim());
    return;
  }
  if (cmd === "veille-contexte") {
    const agents = await import("../../src/lib/content-agents-repo");
    // La vigie (YouTube officiel, comptes Instagram par Business Discovery) se relit chaque matin avec la veille.
    const vigie = await agents.runVigie(new Date(), { force: true }).catch((e) => ({ error: String(e?.message ?? e) }));
    console.log(JSON.stringify({ ...(await agents.getVeilleContext()), vigieDuMatin: vigie }, null, 2));
    return;
  }
  if (cmd === "veille") {
    if (!file) throw new Error("Donne le fichier JSON du rapport : agent.ts veille /tmp/nv-veille-rapport.json");
    const agents = await import("../../src/lib/content-agents-repo");
    const res = await agents.saveVeilleReport(JSON.parse(readFileSync(file, "utf8")), { by: "Claude (tâche programmée nv-agent-veille)" });
    if (res.paused) return void console.log("La veille du matin est arrêtée dans l'admin : rien de rangé.");
    if (!res.saved) {
      console.log(`Rapport refusé : ${res.errors.join(" ")}${res.warnings.length ? ` Avertissements : ${res.warnings.join(" ")}` : ""}`);
      process.exit(3);
    }
    const r = res.report!;
    console.log(`Rapport du ${r.day} rangé : ${r.trends.length} tendances, ${r.breakouts.length} percées, ${r.sources.length} sources, ${res.watchAdded} percée(s) à 5 fois la normale ajoutée(s) à la vigie.`);
    for (const i of r.ideas) console.log(`- ${i.title} : ${i.hook}`);
    if (res.warnings.length) console.log(`Avertissements : ${res.warnings.join(" ")}`);
    console.log("https://www.newvalkyria.com/admin/contenu/agents/vigie#veille");
    return;
  }
  console.error("Commande inconnue : contexte | scenariste [fichier.json] | apprentissage | contacts | veille-contexte | veille fichier.json");
  process.exit(2);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error("ERREUR", e instanceof Error ? e.message : e);
    process.exit(1);
  }
);
