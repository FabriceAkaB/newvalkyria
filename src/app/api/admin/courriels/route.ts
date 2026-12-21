import { NextResponse } from "next/server";

import { deleteKnowledgeEntry, saveKnowledgeEntry } from "@/lib/academy-knowledge-repo";
import { getCurrentAdminRole } from "@/lib/admin-auth";
import { logAudit } from "@/lib/audit-repo";
import { deleteDecision, saveDecision } from "@/lib/jp-decisions-repo";
import type { Category } from "@/lib/inbox-agent";
import { jsonError } from "@/lib/http";
import { approveAndSend, dismissMessage, draftPending, redraftMessage, runInboxAgent, setAgentSettings } from "@/lib/inbox-agent-repo";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const WHO = { admin: "JP", gerante: "Christine" } as const;

/** Agent des courriels (JP, 16 déc. 2026) : approuver et envoyer un brouillon, régler sans réponse, refaire un
 *  brouillon, compléter la base de connaissances (JP et la gérante) ; interrupteurs et passage immédiat (JP seulement).
 *  Les réponses qui touchent l'argent, une information confidentielle, la sécurité ou une annulation ne partent qu'avec le clic de JP. */
export async function POST(request: Request) {
  const role = await getCurrentAdminRole();
  if (role !== "admin" && role !== "gerante") return jsonError("Non autorisé", 401);
  const by = WHO[role];
  const b = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const id = typeof b.id === "string" ? b.id : "";
  try {
    switch (b.action) {
      case "approve":
        if (!id) return jsonError("Courriel manquant");
        await approveAndSend({ id, body: typeof b.body === "string" ? b.body : null, subject: typeof b.subject === "string" ? b.subject : null, by, role });
        return NextResponse.json({ ok: true });
      case "dismiss":
        if (!id) return jsonError("Courriel manquant");
        await dismissMessage(id, by, typeof b.note === "string" ? b.note.slice(0, 300) : null);
        return NextResponse.json({ ok: true });
      case "redraft":
        if (!id) return jsonError("Courriel manquant");
        await redraftMessage(id);
        await draftPending({ max: 3, deadline: Date.now() + 200_000 }).catch(() => null);
        return NextResponse.json({ ok: true });
      case "knowledge-save": {
        const entries = await saveKnowledgeEntry({ id: typeof b.entryId === "string" ? b.entryId : null, title: String(b.title ?? ""), answer: String(b.answer ?? ""), internal: b.internal === true });
        await logAudit({ actorRole: role, actorLabel: by, action: "inbox_knowledge_save", entityType: "app_settings", entityId: "base_connaissances_courriels", after: { title: b.title } });
        return NextResponse.json({ ok: true, entries });
      }
      case "knowledge-delete": {
        if (typeof b.entryId !== "string") return jsonError("Entrée manquante");
        const entries = await deleteKnowledgeEntry(b.entryId);
        return NextResponse.json({ ok: true, entries });
      }
      case "decision-save": {
        if (role !== "admin") return jsonError("Réservé à JP.", 403);
        const s = (v: unknown) => (typeof v === "string" ? v : "");
        const decision = await saveDecision({ id: s(b.decisionId) || undefined, situation: s(b.situation), decision: s(b.decision), why: s(b.why), reply: s(b.reply), category: s(b.category) as Category });
        await logAudit({ actorRole: role, actorLabel: by, action: "jp_decision_save", entityType: "app_settings", entityId: decision.id });
        return NextResponse.json({ ok: true });
      }
      case "decision-delete": {
        if (role !== "admin") return jsonError("Réservé à JP.", 403);
        if (typeof b.decisionId !== "string") return jsonError("Décision manquante");
        await deleteDecision(b.decisionId);
        await logAudit({ actorRole: role, actorLabel: by, action: "jp_decision_delete", entityType: "app_settings", entityId: b.decisionId });
        return NextResponse.json({ ok: true });
      }
      case "settings": {
        if (role !== "admin") return jsonError("Seul JP change les interrupteurs de l'agent.", 403);
        const settings = await setAgentSettings({ autoSend: typeof b.autoSend === "boolean" ? b.autoSend : undefined, paused: typeof b.paused === "boolean" ? b.paused : undefined }, by);
        await logAudit({ actorRole: role, actorLabel: by, action: "inbox_agent_settings", entityType: "app_settings", entityId: "agent_courriels", after: settings });
        return NextResponse.json({ ok: true, settings });
      }
      case "run": {
        if (role !== "admin") return jsonError("Réservé à JP.", 403);
        const report = await runInboxAgent({ deadline: Date.now() + 240_000 });
        return NextResponse.json({ ok: true, report });
      }
      default:
        return jsonError("Action inconnue");
    }
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Erreur", 400);
  }
}
