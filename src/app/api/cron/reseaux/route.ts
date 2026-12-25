import { NextResponse } from "next/server";

import { cronGate } from "@/lib/cron-gate";
import { syncSocial } from "@/lib/social-board-repo";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Chaque matin (7 h) : lit Instagram, Facebook, YouTube et TikTok branchés (abonnés du jour, publications et leurs
 *  vues, % qui restent, enregistrements), relie les publications au calendrier 90 jours, relit les comptes de
 *  référence, et garde une tâche de JP pour chaque réseau pas encore branché. Puis la machine à contenu (JP, 10 déc.
 *  2026) : la leçon des reels, les 3 scripts du jour (sans IA ; la tâche programmée de l'app Claude les réécrit si le
 *  Mac de JP est ouvert) et les 10 contacts du jour. Avant tout : l'avatar client vivant est recalculé (avatar-repo.ts). */
export async function GET(request: Request) {
  const gate = await cronGate(request, "reseaux", { adminRoles: ["admin", "gerante"] });
  if (!gate.ok) return gate.response;
  const err = (e: unknown) => ({ error: e instanceof Error ? e.message : "erreur" });
  // L'avatar client vivant d'abord (JP, 18 déc. 2026) : les scripts du jour et les contacts s'en servent.
  const avatar = await (await import("@/lib/avatar-repo")).refreshAvatar().then((s) => ({ voices: s.avatar.voices, girls: s.avatar.girls })).catch(err);
  const report = await syncSocial();
  // Ma marque (JP, 25 déc. 2026) : les comptes personnels de JP, dans leur propre tiroir.
  const marque = await syncSocial("perso").then((x) => ({ read: x.read, added: x.added, updated: x.updated, linked: x.linked, errors: x.errors })).catch(err);
  const m = await import("@/lib/content-machine-repo");
  const learnings = await m.runApprentissage().then((l) => ({ sample: l?.sample ?? 0, rules: l?.rules.length ?? 0 })).catch(err);
  const scripts = await m.runScenariste({ by: "Scénariste du site (sans IA)", fillOnly: true }).then((r) => ({ created: r.created, skipped: r.skipped })).catch(err);
  const contacts = await m.getDailyContacts().then((s) => ({ items: s.items.length })).catch(err);
  // Le lundi : la vigie internationale et le rapport du lundi (agents du contenu, section 16).
  const agents = await (await import("@/lib/content-agents-repo")).runContentAgentsDaily().catch(err);
  // Décisions et résultats (JP, 24 déc. 2026) : les chiffres du jour, le journal du site et les verdicts.
  const growth = await (await import("@/lib/growth-repo")).runGrowthDaily().catch(err);
  return NextResponse.json({ ok: true, growth, ...report, marque, avatar, learnings, scripts, contacts, agents });
}
