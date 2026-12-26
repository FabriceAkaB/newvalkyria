import crypto from "node:crypto";

import { playerKey } from "@/lib/acquisition-core";
import { ageOn, dobOf, isBirthday } from "@/lib/birthday-messages";
import { torontoDay } from "@/lib/birthday-messages-repo";
import { addDays, birthdayChecks, cakeOrderEmail, chosenPractice, coachBirthdayEmail, currentBirthday, daysBetween, FAMILY_START, firstDay, longDay, normalizeChoice, normalizeParty, NOTICE_LEAD_DAYS, ORDER_LEAD_DAYS, partyNoticeEmail, partyOptions, TEAM_NOTICE_DAYS, teamNoticeEmail, teamNoticeTo, type BirthdayCheck, type PartyChoice, type PartyPerson, type PartyPractice, type PartySettings } from "@/lib/birthday-party";
import { CLUB_ID } from "@/lib/club";
import { loadRosterSources, rosterForActivity } from "@/lib/coach-portal-repo";
import { girlName } from "@/lib/practice-survey-results-core";
import { OWNER_NOTIFY_EMAIL } from "@/lib/email";
import { env } from "@/lib/env";
import { CHRISTINE_EMAIL } from "@/lib/inbox-agent";
import { getResendClient } from "@/lib/resend";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { syncRefTask } from "@/lib/team-tasks-repo";

/** Anniversaires à souligner : qui (filles inscrites et éducateurs), quand, et à quelle pratique. Lu par la borne, le
 *  portail, Aujourd'hui et la page Anniversaires ; la commande de gâteaux et l'avis au parent partent d'ici. */

const KEY = "anniversaires_fete";
const db = () => getSupabaseAdminClient() as any;

export async function getPartySettings(): Promise<PartySettings> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", CLUB_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error(error.message);
  try {
    return normalizeParty(typeof data?.value === "string" ? JSON.parse(data.value) : data?.value);
  } catch {
    return normalizeParty(null);
  }
}

