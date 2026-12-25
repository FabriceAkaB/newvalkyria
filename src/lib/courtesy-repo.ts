import { CLUB_ID } from "@/lib/club";
import { needsContact, personalize, proposedSendAt, thanksEmail, thanksState, uniqueRecipients, wishCampaign, wishDate, wishEmail, WISH_GROUPS, WISH_KINDS, wishText, type Recipient, type ThanksState, type VenueContract, type WishGroup, type WishKind } from "@/lib/courtesy";
import { env } from "@/lib/env";
import { getResendClient } from "@/lib/resend";
import { cancelScheduledEmails, scheduleEmails } from "@/lib/scheduled-emails";
import { getActiveSeasonId } from "@/lib/season-admin-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { syncRefTask } from "@/lib/team-tasks-repo";

/** Courtoisie : les contrats de terrain et leur merci automatique, les vœux des Fêtes et de la nouvelle année.
 *  Le merci part tout seul (demandé par JP) ; les vœux partent seulement quand JP valide la liste. */

const db = () => getSupabaseAdminClient() as any;
const CHRISTINE = "Christinedurand.2@hotmail.com";
const PHOTO_BUCKET = "champions";
const PHOTO_PATH = "courtoisie/groupe.jpg";
const PHOTO_KEY = "courtoisie_photo";
const torontoDay = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

export async function listVenues(today = torontoDay()): Promise<(VenueContract & { state: ThanksState })[]> {
  const { data, error } = await db().from("venue_rentals").select("id, venue, space, ends_on, contact_name, contact_email, thanks_sent_at").order("ends_on", { nullsFirst: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((r) => {
    const v: VenueContract = { id: r.id, venue: r.venue, space: r.space, endsOn: r.ends_on ? String(r.ends_on).slice(0, 10) : null, contactName: r.contact_name, contactEmail: r.contact_email, thanksSentAt: r.thanks_sent_at };
    return { ...v, state: thanksState(v, today) };
  });
}

export async function saveVenueContact(id: string, input: { contactName: string; contactEmail: string; endsOn: string | null }): Promise<void> {
  const { error } = await db().from("venue_rentals").update({ contact_name: input.contactName.trim() || null, contact_email: input.contactEmail.trim().toLowerCase() || null, ends_on: input.endsOn }).eq("id", id);
  if (error) throw new Error(error.message);
  await syncVenueTasks();
}

/** Une tâche quand un contrat finit bientôt et qu'on n'a pas le courriel du gestionnaire. */
async function syncVenueTasks(today = torontoDay()): Promise<void> {
  for (const v of await listVenues(today)) {
    const missing = needsContact(v, today);
    if (!missing && !v.contactEmail) continue;
    await syncRefTask(`terrain-contact:${v.id}`, {
      title: `Trouver le courriel du responsable : ${v.venue}`,
      details: `Le contrat finit le ${v.endsOn ?? "?"}. Avec son nom et son courriel (Communications › Collaborateurs et vœux), le merci part tout seul le lendemain.`,
      due: v.endsOn && v.endsOn > today ? v.endsOn : today,
      done: !missing,
      skipIfDone: true
    });
  }
}

/* ── La photo de groupe jointe au merci ─────────────────────────── */

export async function getThanksPhoto(): Promise<{ url: string; at: string } | null> {
  const { data } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", PHOTO_KEY).maybeSingle();
  if (!data?.value) return null;
  const { data: s } = await db().storage.from(PHOTO_BUCKET).createSignedUrl(PHOTO_PATH, 3600);
  return s?.signedUrl ? { url: s.signedUrl, at: String(data.value) } : null;
}

/** `consent` : la personne confirme que chaque fille reconnaissable a l'autorisation photo de sa famille (Loi 25). */
export async function saveThanksPhoto(bytes: Buffer, consent: boolean): Promise<void> {
  if (!consent) throw new Error("Confirmez d'abord que chaque fille reconnaissable a l'autorisation photo.");
  const { error } = await db().storage.from(PHOTO_BUCKET).upload(PHOTO_PATH, bytes, { contentType: "image/jpeg", upsert: true });
  if (error) throw new Error(error.message);
  const now = new Date().toISOString();
  const { error: e2 } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: PHOTO_KEY, value: now, updated_at: now }, { onConflict: "club_id,key" });
  if (e2) throw new Error(e2.message);
}

export async function removeThanksPhoto(): Promise<void> {
  await db().from("app_settings").delete().eq("club_id", CLUB_ID).eq("key", PHOTO_KEY);
  await db().storage.from(PHOTO_BUCKET).remove([PHOTO_PATH]);
}

