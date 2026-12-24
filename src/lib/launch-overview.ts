/** Coûts et entrées d'une saison par catégorie, détail au clic, et d'autres façons de faire à chaque palier (JP, 22 déc.
 *  2026 : « d'abord par catégorie, et sur chaque palier tu proposes des alternatives »). Tout est recalculé d'après ses
 *  chiffres : chaque effet dit son hypothèse, `null` = effet pas chiffrable sans l'inventer. Règles pures, testées. */

import { INVEST_CHARGE_ID, withoutInvest } from "@/lib/ceo-invest";
import { commissionCents } from "@/lib/launch-channels";
import { teamMoney } from "@/lib/launch-team";
import { SALES_TAX_RATE, STRIPE_PERCENT, dollars } from "@/lib/launch-calculator";
import { activeDiscounts, CHARGE_EVERY, chargeForSeason, isPercent, launchMoney, practicesOf, usualPrice, type LaunchData, type LaunchMoney, type SectionKey } from "@/lib/season-launch";
import type { BudgetPost, SeasonTotals } from "@/lib/season-budget";
import { jerseyOrderQuantity } from "@/lib/season-jersey";
import { keptPerFriend, loyaltyCost } from "@/lib/loyalty-box";
import { BOX_POST, chooseSupplier, landed, optionsFor, priceAt, type SupplierOption } from "@/lib/supplier-options";

export interface OverviewRow {
  label: string;
  detail: string;
  /** null = prix à trouver. */
  cents: number | null;
}
export interface Alternative {
  title: string;
  why: string;
  /** Ce que ça coûte autrement, ou le piège. */
  watch: string;
  /** Effet sur ce qui reste ; négatif = prudence ; null = pas chiffrable. */
  effectCents: number | null;
}
export interface OverviewCategory {
  key: string;
  label: string;
  side: "in" | "out";
  cents: number;
  rows: OverviewRow[];
  options: Alternative[];
  section: SectionKey;
}