export async function savePartySettings(input: unknown): Promise<PartySettings> {
  const next = normalizeParty(input);
  const { error } = await db().from("app_settings").upsert({ club_id: CLUB_ID, key: KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
  return next;
}

export interface Party extends PartyPerson {
  id: string;
  firstName: string;
  ageOnDay: number | null;
  parentEmail: string | null;
  parentName: string | null;
  cakeOrdered: boolean;
  noticeSent: boolean;
  celebrated: boolean;
  /** Réponse du parent pour cette fête, et les pratiques qu'on lui offre. */
  choice: PartyChoice | null;
  options: PartyPractice[];
  token: string | null;
}

const isDemo = (c: { first_name: string; last_name: string }) => /démo|demo/i.test(`${c.first_name} ${c.last_name}`);

/** Les fêtes d'aujourd'hui aux `horizon` prochains jours, et celles du congé pas encore soulignées. */
export async function getParties(opts: { today?: string; horizon?: number } = {}): Promise<Party[]> {
  const today = opts.today ?? torontoDay();
  const horizon = opts.horizon ?? 14;
  const [{ data: rows, error }, { data: coaches, error: e2 }, { data: acts, error: e3 }, sources] = await Promise.all([
    db().from("birthday_messages").select("id, player_key, first_name, last_name, dob, parent_email, parent_name, cake_year, notice_year, celebrated_year, party_token, party_choice").eq("club_id", CLUB_ID).eq("relation", "membre"),
    db().from("coaches").select("id, first_name, last_name, birthday").eq("status", "active").not("birthday", "is", null),
    db()
      .from("coach_activities")
      .select("id, activity_date, start_time, title, category, mcs_cancelled")
      .is("organization", null)
      .in("activity_type", ["Pratique", "Camp"])
      .gte("activity_date", addDays(today, -28))
      .lte("activity_date", addDays(today, horizon + 28))
      .order("activity_date"),
    loadRosterSources()
  ]);
  if (error || e2 || e3) throw new Error((error ?? e2 ?? e3).message);

  const practicesOf = new Map<string, PartyPractice[]>();
  for (const a of (acts ?? []) as any[]) {
    if (a.mcs_cancelled) continue;
    const p: PartyPractice = { id: a.id, date: String(a.activity_date).slice(0, 10), start: String(a.start_time).slice(0, 5), label: a.title || a.category || "Pratique" };
    for (const g of rosterForActivity(a, sources.slots, sources.regs)) {
      if (g.isTrial) continue;
      const k = playerKey(g.firstName, g.lastName);
      const list = practicesOf.get(k) ?? [];
      if (!list.some((x) => x.id === p.id)) practicesOf.set(k, [...list, p]);
    }
  }

  const out: Party[] = [];
  const until = addDays(today, horizon);
  for (const r of (rows ?? []) as any[]) {
    const dob = dobOf(r.dob);
    if (!dob) continue;
    const practices = practicesOf.get(String(r.player_key)) ?? [];
    const birthday = currentBirthday(dob, today, (b) => (chosenPractice(b, practices, normalizeChoice(r.party_choice, Number(b.slice(0, 4))))?.date ?? "") >= today && r.celebrated_year !== Number(b.slice(0, 4)));
    if (birthday > until) continue;
    const year = Number(birthday.slice(0, 4));
    const age = ageOn(dob, birthday);
    const choice = normalizeChoice(r.party_choice, year);
    out.push({
      id: String(r.id),
      key: `fille:${r.player_key}`,
      kind: "fille",
      name: girlName(r.first_name, r.last_name),
      firstName: String(r.first_name).trim(),
      birthday,
      party: chosenPractice(birthday, practices, choice),
      confirmed: Boolean(choice),
      choice,
      options: partyOptions(birthday, practices, today),
      token: r.party_token ?? null,
      ageOnDay: age >= 3 && age <= 20 ? age : null,
      parentEmail: r.parent_email ?? null,
      parentName: r.parent_name ?? null,
      cakeOrdered: r.cake_year === year,
      noticeSent: r.notice_year === year,
      celebrated: r.celebrated_year === year
    });
  }
  for (const c of (coaches ?? []) as any[]) {
    if (isDemo(c) || !/^\d{2}-\d{2}$/.test(String(c.birthday))) continue;
    const birthday = currentBirthday(`2000-${c.birthday}`, today, () => false);
    if (birthday > until) continue;
    out.push({ id: c.id, key: `coach:${c.id}`, kind: "coach", name: `Coach ${String(c.first_name).trim()}`, firstName: String(c.first_name).trim(), birthday, party: null, ageOnDay: null, parentEmail: null, parentName: null, cakeOrdered: false, noticeSent: false, celebrated: false, choice: null, options: [], token: null });
  }
  return out.sort((a, b) => a.birthday.localeCompare(b.birthday) || a.name.localeCompare(b.name, "fr"));
}

/** Ce qui s'affiche sur la borne et dans le portail : jamais un courriel ni une date de naissance complète. */
export async function getPartyBoard(opts: { today?: string; horizon?: number; excludeCoachId?: string } = {}): Promise<{ today: string; people: PartyPerson[] }> {
  const today = opts.today ?? torontoDay();
  const parties = await getParties({ today, horizon: opts.horizon });
  return {
    today,
    people: parties.filter((p) => p.key !== `coach:${opts.excludeCoachId}` && p.choice?.answer !== "aucune" && !(p.celebrated && p.birthday < today)).map(({ key, kind, name, birthday, party, confirmed }) => ({ key, kind, name, birthday, party, confirmed }))
  };
}

export async function markParty(id: string, patch: { cakeOrdered?: boolean; celebrated?: boolean }, today = torontoDay()): Promise<void> {
  const p = (await getParties({ today, horizon: 60 })).find((x) => x.id === id && x.kind === "fille");
  if (!p) throw new Error("Cette fête n'est pas dans les 60 prochains jours.");
  const year = Number(p.birthday.slice(0, 4));
  const update: Record<string, unknown> = {};
  if (typeof patch.cakeOrdered === "boolean") update.cake_year = patch.cakeOrdered ? year : null;
  if (typeof patch.celebrated === "boolean") update.celebrated_year = patch.celebrated ? year : null;
  const { error } = await db().from("birthday_messages").update(update).eq("id", id);
  if (error) throw new Error(error.message);
}

/** Vérification : les bonnes fêtes et les avis aux parents qui auraient dû partir. */
export async function getBirthdayChecks(now = new Date()): Promise<BirthdayCheck[]> {
  const today = torontoDay(now);
  const hour = Number(now.toLocaleString("en-US", { timeZone: "America/Toronto", hour: "numeric", hour12: false })) % 24;
  const [{ data, error }, settings] = await Promise.all([db().from("birthday_messages").select("first_name, last_name, dob, paused, last_sent_year, last_error").eq("club_id", CLUB_ID).limit(20000), getPartySettings()]);
  if (error) throw new Error(error.message);
  const messages = ((data ?? []) as any[]).flatMap((r) => {
    const dob = dobOf(r.dob);
    return dob ? [{ name: girlName(r.first_name, r.last_name), dob, paused: r.paused === true, sentYear: r.last_sent_year ?? null, error: r.last_error ?? null }] : [];
  });
  const parties = settings.parentNotice ? await getParties({ today }) : [];
  const notices = parties.flatMap((p) => (p.kind === "fille" && p.party && p.parentEmail ? [{ name: p.name, birthday: p.birthday, first: firstDay(p.birthday, p.party.date, today), sent: p.noticeSent || Boolean(p.choice) }] : []));
  return birthdayChecks(messages, notices, today, hour);
}

const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

/** La page du parent : la fête de sa fille, par son lien personnel. */
export async function getPartyByToken(token: string, today = torontoDay()): Promise<Party | null> {
  if (!TOKEN.test(token)) return null;
  return (await getParties({ today, horizon: 60 })).find((p) => p.token === token) ?? null;
}

/** Le parent choisit la pratique, ou préfère qu'elle ne soit pas fêtée devant le groupe. Modifiable jusqu'à 2 jours avant.
 *  Une allergie, ou une date changée quand le gâteau est commandé = une tâche. */
export async function savePartyChoice(token: string, input: { practiceId: string | null; note: string }, today = torontoDay()): Promise<{ ok: true } | { ok: false; error: string }> {
  const p = await getPartyByToken(token, today);
  if (!p) return { ok: false, error: "Ce lien n'est plus valide." };
  if (p.celebrated) return { ok: false, error: "Sa fête a déjà été soulignée." };
  if (p.party && p.party.date <= today) return { ok: false, error: "C'est aujourd'hui : écrivez-nous plutôt à info@newvalkyria.com." };
  const picked = input.practiceId === null ? null : (p.options.find((o) => o.id === input.practiceId) ?? (p.party?.id === input.practiceId ? p.party : null));
  if (input.practiceId !== null && !picked) return { ok: false, error: "Cette pratique n'est plus offerte. Rechargez la page." };
  const year = Number(p.birthday.slice(0, 4));
  const choice = normalizeChoice({ year, answer: picked ? "pratique" : "aucune", practiceId: picked?.id ?? null, note: input.note, at: new Date().toISOString() }, year)!;
  const { error } = await db().from("birthday_messages").update({ party_choice: choice }).eq("id", p.id);
  if (error) return { ok: false, error: "Votre réponse n'a pas pu être enregistrée. Réessayez dans un instant." };
  const moved = p.cakeOrdered && picked?.id !== p.party?.id;
  if (choice.note || moved) {
    await syncRefTask(`fete-reponse:${p.id}:${year}`, {
      title: `Anniversaire de ${p.name} : ${moved ? "date changée, le gâteau est déjà commandé" : "le parent a laissé un mot"}`,
      details: [picked ? `On la fête le ${longDay(picked.date)}, ${picked.start} (${picked.label}).` : "La famille préfère ne pas la fêter devant le groupe.", choice.note ? `Mot du parent : ${choice.note}` : "", "Voir Communications › Anniversaires."].filter(Boolean).join("\n"),
      due: today
    }).catch((e) => console.error("fête, tâche", e instanceof Error ? e.message : e));
  }
  return { ok: true };
}

export async function listCoachBirthdays(): Promise<{ id: string; name: string; birthday: string | null }[]> {
  const { data, error } = await db().from("coaches").select("id, first_name, last_name, birthday").eq("status", "active").order("first_name");
  if (error) throw new Error(error.message);
  // Le bureau aussi (Christine, Annie…) : les personnes de la Structure qui ne sont pas déjà des éducateurs.
  const { data: staff } = await db().from("staff_members").select("id, full_name, birthday").eq("club_id", CLUB_ID).eq("active", true).is("coach_id", null).order("sort_order");
  const coaches = ((data ?? []) as any[]).filter((c) => !isDemo(c)).map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name}`, birthday: c.birthday ?? null }));
  const known = new Set(coaches.map((c) => c.name.toLowerCase().trim()));
  return [...coaches, ...((staff ?? []) as any[]).filter((s) => !known.has(String(s.full_name).toLowerCase().trim())).map((s) => ({ id: s.id, name: s.full_name, birthday: s.birthday ?? null }))];
}

export async function setCoachBirthday(id: string, birthday: string | null): Promise<void> {
  if (birthday !== null && Number.isNaN(Date.parse(`2000-${birthday}T12:00:00Z`))) throw new Error("Date invalide.");
  const { data, error } = await db().from("coaches").update({ birthday }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (data?.length) return;
  const { data: staff, error: e2 } = await db().from("staff_members").update({ birthday }).eq("club_id", CLUB_ID).eq("id", id).select("id");
  if (e2 || !staff?.length) throw new Error(e2?.message ?? "Personne introuvable.");
}

async function send(to: string, m: { subject: string; html: string; text: string }, cc?: string): Promise<boolean> {
  const res = await getResendClient()
    .emails.send({ to, ...(cc ? { cc } : {}), ...m } as never)
    .catch((e: unknown) => ({ error: { message: e instanceof Error ? e.message : "erreur" } }));
  return !(res as { error?: unknown }).error;
}

/** Deux jours avant la fête d'un membre de l'équipe (éducateur, consultant, bureau), JP et la gérante reçoivent un courriel ;
 *  jamais la personne fêtée. Une fois par année. Un passage manqué se rattrape jusqu'au jour même. */
async function noticeTeamBirthdays(today: string): Promise<void> {
  const [{ data: coaches }, { data: staff }] = await Promise.all([
    db().from("coaches").select("id, first_name, last_name, birthday, birthday_notice_year").in("status", ["active", "consultant"]).not("birthday", "is", null),
    db().from("staff_members").select("id, full_name, birthday, birthday_notice_year").eq("club_id", CLUB_ID).eq("active", true).is("coach_id", null).not("birthday", "is", null)
  ]);
  const team = [...((coaches ?? []) as any[]).filter((c) => !isDemo(c)).map((c) => ({ ...c, table: "coaches", name: `${c.first_name} ${c.last_name}`.trim() })), ...((staff ?? []) as any[]).map((s) => ({ ...s, table: "staff_members", name: String(s.full_name).trim() }))];
  for (const p of team) {
    if (!/^\d{2}-\d{2}$/.test(String(p.birthday))) continue;
    const birthday = currentBirthday(`2000-${p.birthday}`, today, () => false);
    const left = daysBetween(today, birthday);
    const year = Number(birthday.slice(0, 4));
    if (left > TEAM_NOTICE_DAYS || p.birthday_notice_year === year) continue;
    await db().from(p.table).update({ birthday_notice_year: year }).eq("id", p.id);
    let ok = false;
    for (const to of teamNoticeTo(p.name, OWNER_NOTIFY_EMAIL, CHRISTINE_EMAIL)) ok = (await send(to, teamNoticeEmail(p.name, birthday, left))) || ok;
    if (!ok) await db().from(p.table).update({ birthday_notice_year: p.birthday_notice_year ?? null }).eq("id", p.id);
  }
}

/** Cron horaire : bonne fête aux éducateurs (8 h à 20 h) ; à 9 h, commande des gâteaux et avis aux parents, 7 jours
 *  avant, seulement si JP les a activés. Sans commande automatique, une tâche de JP avec la liste de la semaine. */
export async function runBirthdayParties(now = new Date()): Promise<{ coaches: number; cakes: number; notices: number; task: boolean }> {
  const today = torontoDay(now);
  const hour = Number(now.toLocaleString("en-US", { timeZone: "America/Toronto", hour: "numeric", hour12: false })) % 24;
  const out = { coaches: 0, cakes: 0, notices: 0, task: false };
  if (hour < 8 || hour >= 20) return out;
  const year = Number(today.slice(0, 4));
  await noticeTeamBirthdays(today).catch((e) => console.error("fêtes de l'équipe", e instanceof Error ? e.message : e));

  const { data: coaches } = await db().from("coaches").select("id, first_name, last_name, email, birthday, birthday_sent_year").eq("status", "active").not("birthday", "is", null);
  for (const c of (coaches ?? []) as any[]) {
    if (!c.email || isDemo(c) || c.birthday_sent_year === year || !/^\d{2}-\d{2}$/.test(String(c.birthday)) || !isBirthday(`2000-${c.birthday}`, today)) continue;
    // Réservé avant l'envoi : jamais deux courriels la même année.
    await db().from("coaches").update({ birthday_sent_year: year }).eq("id", c.id);
    if (await send(c.email, coachBirthdayEmail(String(c.first_name).trim()))) out.coaches += 1;
    else await db().from("coaches").update({ birthday_sent_year: null }).eq("id", c.id);
  }

  // Dès 9 h, et repris chaque heure si un passage a manqué : chaque envoi est noté, donc jamais deux fois.
  if (hour < 9) return out;
  const settings = await getPartySettings();
  if (!settings.cakeOn && !settings.parentNotice) return out;
  const upcoming = (await getParties({ today, horizon: NOTICE_LEAD_DAYS + 7 })).filter((p) => p.kind === "fille" && p.party && p.party.date > today);
  const allCakes = settings.cakeOn ? upcoming.filter((p) => !p.cakeOrdered && daysBetween(today, p.party!.date) <= ORDER_LEAD_DAYS) : [];
  // Un mot du parent (allergie) : jamais commandé tout seul, une personne lit d'abord.
  const auto = settings.autoOrder ? allCakes.filter((p) => !p.choice?.note) : [];
  const cakes = allCakes.filter((p) => !auto.includes(p));
  if (auto.length) {
    if (await send(settings.supplierEmail, cakeOrderEmail(settings, auto.map((p) => ({ firstName: p.firstName, age: p.ageOnDay, on: p.party!.date }))))) {
      for (const p of auto) await db().from("birthday_messages").update({ cake_year: Number(p.birthday.slice(0, 4)) }).eq("id", p.id);
      out.cakes = auto.length;
    }
  }
  if (cakes.length) {
    const first = cakes.map((p) => p.party!.date).sort()[0];
    await syncRefTask(`gateaux:${first}`, {
      title: `Commander ${cakes.length} gâteau${cakes.length > 1 ? "x" : ""} d'anniversaire`,
      details: [...cakes.map((p) => `${p.firstName}${p.ageOnDay ? `, ${p.ageOnDay} ans` : ""} : pratique du ${p.party!.date} (${p.party!.label})${p.choice?.note ? ` · mot du parent : ${p.choice.note}` : ""}`), "Une fois commandé, cochez « Gâteau commandé » dans Communications › Anniversaires."].join("\n"),
      due: today,
      skipIfDone: true
    });
    out.task = true;
  }

  if (settings.parentNotice) {
    for (const p of upcoming) {
      if (p.birthday < FAMILY_START || p.noticeSent || p.choice || !p.parentEmail) continue;
      const first = firstDay(p.birthday, p.party!.date, today);
      if (daysBetween(today, first) > NOTICE_LEAD_DAYS) continue;
      const token = p.token ?? crypto.randomBytes(18).toString("base64url");
      if (!p.token) {
        const { error } = await db().from("birthday_messages").update({ party_token: token }).eq("id", p.id);
        if (error) continue;
      }
      const ok = await send(p.parentEmail, partyNoticeEmail({ parentName: p.parentName, firstName: p.firstName, party: p.party!, cake: settings.cakeOn, link: `${env.publicSiteUrl}/fete/${token}` }));
      if (!ok) continue;
      await db().from("birthday_messages").update({ notice_year: Number(p.birthday.slice(0, 4)) }).eq("id", p.id);
      out.notices += 1;
    }
  }
  return out;
}
