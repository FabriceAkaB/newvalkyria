import { randomUUID } from "node:crypto";

import { funnelOf, goalOf, HELPS, readWants, SEGMENTS, stepPath, type HubFunnel, type HubRow, type HubStep, type SavedContact, type Segment } from "@/lib/jp-hub";
import { networkLabel, type FollowerNetwork } from "@/lib/marketing-posts-core";
import { PERSO_ID } from "@/lib/social-scope";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** La page de liens de JP Coach : les personnes qui répondent, et le chemin de chaque visite. Règles : jp-hub.ts. */
const db = () => getSupabaseAdminClient() as any;
const COLS = "id, segment, interest, for_whom, gender, age, zone, goal, contact_name, email, phone, message, draft, consent_at, wants, network, status, prospect_id, created_at, updated_at";
const toContact = (r: any): SavedContact => ({
  id: r.id,
  segment: r.segment as Segment,
  help: r.interest,
  forWhom: r.for_whom,
  gender: r.gender,
  age: r.age,
  zone: r.zone,
  goal: r.goal,
  contactName: r.contact_name,
  email: r.email,
  phone: r.phone,
  message: r.message,
  draft: r.draft,
  consent: !!r.consent_at,
  wants: readWants(r.wants),
  network: r.network,
  status: r.status,
  inAcademy: !!r.prospect_id,
  createdAt: r.created_at,
  updatedAt: r.updated_at
});

/** Une fille du bon âge, tout près : elle entre aussi dans les prospects de l'académie. Si ça rate, la personne n'est pas
 *  perdue : elle reste dans la liste de JP, marquée « pas de fiche ». */
async function sendToAcademy(id: string, c: Pick<SavedContact, "contactName" | "email" | "phone" | "age" | "goal" | "help" | "network">, unfinished: boolean): Promise<void> {
  if (!c.email) return; // la fiche se reconnaît au courriel ; sans lui, JP la voit dans sa liste
  try {
    const { recordLead } = await import("@/lib/content-machine-repo");
    const from = c.network ? `JP Coach · ${networkLabel(c.network as FollowerNetwork)}` : "JP Coach";
    const { prospectId } = await recordLead(
      { parentName: c.contactName, parentEmail: c.email, parentPhone: c.phone, girlFirstName: null, birthYear: new Date().getFullYear() - (c.age ?? 0) },
      { note: `Venue de la page de JP (${from})${unfinished ? ", formulaire pas fini" : ""}. ${c.age} ans. Cherche : ${HELPS.find((h) => h.id === c.help)?.label.toLowerCase() ?? "—"}${c.goal ? ` (${goalOf(c.goal)?.child.toLowerCase()})` : ""}.`, via: from, nextStep: "Appeler ou texter : vient de la page de JP Coach", source: "reseaux", actor: "Page de JP Coach" }
    );
    if (prospectId) await db().from("jp_coach_contacts").update({ prospect_id: prospectId }).eq("id", id);
  } catch (e) {
    console.error("page JP Coach : fiche de prospect pas créée", e instanceof Error ? e.message : e);
  }
}

/** Garde ce qu'on sait, à chaque étape. Une réponse finie n'est jamais remplacée par une version moins complète. */
export async function saveHub(c: HubRow): Promise<void> {
  const row = {
    client_id: c.clientId,
    segment: c.segment,
    interest: c.answers.help,
    for_whom: c.answers.forWhom,
    gender: c.answers.gender,
    age: c.answers.age,
    zone: c.answers.zone,
    goal: c.answers.goal,
    message: c.answers.message || null,
    contact_name: c.name,
    email: c.email,
    phone: c.phone,
    network: c.network,
    draft: !c.done,
    ...(c.notify ? { consent_at: new Date().toISOString(), wants: c.wants } : {}),
    updated_at: new Date().toISOString()
  };
  if (!c.done) {
    const made = await db().from("jp_coach_contacts").upsert(row, { onConflict: "client_id", ignoreDuplicates: true });
    if (made.error) throw new Error(made.error.message);
    const { error } = await db().from("jp_coach_contacts").update(row).eq("client_id", c.clientId).eq("draft", true);
    if (error) throw new Error(error.message);
    return;
  }
  const { data, error } = await db().from("jp_coach_contacts").upsert(row, { onConflict: "client_id" }).select("id, prospect_id").single();
  if (error) throw new Error(error.message);
  if (c.segment === "filles-academie" && !data.prospect_id) await sendToAcademy(data.id, { contactName: c.name, email: c.email, phone: c.phone, age: c.answers.age, goal: c.answers.goal, help: c.answers.help, network: c.network }, false);
}