const net = (c: number) => Math.round(c * (1 - STRIPE_PERCENT));
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? "s" : ""}`;

export function launchOverview(t: SeasonTotals, d: LaunchData, m: LaunchMoney): OverviewCategory[] {
  const inc = t.lines.filter((l) => l.included);
  const programs = inc.filter((l) => l.format !== "camp");
  const camps = inc.filter((l) => l.format === "camp");
  const total = (list: typeof inc) => list.reduce((s, l) => s + l.revenueCents, 0);
  const signups = programs.reduce((s, l) => s + l.count, 0);
  const campers = camps.reduce((s, l) => s + l.count, 0);
  const byProgram = (k: BudgetPost): OverviewRow[] => inc.filter((l) => l.posts?.[k]).map((l) => ({ label: l.name, detail: "", cents: l.posts![k]! }));
  const top = (k: BudgetPost) => [...inc].sort((a, b) => (b.posts?.[k] ?? 0) - (a.posts?.[k] ?? 0))[0];
  const post = (k: string) => m.posts.find((p) => p.key === k);
  const sales = m.products.filter((r) => r.salesCents > 0);
  const out: OverviewCategory[] = [];
  const add = (c: OverviewCategory) => {
    // Les plus payantes d'abord, puis celles qu'on ne peut pas chiffrer, puis les mises en garde.
    const rank = (a: Alternative) => (a.effectCents === null ? 0 : a.effectCents > 0 ? 1 : -1);
    c.options.sort((a, b) => rank(b) - rank(a) || (b.effectCents ?? 0) - (a.effectCents ?? 0));
    out.push(c);
  };

  /* ── Ce qui entre ── */
  const avg = signups ? total(programs) / signups : 0;
  const risky = [...programs].sort((a, b) => a.profitCents - b.profitCents)[0];
  add({
    key: "programmes", label: "Programmes de la saison", side: "in", section: "projets", cents: total(programs),
    rows: programs.map((l) => ({ label: l.name, detail: `${l.count} inscrites sur ${l.capacity} places`, cents: l.revenueCents })),
    options: programs.length ? [
      { title: "Vendre 25 $ plus cher", why: `La trousse et le suivi le justifient. Compté sur ${plural(signups, "inscription")}.`, watch: "Un seul prix pour toutes les villes, sinon les parents comparent.", effectCents: net(signups * 2500) },
      { title: "Remplir 2 places de plus par groupe", why: "Le terrain et les coachs sont déjà payés : presque tout reste.", watch: "Pas plus de filles par coach.", effectCents: net(Math.round(avg * 2 * programs.filter((l) => l.count + 2 <= l.capacity).length)) },
      ...(risky && programs.length > 1 ? [{ title: "Ouvrir une nouvelle ville à la fois", why: `Garder les autres en liste d'attente. « ${risky.name} » engage ${dollars((risky.posts?.field ?? 0) + (risky.posts?.coaches ?? 0))} de terrain et de coachs, qu'elle se remplisse ou non.`, watch: "Fixer d'avance le nombre qui ouvre la deuxième ville.", effectCents: null }] : []),
      { title: "Vendre l'été et l'hiver ensemble, payés par mois", why: "Chaque oui remplit aussi l'hiver, sans pub de plus.", watch: "Les paiements refusés à suivre.", effectCents: null }
    ] : []
  });
  add({
    key: "camps", label: "Camps", side: "in", section: "projets", cents: total(camps),
    rows: camps.map((l) => ({ label: l.name, detail: `${l.count} semaines-enfant sur ${l.capacity}`, cents: l.revenueCents })),
    options: camps.length ? [
      { title: "Si les camps se remplissent à moitié moins", why: `Le plan compte sur ${campers} semaines-enfant. C'est ton plus gros pari.`, watch: "Réserver le terrain et les coachs semaine par semaine, pas d'un bloc.", effectCents: -net(Math.round(total(camps) / 2)) },
      { title: "Une 2e semaine pour 1 enfant sur 10", why: "Offerte au moment de payer la première : aucune pub, aucun chandail de plus.", watch: "Seulement s'il reste des places.", effectCents: net(Math.round(total(camps) / 10)) },
      { title: "Service de garde à 25 $ la semaine, pour 1 enfant sur 5", why: "Les parents qui travaillent le cherchent, et le terrain est déjà loué.", watch: "Il faut une personne avant et après la journée : pas compté ici.", effectCents: net(Math.round(campers * 0.2) * 2500) },
      { title: "Vendre un bloc aux écoles, villes ou entreprises", why: "Un seul oui remplit une semaine.", watch: "Elles décident tôt : à proposer dès janvier.", effectCents: null }
    ] : []
  });
  const extra = d.products.find((p) => p.for === "vente" && p.sellCents !== null && p.unitCents !== null && p.sellCents > p.unitCents);
  add({
    key: "ventes", label: "Articles et options vendus en plus", side: "in", section: "trousse", cents: m.salesCents + m.planFeeCents,
    rows: [...(m.planFeeCents ? [{ label: "Frais des versements", detail: `${m.planPayments} versements`, cents: m.planFeeCents }] : []), ...sales.map((r) => ({ label: r.product.name, detail: `${r.people} vendus`, cents: r.salesCents })), ...(m.media.salesCents ? [{ label: "Média day", detail: `${m.media.girls} filles`, cents: m.media.salesCents }] : [])],
    options: [
      extra
        ? { title: `Vendre « ${extra.name} » à 1 joueuse de plus sur 10`, why: "Une case à cocher au moment de payer l'inscription.", watch: "Commander après les ventes, pas avant.", effectCents: Math.round(m.head.players * 0.1) * (net(extra.sellCents!) - extra.unitCents!) }
        : { title: "Offrir le 2e chandail au moment de payer", why: "La famille a déjà la carte en main, et l'usine fait déjà le modèle.", watch: "Mets son coût et son prix dans Trousse et articles pour voir l'effet.", effectCents: null },
      { title: "Vendre le livre souvenir aux grands-parents", why: "Le livre existe déjà : seul le 2e exemplaire coûte.", watch: "Prix de l'imprimeur encore à trouver.", effectCents: null },
      { title: "Un ensemble sac et bouteille à l'inscription", why: "Un seul prix pour les deux se vend mieux que deux petits articles séparés.", watch: "Commander d'après les ventes, avec le reste de la trousse.", effectCents: null }
    ]
  });
  add({
    key: "rabais", label: "Rabais", side: "in", section: "acquisition", cents: 0 - m.discountCents,
    rows: [
      ...(d.loyalty.on ? [{ label: "Rabais des amies amenées", detail: plural(d.loyalty.friends, "amie"), cents: 0 - loyaltyCost(d.loyalty).welcomeCents }, { label: "Familles qui prennent le rabais au lieu de la box", detail: "", cents: 0 - loyaltyCost(d.loyalty).rebateCents }] : []),
      ...activeDiscounts(d).map((x) => ({ label: x.label, detail: x.families ? plural(x.families, "famille") : "", cents: x.cents === null ? null : 0 - x.cents * x.families }))
    ],
    options: [
      { title: "Un cadeau au lieu d'un rabais", why: "Un cadeau de 20 $ peut en valoir 60 aux yeux du parent. Un rabais de 60 $ en coûte 60.", watch: "Le cadeau doit servir à sa fille.", effectCents: null },
      { title: "Récompenser en crédit sur la saison suivante", why: "L'argent reste ici, et la famille revient.", watch: "Noter le crédit dans l'espace famille.", effectCents: null },
      { title: "Un rabais qui finit à une date", why: "Les 30 premières inscrites, puis le prix régulier : il pousse à décider vite.", watch: "Tenir la date pour vrai, sinon personne n'y croit.", effectCents: null }
    ]
  });

  /* ── Ce qui sort ── */
  const field = post("terrain")?.cents ?? 0;
  const dear = top("field");
  add({
    key: "terrain", label: "Terrains et gymnases", side: "out", section: "projets", cents: field, rows: byProgram("field"),
    options: field && dear ? [
      { title: "Un seul contrat pour tous les sites", why: "Tu loues beaucoup d'heures : ça se négocie. Compté à 10 % de moins.", watch: "Demander aussi le droit d'annuler une plage vide.", effectCents: Math.round(field * 0.1) },
      { title: `Une école ou une ville partenaire pour « ${dear.name} »`, why: "Prêt du terrain contre des places offertes ou de la visibilité. C'est ton site le plus cher.", watch: "Souvent long à signer : commencer en janvier.", effectCents: dear.posts?.field ?? 0 },
      { title: "Deux groupes en même temps sur le même terrain", why: `Partager les heures de « ${dear.name} » avec un autre groupe coupe sa location en deux.`, watch: "Les parents veulent de l'espace : garder un vrai demi-terrain par groupe.", effectCents: Math.round((dear.posts?.field ?? 0) / 2) },
      { title: "S'entraîner dans les parcs, comme Footie Elite", why: "L'été, ils ne louent pas de terrain officiel. Compté à 80 % de moins : il reste un permis de la ville et des petits buts à transporter.", watch: "Demander à chaque ville si un permis et une assurance sont exigés. Prévoir la pluie, les toilettes et un plan B.", effectCents: Math.round(field * 0.8) }
    ] : []
  });
  const coaches = post("coachs")?.cents ?? 0;
  const thin = [...inc].filter((l) => l.staff && l.group && l.group / l.staff > 14).sort((a, b) => b.group! / b.staff! - a.group! / a.staff!)[0];
  add({
    key: "coachs", label: "Éducateurs", side: "out", section: "projets", cents: coaches, rows: inc.filter((l) => l.posts?.coaches).map((l) => ({ label: l.name, detail: l.staff ? `${plural(l.staff, "coach")} pour ${l.group} enfants quand c'est plein` : "", cents: l.posts!.coaches! })),
    options: coaches ? [
      ...(thin ? [{ title: `Un coach de plus à « ${thin.name} »`, why: `Quand c'est plein, il y a 1 coach pour ${Math.round(thin.group! / thin.staff!)} enfants. Trop peu pour tenir la promesse aux parents.`, watch: "À payer seulement quand le groupe dépasse la moitié.", effectCents: -Math.round((thin.posts?.coaches ?? 0) / thin.staff!) }] : []),
      { title: "Un coach principal et des assistantes", why: "Si le quart des heures passe de 40 $ à 30 $.", watch: "Le principal reste sur chaque groupe.", effectCents: Math.round(coaches * 0.25 * 0.25) },
      { title: "Payer le coach de plus seulement quand le groupe grossit", why: "Commencer à 2 coachs, ajouter le 3e à un nombre d'inscrites écrit d'avance.", watch: "Avoir la personne prête à venir.", effectCents: null },
      { title: "Subvention de salaire pour les jeunes", why: "Emplois d'été Canada paie la moitié du salaire minimum aux petites entreprises.", watch: "Fermé pour 2027 depuis le 3 décembre 2026. À préparer dès octobre 2027 pour l'été 2028.", effectCents: null }
    ] : []
  });
  const crew = teamMoney(d.team, m.head.coaches, t.coachHourlyCents ?? 0, practicesOf(t));
  add({
    key: "equipe", label: "Formation et fidélisation des coachs", side: "out", section: "coachs", cents: post("equipe")?.cents ?? 0,
    rows: [
      { label: "Heures de formation et d'évaluation", detail: `${String(crew.hours).replace(".", ",")} h pour toute l'équipe`, cents: crew.hoursCents },
      { label: "Rapport et analyse après les pratiques", detail: `${String(crew.analysisHours).replace(".", ",")} h à leur propre taux`, cents: d.team.analysis.hourlyCents === null && crew.analysisHours ? null : crew.analysisCents },
      ...[...d.team.trainings, ...d.team.evaluations, ...d.team.keep.filter((x) => x.on), ...d.team.recruit.filter((x) => x.on)].filter((x) => x.cents !== 0).map((x) => ({ label: x.label, detail: "", cents: x.cents }))
    ],
    options: [
      { title: "Filmer chaque formation une fois", why: "Une nouvelle coach l'écoute chez elle avant sa première pratique. Compté si la moitié des heures payées disparaît.", watch: "Garder au moins une rencontre sur le terrain.", effectCents: Math.round(crew.hoursCents / 2) || null },
      { title: "Former pendant la pratique", why: "Une coach observe, puis dirige un exercice avec toi : elle apprend sur des heures déjà payées.", watch: "Pas plus d'une coach en formation par groupe.", effectCents: null },
      { title: "Demander à l'association régionale", why: "Plusieurs formations d'entraîneurs sont remboursées en partie.", watch: "Vérifier avant l'inscription : rien n'est compté ici.", effectCents: null }
    ]
  });
  const stripe = t.budget.find((b) => b.key === "stripe")?.cents ?? 0;
  const salesFee = Math.round((m.salesCents + m.planFeeCents) * STRIPE_PERCENT);
  add({
    key: "autres", label: "Frais de carte, assurance et autres", side: "out", section: "projets", cents: (post("autres")?.cents ?? 0) + salesFee + m.taxFeeCents,
    rows: [
      ...(["stripe", "insurance", "other"] as const).map((k) => ({ label: k === "stripe" ? "Frais de carte des inscriptions" : k === "insurance" ? "Assurance" : "Autres coûts des programmes", detail: "", cents: t.budget.find((b) => b.key === k)?.cents ?? 0 })).filter((r) => r.cents),
      ...(salesFee ? [{ label: "Frais de carte des articles vendus", detail: "", cents: salesFee }] : []),
      ...(m.taxFeeCents ? [{ label: "Frais de carte sur la TPS et la TVQ", detail: "", cents: m.taxFeeCents }] : [])
    ],
    options: [
      ...(stripe ? [{ title: "Virement Interac pour 3 familles sur 10", why: "Aucun frais de carte sur ces paiements.", watch: "À confirmer à la main : le garder pour les paiements d'un seul coup.", effectCents: Math.round(stripe * 0.3) }] : []),
      { title: "Une seule police d'assurance pour toute l'académie", why: "Au lieu d'une par programme.", watch: "Vérifier que les nouvelles villes et les camps sont couverts.", effectCents: null },
      { title: "Le prélèvement bancaire pour les paiements mensuels", why: "Souvent moins cher qu'une carte, et une carte expirée ne bloque plus un paiement.", watch: "L'argent arrive quelques jours plus tard.", effectCents: null },
      { title: "Demander 3 soumissions d'assurance", why: "Avec les camps et les nouvelles villes, le contrat est plus gros : il se négocie.", watch: "Comparer la couverture, pas juste le prix.", effectCents: null }
    ]
  });
  const unit = (id: string) => m.products.find((r) => r.product.id === id);
  const swaps = ["boite", "chandail", "cadeau", "camp-chandail"].flatMap((id): Alternative[] => {
    const r = unit(id);
    if (!r?.product.unitCents || !r.order) return [];
    // Une boîte plus petite coûte aussi moins cher à poster.
    const postGain = (x: SupplierOption) => (x.postCents && d.delivery.mode === "postes" && d.delivery.perBoxCents ? (d.delivery.perBoxCents - x.postCents) * m.head.players : 0);
    const best = optionsFor(id)
      .filter((x) => x.url !== r.product.url && (id !== "chandail" || x.includes.length > 0 || !(unit("short")?.product.unitCents === 0)))
      .map((x) => ({ x, p: priceAt(x, r.order) }))
      .filter((y) => y.p !== null)
      // Sous le minimum, il faut payer le minimum au complet.
      .map((y) => ({ x: y.x, cost: landed({ priceCents: y.p!, shipCents: y.x.shipCents, duty: y.x.duty }).totalCents * Math.max(r.order, y.x.tiers[0][0]) }))
      .sort((a, b) => a.cost - postGain(a.x) - (b.cost - postGain(b.x)))[0];
    const gain = best ? r.costCents! - best.cost + postGain(best.x) : 0;
    return gain > 0 ? [{ title: `${r.product.name.split(" (")[0]} : passer à ${best.x.supplier}`, why: `${best.x.what}. ${best.x.trust}.${best.x.postCents && d.delivery.mode === "postes" ? " L'envoi par la poste est compté." : ""}`, watch: best.x.watch, effectCents: gain }] : [];
  });
  const gift = unit("cadeau");
  const box = unit("boite");
  add({
    key: "trousse", label: "Trousses et chandails", side: "out", section: "trousse", cents: post("trousse")?.cents ?? 0,
    rows: m.products.some((r) => r.product.unitCents !== null) ? m.products.filter((r) => r.order > 0).map((r) => ({ label: r.product.name, detail: r.product.unitCents === null ? "" : `${r.order} à ${(r.product.unitCents / 100).toFixed(2).replace(".", ",")} $`, cents: r.costCents })) : byProgram("kit"),
    options: [
      ...swaps,
      ...(gift?.product.unitCents && gift.people > 30 ? [{ title: "Le cadeau aux 30 premières inscrites seulement", why: "Il devient une raison de s'inscrire vite, au lieu d'un coût pour tout le monde.", watch: "L'annoncer clairement avant l'ouverture.", effectCents: gift.costCents! - 30 * gift.product.unitCents }] : []),
      ...(box?.product.unitCents && box.people ? [{ title: "La belle boîte aux nouvelles, une boîte simple aux autres", why: "L'effet « wow » compte le plus la première fois.", watch: "Garder un autre moment fort pour celles qui reviennent. Boîte simple non comptée.", effectCents: Math.round(box.costCents! * (1 - m.head.newcomers / box.people)) }] : []),
      { title: "Un commanditaire paie les chandails", why: "Son logo est vu à chaque match et sur chaque photo. C'est l'argument le plus fort pour lui.", watch: "Rien n'est compté avant une réponse écrite.", effectCents: unit("chandail")?.costCents || null },
      { title: "Tout commander dans un seul envoi", why: "Un seul transport et un seul dédouanement pour le chandail, la boîte et le cadeau.", watch: "Commander assez tôt : l'article le plus lent retarde tous les autres.", effectCents: null }
    ]
  });
  add({
    key: "livraison", label: "Montage et livraison", side: "out", section: "livraison", cents: post("livraison")?.cents ?? 0,
    rows: [{ label: d.delivery.mode === "postes" ? "Postes Canada" : "Livraison des boîtes", detail: plural(m.head.players, "boîte"), cents: d.delivery.mode === "pratique" ? 0 : d.delivery.perBoxCents === null ? null : d.delivery.perBoxCents * m.head.players }, ...(d.workshop.hourlyCents ? [{ label: "Montage", detail: `${Math.round(m.workshopHours)} heures`, cents: Math.round(m.workshopHours * d.workshop.hourlyCents) }] : [])],
    options: [
      { title: "Une journée de remise par ville", why: "Toutes les filles ouvrent leur boîte ensemble : un seul déplacement, et de belles vidéos.", watch: "Filmer seulement celles qui ont l'autorisation photo.", effectCents: d.delivery.mode !== "pratique" && d.delivery.perBoxCents ? d.delivery.perBoxCents * m.head.players : null },
      { title: "À la maison pour les nouvelles seulement", why: "La surprise sert surtout au premier contact.", watch: "Les autres la reçoivent à la pratique.", effectCents: d.delivery.mode !== "pratique" && d.delivery.perBoxCents ? d.delivery.perBoxCents * (m.head.players - m.head.newcomers) : null },
      { title: "Monter les boîtes avec des parents bénévoles", why: "Une soirée, de la pizza, et les familles se connaissent avant la saison.", watch: "Quelqu'un vérifie chaque prénom avant de fermer la boîte.", effectCents: Math.round(m.workshopHours * d.workshop.hourlyCents) || null }
    ]
  });
  add({
    key: "experience", label: "Expérience, bonus et média day", side: "out", section: "experience", cents: (post("experience")?.cents ?? 0) + (post("mediaday")?.cents ?? 0),
    rows: [...d.experience.map((x) => ({ label: x.label, detail: "", cents: x.cents === null ? null : x.cents * (x.per === "joueuse" ? m.head.players : x.per === "coach" ? m.head.coaches : 1) })), ...(d.mediaDay.mode === "non" ? [] : [{ label: "Média day", detail: m.media.missing.length ? "montants à trouver" : `${m.media.girls} filles`, cents: m.media.missing.length && !m.media.costCents ? null : m.media.costCents }])],
    options: [
      { title: "Un commanditaire paie le média day", why: "Son logo sur chaque photo que les familles partagent.", watch: "À proposer avant de fixer la date.", effectCents: m.media.costCents || null },
      { title: "Média day en option payante", why: "Les familles qui le veulent le paient, les filles choisies restent invitées.", watch: "Fixer un prix qui paie le photographe.", effectCents: null },
      { title: "Une pâtisserie du coin fournit les gâteaux", why: "Elle rejoint toutes nos familles pour le prix de quelques gâteaux.", watch: "Demander les allergies avant.", effectCents: null }
    ]
  });
  if (d.loyalty.on) {
    const c = loyaltyCost(d.loyalty);
    const kept = keptPerFriend(d.loyalty);
    add({
      key: "fidelite", label: "Box de Noël gagnées", side: "out", section: "acquisition", cents: c.boxesCents,
      rows: [{ label: "Box remises en décembre", detail: `${c.boxes} box`, cents: d.loyalty.boxCents === null ? null : c.boxesCents }],
      options: [
        ...(kept !== null && kept > 0 && d.loyalty.boxShare < 1 ? [{ title: "Toutes les familles prennent la box", why: `Une box coûte ${dollars(kept)} de moins que le rabais de la famille qui amène une amie.`, watch: "Montrer la vraie box au moment du choix, pas une description.", effectCents: loyaltyCost(d.loyalty).rewardCents - loyaltyCost(d.loyalty, 1).rewardCents }] : []),
        { title: "Un partenaire fournit des surprises", why: "Chaque dollar de surprise fourni baisse le coût de toutes les box.", watch: "Ne rien compter avant une réponse écrite.", effectCents: null },
        { title: "Remettre la box seulement aux familles encore inscrites", why: "Une famille partie avant décembre a déjà son rabais, mais n'aurait pas la box.", watch: "L'écrire clairement avant l'inscription.", effectCents: null },
        { title: "Commander les surprises avec la trousse", why: "Même envoi, et de plus grosses quantités.", watch: "Il faut choisir les 12 surprises avant l'été.", effectCents: null }
      ]
    });
  }
  const adRows: OverviewRow[] = [d.ads.adsCents, d.ads.retargetCents, ...d.marketing.map((x) => x.cents)].some((c) => c !== null)
    ? [{ label: "Pub", detail: "", cents: d.ads.adsCents }, { label: "Reciblage", detail: "", cents: d.ads.retargetCents }, ...d.marketing.map((x) => ({ label: x.label, detail: "", cents: x.cents }))]
    : byProgram("marketing");
  const pub = post("pub")?.cents ?? 0;
  add({
    key: "pub", label: "Pub et contenu", side: "out", section: "acquisition", cents: pub, rows: adRows,
    options: [
      { title: "Payer seulement quand une famille s'inscrit", why: "Parrainage et académies partenaires d'abord. Compté si la moitié de la pub devient inutile.", watch: "Leur part se paie sur chaque inscription : pas comptée ici.", effectCents: pub ? Math.round(pub / 2) : null },
      { title: "Une seule ville à la fois dans la pub", why: "Montréal ne te connaît pas encore : mieux vaut un message fort à un endroit que quatre faibles.", watch: "Arrêter la pub d'une ville dès qu'elle est pleine.", effectCents: null },
      { title: "Payer seulement les vidéos qui marchent déjà", why: "Une vidéo prouvée sans payer coûte moins cher par inscription qu'une vidéo inconnue.", watch: "Attendre d'avoir de vrais chiffres avant de payer.", effectCents: null }
    ]
  });
  const fees = commissionCents(d.channels, usualPrice(t));
  if (fees.total) add({
    key: "commissions", label: "Commissions de référence", side: "out", section: "acquisition", cents: fees.total,
    rows: [{ label: "Autres académies", detail: `${d.channels.goals.academies ?? 0} filles visées`, cents: fees.academies }, { label: "Nos employés", detail: `${Math.round(d.channels.employeeRate * 100)} % de la facture`, cents: fees.employes }],
    options: [
      { title: "Commission aux employés de 20 % au lieu de 30 %", why: "Encore généreux : aucun travail de plus après la référence.", watch: "Choisir avant de l'annoncer : baisser une promesse coûte la confiance.", effectCents: d.channels.employeeRate > 0.2 && fees.employes ? Math.round(fees.employes * (1 - 0.2 / d.channels.employeeRate)) : null },
      { title: "Payer en deux fois", why: "La moitié à l'inscription, la moitié si la fille est encore là après un mois.", watch: "L'écrire dès le départ.", effectCents: null },
      { title: "Offrir le choix : argent ou crédit", why: "Un crédit pour une formation ou un camp vaut plus pour eux et te coûte moins.", watch: "Toujours laisser le choix.", effectCents: null }
    ]
  });
  const equipSet = d.equipment.some((x) => x.cents !== null);
  add({
    key: "materiel", label: "Matériel", side: "out", section: "materiel", cents: post("materiel")?.cents ?? 0, rows: equipSet ? d.equipment.map((x) => ({ label: x.label, detail: "", cents: x.cents })) : byProgram("equipment"),
    options: [
      { title: "Faire poser les noms à l'usine", why: "Plus besoin de presse la première saison.", watch: "Garder quelques chandails sans nom pour les inscriptions tardives.", effectCents: d.equipment.find((x) => x.id === "presse")?.cents || null },
      { title: "Un sac de matériel par ville, commandité", why: "Un nom de commerce sur les ballons et les dossards de sa ville.", watch: "Une seule entreprise par ville.", effectCents: null },
      { title: "Partager les petits buts entre les villes", why: "Deux villes qui jouent des jours différents n'ont pas besoin de deux ensembles.", watch: "Prévoir qui les transporte.", effectCents: null }
    ]
  });
  // « Investir sur toi » a sa propre catégorie : elle sort des charges, sans être comptée deux fois.
  const others = withoutInvest(d.charges);
  const self = d.charges.find((c) => c.id === INVEST_CHARGE_ID)?.cents ?? 0;
  add({
    key: "charges", label: "Charges de l'entreprise", side: "out", section: "charges", cents: (post("charges")?.cents ?? 0) - self, rows: others.some((x) => x.cents !== null) ? others.map((c) => ({ label: c.label, detail: [isPercent(c.every) && c.cents !== null ? `${String(c.cents / 100).replace(".", ",")} ${CHARGE_EVERY.find((e) => e.key === c.every)!.label}` : c.cents !== null && c.every === "mois" ? `${dollars(c.cents)} par mois` : c.cents !== null && c.every === "an" ? `${dollars(c.cents)} par an` : "", c.note].filter(Boolean).join(". "), cents: chargeForSeason(c, d.months, m.chargeBase) })) : post("charges")?.cents ? [{ label: "Autres charges de la saison", detail: "", cents: post("charges")!.cents }] : others.map((c) => ({ label: c.label, detail: "", cents: null })),
    options: [
      { title: "Payer les abonnements à l'année", why: "Presque toujours moins cher qu'au mois.", watch: "Seulement ceux dont tu te sers chaque semaine.", effectCents: null },
      { title: "Arrêter un outil pendant 30 jours", why: "Si personne ne s'en plaint, il ne servait pas.", watch: "Sauvegarder les données avant.", effectCents: null },
      { title: "Garder un seul outil quand deux font la même chose", why: "Chaque abonnement en double se paie toute l'année.", watch: "Vérifier que rien d'important ne dépend de celui qu'on coupe.", effectCents: null }
    ]
  });
  if (self)
    add({
      key: "pdg", label: "Investir sur toi", side: "out", section: "charges", cents: self, rows: [{ label: "Formations, livres et professionnels", detail: "détail dans la section Investir sur moi", cents: self }],
      options: [
        { title: "Une seule formation à la fois", why: "La suivante se paie quand la première a changé quelque chose dans l'académie.", watch: "Écrire ce qui doit changer avant de payer.", effectCents: null },
        { title: "Le gratuit d'abord", why: "Les outils de pub offrent souvent leur propre formation sans frais.", watch: "Se donner une date pour la finir.", effectCents: null },
        { title: "Vérifier avec ton comptable ce qui est déductible", why: "Certaines formations liées au travail peuvent être déduites.", watch: "Garder chaque facture au nom de l'académie.", effectCents: null }
      ]
    });
  const need = Math.min(m.jpSalaryCents, Math.max(0, -m.leftCents));
  add({
    key: "salaire", label: "Ton salaire", side: "out", section: "argent", cents: m.jpSalaryCents, rows: [{ label: "Ton salaire pour la saison", detail: "réglé dans Plans de saison", cents: m.jpSalaryCents }],
    options: m.jpSalaryCents ? [
      ...(need ? [{ title: `Te verser ${dollars(m.jpSalaryCents - need)} d'abord, le reste ensuite`, why: "C'est le montant que la saison peut payer sans finir dans le rouge.", watch: "Le reste se verse quand les inscriptions dépassent le plan.", effectCents: need }] : []),
      { title: "Te payer par paliers d'inscriptions", why: "Ton salaire monte avec les places vendues, jamais avant.", watch: "À valider avec ton comptable : salaire ou dividendes.", effectCents: null },
      { title: "Faire payer une partie de ton salaire par les solos", why: "Tes heures de solo rapportent tout de suite, sans attendre que les groupes soient pleins.", watch: "Garder du temps pour vendre l'été.", effectCents: null },
      { title: "L'étaler sur 12 mois", why: "Une petite paie régulière au lieu d'un gros montant quand la saison ouvre.", watch: "Garder l'argent de côté dans un compte à part.", effectCents: null }
    ] : []
  });
  if (m.taxOutCents)
    add({
      key: "taxes", label: "TPS et TVQ à remettre", side: "out", section: "argent", cents: m.taxOutCents, rows: [{ label: "Taxes comprises dans tes prix", detail: "à remettre aux gouvernements", cents: m.taxOutCents }],
      options: [
        { title: "Afficher tes prix avant taxes", why: "La famille paie les taxes en plus, comme presque partout, et tu gardes ton prix au complet.", watch: "Le total payé monte de 15 % : l'annoncer clairement avant de payer.", effectCents: m.taxOutCents - Math.round(Math.round(m.revenueCents * SALES_TAX_RATE) * STRIPE_PERCENT) },
        { title: "Récupérer les taxes de tes achats", why: "Une fois inscrit, les taxes payées sur les trousses, les terrains et la pub te reviennent.", watch: "Garder chaque facture avec les numéros de taxes du fournisseur.", effectCents: null },
        { title: "Demander si les programmes d'enfants sont exonérés", why: "Certains programmes pour les 14 ans et moins le sont, selon qui les offre.", watch: "Seul ton comptable peut le confirmer.", effectCents: null }
      ]
    });
  if (d.catchUp.count && m.catchUp.totalCents)
    add({
      key: "rattrapage", label: "Rattrapage de la dernière saison", side: "out", section: "rattrapage", cents: m.catchUp.totalCents, rows: [{ label: "Ce que la dernière saison laisse à payer", detail: "liste complète dans Rattrapage", cents: m.catchUp.totalCents }],
      options: [{ title: "En payer la moitié cet été, l'autre l'hiver suivant", why: `L'été garde ${dollars(Math.round(m.catchUp.totalCents / 2))} de plus pour ouvrir les nouvelles villes.`, watch: "C'est repoussé, pas effacé. Seulement les factures qui peuvent attendre, jamais les salaires.", effectCents: null },
        { title: "Encaisser d'abord ce qu'on te doit", why: "Les versements en retard et les matchs pas payés baissent ce montant sans rien vendre de plus.", watch: "Vérifier que la famille n'a pas déjà payé autrement.", effectCents: null },
        { title: "Demander un paiement en 3 fois aux fournisseurs", why: "Un fournisseur préfère souvent une date sûre à une facture qui traîne.", watch: "L'obtenir par écrit et tenir chaque date.", effectCents: null }]
    });
  // Du plus gros montant au plus petit (JP, 22 déc. 2026), dépenses comme revenus, détail compris ; un montant à trouver
  // va à la fin. Les rabais, qui enlèvent de l'argent aux revenus, viennent après ce qui en rapporte.
  for (const c of out) c.rows.sort((a, b) => Math.abs(b.cents ?? 0) - Math.abs(a.cents ?? 0) || Number(a.cents === null) - Number(b.cents === null));
  return (["in", "out"] as const).flatMap((side) => out.filter((c) => c.side === side).sort((a, b) => b.cents - a.cents));
}