/** Cron horaire, à 10 h : le merci des contrats finis hier ou avant, une seule fois chacun, Christine en copie. */
export async function runCourtesy(now = new Date()): Promise<{ thanks: number }> {
  const hour = Number(now.toLocaleString("en-US", { timeZone: "America/Toronto", hour: "numeric", hour12: false })) % 24;
  if (hour !== 10) return { thanks: 0 };
  const today = torontoDay(now);
  await syncVenueTasks(today);
  const due = (await listVenues(today)).filter((v) => v.state === "a-envoyer");
  if (!due.length) return { thanks: 0 };
  const hasPhoto = Boolean(await getThanksPhoto());
  const { data: file } = hasPhoto ? await db().storage.from(PHOTO_BUCKET).download(PHOTO_PATH) : { data: null };
  const photo = file ? Buffer.from(await file.arrayBuffer()) : null;
  let thanks = 0;
  for (const v of due) {
    // Réservé avant l'envoi : deux passages ne peuvent pas envoyer deux fois.
    const { data: claimed } = await db().from("venue_rentals").update({ thanks_sent_at: now.toISOString() }).eq("id", v.id).is("thanks_sent_at", null).select("id");
    if (!claimed?.length) continue;
    const res = await getResendClient()
      .emails.send({ to: v.contactEmail!, cc: CHRISTINE, ...thanksEmail(v, Boolean(photo)), ...(photo ? { attachments: [{ filename: "new-valkyria.jpg", content: photo }] } : {}) } as never)
      .catch((e: unknown) => ({ error: { message: e instanceof Error ? e.message : "erreur" } }));
    if ((res as { error?: unknown }).error) await db().from("venue_rentals").update({ thanks_sent_at: null }).eq("id", v.id);
    else thanks += 1;
  }
  return { thanks };
}

/* ── Les vœux ───────────────────────────────────────────────────── */