/** Un jeune de moins de 14 ans, seul : ce qu'il avait écrit ne reste pas. */
export async function forgetHub(clientId: string): Promise<void> {
  const { error } = await db().from("jp_coach_contacts").delete().eq("client_id", clientId).eq("draft", true);
  if (error) throw new Error(error.message);
}

/** Chaque heure : une fille dont le parent n'a pas fini depuis 30 minutes entre quand même dans les prospects, et JP a une
 *  seule tâche qui dit combien de personnes attendent un mot. */
export async function followUpHub(now = new Date()): Promise<string> {
  const rows = await listContacts();
  const late = rows.filter((r) => r.draft && r.segment === "filles-academie" && !r.inAcademy && r.status === "nouveau" && now.getTime() - Date.parse(r.updatedAt) > 30 * 60_000);
  for (const r of late) await sendToAcademy(r.id, r, true);
  const waiting = rows.filter((r) => r.status === "nouveau");
  const { syncRefTask } = await import("@/lib/team-tasks-repo");
  const title = "JP Coach : écrire aux gens de ta page de liens";
  if (waiting.length) {
    const open = waiting.filter((r) => r.draft).length;
    await syncRefTask("jpcoach:contacts", { title, details: `${waiting.length} à contacter${open ? `, dont ${open} qui n'${open > 1 ? "ont" : "a"} pas fini (le mot à envoyer est prêt)` : ""}. Espace JP › Ma marque › Ma page de liens.`, due: new Date(now.getTime() + 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Toronto" }) });
  } else if (rows.length) await syncRefTask("jpcoach:contacts", { title, done: true, doneNote: "Tout le monde a été contacté." });
  return `page JP Coach : ${waiting.length} à contacter`;
}

/** Même compteur que le site (site_views), dans le tiroir de JP : jamais mêlé aux visites de l'académie. */
export async function recordStep(visit: string, step: HubStep, network: FollowerNetwork | null): Promise<void> {
  await db().from("site_views").insert({ id: randomUUID(), club_id: PERSO_ID, visit, day: new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }), path: stepPath(step), source: network ?? "direct" });
}

export async function listContacts(): Promise<SavedContact[]> {
  const { data, error } = await db().from("jp_coach_contacts").select(COLS).order("created_at", { ascending: false }).limit(2000);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toContact);
}

export async function getFunnel(days = 30): Promise<HubFunnel> {
  const from = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const rows: { visit: string; path: string }[] = [];
  for (let a = 0; ; a += 1000) {
    const { data, error } = await db().from("site_views").select("visit, path").eq("club_id", PERSO_ID).gte("day", from).order("id").range(a, a + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return funnelOf(rows);
  }
}

export async function setContactsStatus(ids: string[], status: "nouveau" | "contacte"): Promise<void> {
  const { error } = await db().from("jp_coach_contacts").update({ status, updated_at: new Date().toISOString() }).in("id", ids);
  if (error) throw new Error(error.message);
}

/** Loi 25 : quelqu'un demande de sortir de la liste. */
export async function deleteContact(id: string): Promise<{ segment: string }> {
  const { data, error } = await db().from("jp_coach_contacts").delete().eq("id", id).select("segment").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Personne introuvable.");
  return { segment: SEGMENTS[data.segment as Segment].label };
}