export interface BoxSimulation {
  id: string;
  label: string;
  boxCents: number;
  postCents: number;
  /** Toute la trousse d'une joueuse, boîte et envoi compris. */
  girlCents: number;
  ordered: number;
  /** Boîtes commandées (minimum du fournisseur compris) et envoi à chaque joueuse. */
  totalCents: number;
  leftCents: number;
  estimate: boolean;
}
/** Estimation du 22 déc. 2026, en attendant les soumissions. */
export const EMBLEM_BOX_CENTS = 4500;

/** La boîte de la saison : un fournisseur, l'écusson (estimation), ou rien de reconnu. */
export const currentBox = (d: Pick<LaunchData, "products">): string | null => {
  const p = d.products.find((x) => x.id === "boite");
  return p?.buy?.optionId ?? (p?.unitCents === EMBLEM_BOX_CENTS ? "ecusson" : null);
};

/** Passer à une autre boîte : son prix, sa quantité et son envoi suivent ; tout le reste de la trousse ne bouge pas.
 *  `players` = les joueuses à équiper. */
export function chooseBox(d: LaunchData, id: string, players: number): Pick<LaunchData, "products" | "delivery"> {
  // On repart sans le minimum du fournisseur d'avant.
  const free = d.products.map((p) => (p.id === "boite" ? { ...p, qty: null, buy: null } : p));
  const x = optionsFor("boite").find((o) => o.id === id);
  if (!x && id !== "ecusson") return { products: d.products, delivery: d.delivery };
  const products = x
    ? chooseSupplier(free, "boite", x, jerseyOrderQuantity(players))
    : free.map((p) => (p.id === "boite" ? { ...p, unitCents: EMBLEM_BOX_CENTS, estimate: true, supplier: "", url: "", quality: "Concept 1 : coffret en forme de l'écusson, deux étages", note: "Estimation, pas une soumission. Moule du relief en plus, prix inconnu." } : p));
  return { products, delivery: d.delivery.mode === "pratique" ? d.delivery : { mode: "postes", perBoxCents: x ? (x.postCents ?? null) : BOX_POST.ecusson, estimate: true } };
}

