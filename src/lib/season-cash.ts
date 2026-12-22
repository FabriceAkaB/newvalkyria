import type { LaunchMoney } from "@/lib/season-launch";

/** Résumé de l'argent d'une saison en mots de tous les jours (JP, 22 déc. 2026). Règles pures, testées. */

/** Ce que JP peut vraiment se verser : jamais plus que ce que la saison laisse. Négatif = même sans salaire, il manque. */
export function splitPay(leftCents: number, wantCents: number): { payCents: number; leftCents: number } {
  const available = leftCents + wantCents;
  const payCents = Math.min(wantCents, Math.max(0, available));
  return { payCents, leftCents: available - payCents };
}

export interface Part {
  key: "cout" | "toi" | "avant" | "taxes" | "reste";
  label: string;
  dollars: number;
}

/** Où va chaque tranche de 100 $ ; la somme fait toujours 100. `null` quand la saison ne couvre pas ses coûts. */
export function per100(m: Pick<LaunchMoney, "revenueCents" | "costCents" | "taxOutCents" | "leftCents" | "jpSalaryCents"> & { catchUp: { totalCents: number } }): Part[] | null {
  const pay = splitPay(m.leftCents, m.jpSalaryCents);
  if (m.revenueCents <= 0 || pay.leftCents < 0) return null;
  const raw: [Part["key"], string, number][] = [
    ["cout", "pour faire rouler la saison", m.costCents],
    ["toi", "pour toi", pay.payCents],
    ["avant", "pour la dernière saison", m.catchUp.totalCents],
    ["taxes", "pour les taxes", m.taxOutCents],
    ["reste", "dans la boîte", pay.leftCents]
  ];
  const exact = raw.map(([key, label, cents]) => ({ key, label, x: (cents / m.revenueCents) * 100 }));
  const parts = exact.map((p) => ({ key: p.key, label: p.label, dollars: Math.floor(p.x), rest: p.x - Math.floor(p.x) }));
  // Les dollars perdus à l'arrondi vont aux plus grands restes.
  let missing = 100 - parts.reduce((s, p) => s + p.dollars, 0);
  for (const p of [...parts].sort((a, b) => b.rest - a.rest)) if (missing-- > 0) p.dollars++;
  return parts.filter((p) => p.dollars > 0).map(({ key, label, dollars }) => ({ key, label, dollars }));
}