async function rowsOf(q: any): Promise<any[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function wishRecipients(group: WishGroup): Promise<Recipient[]> {
  const demo = (name: string) => /démo|demo/i.test(name);
  if (group === "coachs") {
    const coaches = await rowsOf(db().from("coaches").select("first_name, last_name, email").eq("status", "active").not("email", "is", null));
    return uniqueRecipients(coaches.filter((c) => !demo(`${c.first_name} ${c.last_name}`) && !/aka/i.test(c.last_name)).map((c) => ({ email: c.email, name: c.first_name, why: "Coach" })));
  }
  if (group === "bureau") {
    const office = await rowsOf(db().from("staff_members").select("full_name, role, email").eq("club_id", CLUB_ID).eq("active", true).is("coach_id", null).not("email", "is", null));
    return uniqueRecipients(office.filter((s) => !demo(s.full_name) && !/\baka\b/i.test(s.full_name)).map((s) => ({ email: s.email, name: s.full_name, why: s.role })));
  }
  if (group === "familles") {
    const season = await getActiveSeasonId();
    const regs = await rowsOf(db().from("registrations").select("parent_name, parent_email, player_first_name, player_last_name").eq("season_id", season).eq("status", "paid").eq("is_trial", false).order("parent_name"));
    return uniqueRecipients(regs.filter((r) => r.parent_email).map((r) => ({ email: r.parent_email, name: r.parent_name, why: `Parent de ${r.player_first_name} ${String(r.player_last_name ?? "").charAt(0)}.` })));
  }
  if (group === "terrains") {
    const venues = await rowsOf(db().from("venue_rentals").select("venue, contact_name, contact_email").not("contact_email", "is", null));
    return uniqueRecipients(venues.map((v) => ({ email: v.contact_email, name: v.contact_name, why: `Terrain · ${v.venue}` })));
  }
  if (group === "commanditaires") {
    const sponsors = await rowsOf(db().from("sponsors").select("company_name, contact_name, contact_email, status").not("contact_email", "is", null).in("status", ["confirme", "paye", "termine"]));
    return uniqueRecipients(sponsors.map((s) => ({ email: s.contact_email, name: s.contact_name, why: `Commanditaire · ${s.company_name}` })));
  }
  if (group === "clubs") {
    const clubs = await rowsOf(db().from("match_clubs").select("org_name, contact_name, contact_email, status").not("contact_email", "is", null).neq("status", "ne-plus-inviter"));
    return uniqueRecipients(clubs.map((c) => ({ email: c.contact_email, name: c.contact_name, why: `Club · ${c.org_name}` })));
  }
  const referees = await rowsOf(db().from("referees").select("first_name, email").eq("status", "actif").not("email", "is", null));
  return uniqueRecipients(referees.map((r) => ({ email: r.email, name: r.first_name, why: "Arbitre" })));
}

/** Les listes de tous les groupes : une personne dans deux groupes (coach et parent) reste dans le premier de l'ordre
 *  de l'équipe d'abord, donc un seul courriel. */
const FIRST: WishGroup[] = ["coachs", "bureau", "commanditaires", "terrains", "arbitres", "clubs", "familles"];
async function wishLists(): Promise<Map<WishGroup, Recipient[]>> {
  const raw = new Map(await Promise.all(WISH_GROUPS.map(async (g) => [g.id, await wishRecipients(g.id)] as const)));
  const seen = new Set<string>();
  const lists = new Map<WishGroup, Recipient[]>();
  for (const g of FIRST) {
    const list = raw.get(g)!.filter((r) => !seen.has(r.email));
    list.forEach((r) => seen.add(r.email));
    lists.set(g, list);
  }
  return lists;
}

export interface WishBoard {
  kind: WishKind;
  group: WishGroup;
  label: string;
  campaign: string;
  date: string;
  proposedAt: string;
  subject: string;
  body: string;
  recipients: Recipient[];
  pending: number;
  sent: number;
}

export async function getWishBoards(today = torontoDay()): Promise<WishBoard[]> {
  const lists = await wishLists();
  const now = new Date().toLocaleString("sv-SE", { timeZone: "America/Toronto" }).slice(0, 16).replace(" ", "T");
  const base = WISH_KINDS.flatMap((k) => {
    const { date, year } = wishDate(k.id, today);
    return WISH_GROUPS.map((g) => ({ kind: k.id, group: g.id, label: `${k.label} · ${g.label}`, campaign: wishCampaign(k.id, g.id, year), date, proposedAt: proposedSendAt(date, now), ...wishText(k.id, g.id, year), recipients: lists.get(g.id)! }));
  });
  const rows = await rowsOf(db().from("scheduled_emails").select("campaign, status").eq("club_id", CLUB_ID).in("campaign", base.map((b) => b.campaign)));
  return base.map((b) => ({ ...b, pending: rows.filter((r) => r.campaign === b.campaign && r.status === "en_attente").length, sent: rows.filter((r) => r.campaign === b.campaign && r.status === "envoye").length }));
}

/** JP valide : les courriels cochés sont programmés ; une adresse déjà programmée ou servie n'est jamais reprise. */
export async function scheduleWishes(input: { kind: WishKind; group: WishGroup; emails: string[]; subject: string; body: string; sendAt: string }): Promise<number> {
  const at = new Date(input.sendAt);
  if (Number.isNaN(at.getTime()) || at.getTime() < Date.now()) throw new Error("Choisissez une date et une heure à venir.");
  const { year } = wishDate(input.kind, torontoDay());
  const campaign = wishCampaign(input.kind, input.group, year);
  const allowed = (await wishLists()).get(input.group)!;
  const already = new Set((await rowsOf(db().from("scheduled_emails").select("to_email, status").eq("club_id", CLUB_ID).eq("ref", `voeux:${input.kind}:${year}`).in("status", ["en_attente", "envoye"]))).map((r) => String(r.to_email).toLowerCase()));
  const chosen = new Set(input.emails.map((e) => e.toLowerCase()));
  const list = allowed.filter((r) => chosen.has(r.email) && !already.has(r.email));
  await scheduleEmails(list.map((r) => ({ sendAt: at.toISOString(), to: r.email, subject: input.subject.trim(), ...wishEmail(input.kind, personalize(input.body, r.name), env.publicSiteUrl, year), campaign, parentName: r.name, ref: `voeux:${input.kind}:${year}` })));
  // La tâche se ferme quand tous les groupes ont leur envoi.
  const boards = (await getWishBoards()).filter((b) => b.kind === input.kind && b.recipients.length);
  if (boards.every((b) => b.pending + b.sent > 0)) await syncRefTask(`voeux:${input.kind}:${year}`, { title: "Vœux validés", done: true });
  return list.length;
}

export async function cancelWishes(kind: WishKind, group: WishGroup): Promise<void> {
  await cancelScheduledEmails({ campaign: wishCampaign(kind, group, wishDate(kind, torontoDay()).year) });
}

/** Une semaine avant chaque vœu, la tâche de JP : relire, choisir qui, valider. */
export async function syncWishTasks(today = torontoDay()): Promise<void> {
  for (const k of WISH_KINDS) {
    const { date, year } = wishDate(k.id, today);
    if ((Date.parse(date) - Date.parse(today)) / 86_400_000 > 11) continue;
    await syncRefTask(`voeux:${k.id}:${year}`, {
      title: `Valider les vœux « ${k.label} ${year} »`,
      details: "Communications › Collaborateurs et vœux : relire le texte, vérifier la liste des destinataires, puis « Valider et programmer ». Rien ne part sans ce clic.",
      due: new Date(Date.parse(`${date}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10),
      skipIfDone: true
    });
  }
}
