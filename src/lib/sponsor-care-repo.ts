import "server-only";

import { randomUUID } from "node:crypto";

import { CLUB_ID } from "@/lib/club";
import { careProgress, readCare, SPONSOR_CARE_KEY, touchesOf, type CareSponsor, type CareState, type TouchKind } from "@/lib/sponsor-care";
import { getSponsors } from "@/lib/sponsors-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { syncRefTask } from "@/lib/team-tasks-repo";

const db = () => getSupabaseAdminClient() as any;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

export interface SponsorCareView {
  sponsors: CareSponsor[];
  care: CareState;
  today: string;
}

/** Seulement ceux qui ont dit oui (confirmé ou payé) ; un prospect n'est pas encore à chouchouter. */
export async function getSponsorCare(): Promise<SponsorCareView> {
  const [sponsors, { data, error }] = await Promise.all([getSponsors(), db().from("app_settings").select("value").eq("key", SPONSOR_CARE_KEY).maybeSingle()]);
  if (error) throw new Error(error.message);
  return {
    sponsors: sponsors.filter((s) => s.status === "paye" || s.status === "confirme").map((s) => ({ id: s.id, name: s.company_name, contact: s.contact_name, since: String(s.created_at).slice(0, 10) })),
    care: readCare(data?.value ?? null),
    today: today()
  };
}

async function save(change: (c: CareState) => CareState): Promise<void> {
  const { care } = await getSponsorCare();
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: SPONSOR_CARE_KEY, value: JSON.stringify(change(care)), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  await syncSponsorCareTask();
}

export const setTouch = (key: string, p: { done?: string | null; due?: string | null; note?: string }) => save((c) => ({ ...c, touches: { ...c.touches, [key]: { ...c.touches[key], ...p } } }));
export const addTouch = (t: { sponsorId: string; kind: TouchKind; title: string; due: string }) => save((c) => ({ ...c, custom: [...c.custom, { id: `plus-${randomUUID().slice(0, 8)}`, ...t }] }));
export const removeTouch = (key: string) => save((c) => ({ ...c, custom: c.custom.filter((x) => `${x.sponsorId}|${x.id}` !== key) }));

/** Une seule tâche ouverte : la prochaine attention, avec sa date. Rien n'est envoyé au commanditaire. */
export async function syncSponsorCareTask(): Promise<{ late: number }> {
  const v = await getSponsorCare();
  const p = careProgress(touchesOf(v.sponsors, v.care, v.today));
  const ref = "commanditaires:attentions";
  if (!p.next) await syncRefTask(ref, { title: "", done: true, doneNote: "Toutes les attentions sont faites" });
  else await syncRefTask(ref, { title: `${p.next.sponsor} : ${p.next.title.charAt(0).toLowerCase()}${p.next.title.slice(1)}`, due: p.next.due, updateDue: true, details: `${p.late > 1 ? `${p.late} attentions sont en retard. ` : ""}Texte prêt et cases à cocher dans Suivi des commanditaires (/admin/commandites). La suivante arrive ici quand tu coches celle-ci.` });
  return { late: p.late };
}