/** La même saison avec chaque boîte dont on a un prix, envoyée comme choisi (JP, 22 déc. 2026). */
export function simulateBoxes(t: SeasonTotals, d: LaunchData, weeks: Record<string, number>, facts: Parameters<typeof launchMoney>[3]): BoxSimulation[] {
  if (!d.products.some((p) => p.id === "boite")) return [];
  const players = launchMoney(t, d, weeks, facts).head.players;
  const run = (id: string, label: string): BoxSimulation => {
    const m = launchMoney(t, { ...d, ...chooseBox(d, id, players) }, weeks, facts);
    const b = m.products.find((r) => r.product.id === "boite")!;
    const postCents = d.delivery.mode === "pratique" ? 0 : (chooseBox(d, id, players).delivery.perBoxCents ?? 0);
    return { id, label, boxCents: b.product.unitCents ?? 0, postCents, girlCents: m.kitCents, ordered: b.order, totalCents: (b.costCents ?? 0) + postCents * m.head.players, leftCents: m.leftCents, estimate: id === "ecusson" };
  };
  return [...optionsFor("boite").filter((x) => x.tiers.length && x.postCents).map((x) => run(x.id, `${x.what} (${x.supplier})`)), run("ecusson", "Concept 1 : l'écusson")].sort((a, b) => b.leftCents - a.leftCents);
}

/** Les idées les plus payantes, une par catégorie. */
export const bestMoves = (list: OverviewCategory[], n = 3): (Alternative & { category: string })[] =>
  list
    .flatMap((c) => c.options.filter((o) => (o.effectCents ?? 0) > 0).slice(0, 1).map((o) => ({ ...o, category: c.label })))
    .sort((a, b) => b.effectCents! - a.effectCents!)
    .slice(0, n);
