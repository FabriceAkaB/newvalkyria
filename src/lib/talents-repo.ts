import "server-only";

import crypto from "node:crypto";

import { CLUB_ID } from "@/lib/club";
import { samePerson, type Stage } from "@/lib/structure-core";
import { getStructure, StructureInputError, todayLocal } from "@/lib/structure-repo";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { EMPTY_PROFILE, normalizeLog, normalizeProfile, sortTalents, type TalentCard, type TalentProfile } from "@/lib/talents-core";
import { syncRefTask } from "@/lib/team-tasks-repo";

const db = () => getSupabaseAdminClient() as any;
const BUCKET = "documents";
const TABLE = { membre: "staff_members", talent: "recruitment_candidates" } as const;
type Kind = keyof typeof TABLE;
const local = (ts: string | null) => (ts ? new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Toronto" }) : null);
const token = () => crypto.randomBytes(12).toString("base64url");
const check = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

/** Tout le monde : l'équipe d'aujourd'hui et les personnes à recruter. Jamais un taux ni une paie ici : la gérante lit cette page. */
export async function getTalents(): Promise<{ members: TalentCard[]; talents: TalentCard[]; today: string }> {
  const today = todayLocal();
  const [structure, staffRead, candRead, consultants] = await Promise.all([getStructure(), db().from("staff_members").select("id, coach_id, full_name, role, email, phone, notes, profile, form_token, form_filled_at").eq("club_id", CLUB_ID), db().from("recruitment_candidates").select("*").eq("club_id", CLUB_ID), db().from("coaches").select("id, first_name, last_name, role").eq("status", "consultant")]);
  check(consultants.error);
  check(staffRead.error);
  check(candRead.error);
  const staff = new Map<string, any>((staffRead.data as any[]).map((s) => [s.id, s]));
  const members: TalentCard[] = structure.people
    .filter((p) => p.active && p.team !== "a_venir" && !/d[ée]mo\b/i.test(p.name))
    .map((p) => {
      const s = p.staffId ? staff.get(p.staffId) : null;
      const profile = normalizeProfile(s?.profile);
      if (!profile.corps.length) profile.corps = [p.team === "direction" ? "dirigeant" : "educateur"];
      return { kind: "membre", key: p.key, id: p.staffId, coachId: p.coachId, name: p.name, role: p.role, email: p.email, phone: p.phone, notes: p.notes, profile, photo: null, formToken: s?.form_token ?? null, filledOn: local(s?.form_filled_at ?? null), stage: null, since: p.startedOn, nextOn: null, nextStep: null, log: [] };
    });
  // Un consultant n'est dans aucune liste d'éducateurs, mais il fait partie de l'équipe.
  for (const c of consultants.data as any[]) {
    const name = `${c.first_name} ${c.last_name}`.trim();
    if (members.some((m) => m.coachId === c.id || samePerson(m.name, name))) continue;
    const s = [...staff.values()].find((x) => x.coach_id === c.id);
    const profile = s ? normalizeProfile(s.profile) : { ...EMPTY_PROFILE };
    if (!profile.corps.length) profile.corps = ["educateur"];
    members.push({ kind: "membre", key: `coach:${c.id}`, id: s?.id ?? null, coachId: c.id, name: s?.full_name ?? name, role: s?.role ?? c.role ?? "Consultant", email: s?.email ?? null, phone: s?.phone ?? null, notes: s?.notes ?? null, profile, photo: null, formToken: s?.form_token ?? null, filledOn: local(s?.form_filled_at ?? null), stage: null, since: null, nextOn: null, nextStep: null, log: [] });
  }
  const talents: TalentCard[] = (candRead.data as any[])
    // Embauchée : elle est déjà dans l'équipe.
    .filter((c) => !(c.stage === "contrat" && members.some((m) => samePerson(m.name, c.full_name))))
    .map((c) => ({ kind: "talent", key: c.id, id: c.id, coachId: null, name: c.full_name, role: c.position, email: c.email, phone: c.phone, notes: c.notes, profile: normalizeProfile(c.profile), photo: null, formToken: c.form_token, filledOn: local(c.form_filled_at), stage: c.stage as Stage, since: c.stage_dates?.[c.stage] ?? local(c.created_at), nextOn: c.next_on ? String(c.next_on).slice(0, 10) : null, nextStep: c.next_step, log: normalizeLog(c.log) }));
  const all = [...members, ...talents];
  const paths = all.map((c) => c.profile.photoPath).filter(Boolean);
  const signed = paths.length ? await db().storage.from(BUCKET).createSignedUrls(paths, 3600) : { data: [] };
  const urls = new Map<string, string>(((signed.data ?? []) as any[]).filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]));
  for (const c of all) c.photo = urls.get(c.profile.photoPath) ?? (c.profile.photoUrl || null);
  return { members, talents: sortTalents(talents, today), today };
}

async function row(kind: Kind, id: string): Promise<any> {
  const { data, error } = await db().from(TABLE[kind]).select("*").eq("club_id", CLUB_ID).eq("id", id).maybeSingle();
  check(error);
  if (!data) throw new StructureInputError("Fiche introuvable.");
  return data;
}

/** Un éducateur du portail n'a pas toujours sa fiche dans Structure : on la crée la première fois. */
async function memberId(id: string | null, coachId: string | null): Promise<string> {
  if (id) return id;
  if (!coachId) throw new StructureInputError("Fiche introuvable.");
  const { data: known } = await db().from("staff_members").select("id").eq("club_id", CLUB_ID).eq("coach_id", coachId).maybeSingle();
  if (known) return known.id;
  const { data: coach } = await db().from("coaches").select("first_name, last_name, role, status").eq("id", coachId).maybeSingle();
  if (!coach) throw new StructureInputError("Éducateur introuvable.");
  const consultant = coach.status === "consultant";
  const { data, error } = await db()
    .from("staff_members")
    .insert({ club_id: CLUB_ID, coach_id: coachId, full_name: `${coach.first_name} ${coach.last_name}`.trim(), role: coach.role ?? "Éducateur", team: consultant ? "soutien" : "terrain", on_field: !consultant, certifications: [], available_days: [], sort_order: 50 })
    .select("id")
    .single();
  check(error);
  return data.id;
}

export interface TalentInput {
  kind: Kind;
  id: string | null;
  coachId: string | null;
  name: string;
  role: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  profile: unknown;
}
export async function saveTalent(i: TalentInput): Promise<string> {
  const now = new Date().toISOString();
  const base = { full_name: i.name.trim(), email: i.email?.trim() || null, phone: i.phone?.trim() || null, notes: i.notes?.trim() || null, updated_at: now };
  if (i.kind === "membre") {
    const id = await memberId(i.id, i.coachId);
    const before = await row("membre", id);
    // La photo a son propre bouton : une fiche ouverte plus tôt ne la fait jamais disparaître.
    const profile = { ...normalizeProfile(i.profile), photoPath: normalizeProfile(before.profile).photoPath };
    check((await db().from("staff_members").update({ ...base, role: i.role.trim(), profile }).eq("id", id)).error);
    return id;
  }
  if (i.id) {
    const before = await row("talent", i.id);
    const profile = { ...normalizeProfile(i.profile), photoPath: normalizeProfile(before.profile).photoPath };
    check((await db().from("recruitment_candidates").update({ ...base, position: i.role.trim(), profile }).eq("id", i.id)).error);
    return i.id;
  }
  const { data, error } = await db()
    .from("recruitment_candidates")
    .insert({ club_id: CLUB_ID, ...base, position: i.role.trim() || "À définir", stage: "potentiel", stage_dates: { potentiel: todayLocal() }, profile: { ...normalizeProfile(i.profile), photoPath: "" } })
    .select("id")
    .single();
  check(error);
  return data.id;
}

/** Une nouvelle au suivi, et la prochaine étape s'il y en a une. */
export async function followTalent(id: string, i: { text: string | null; nextOn: string | null; nextStep: string | null; by: string }): Promise<void> {
  const c = await row("talent", id);
  const log = normalizeLog(c.log);
  if (i.text?.trim()) log.unshift({ id: token(), on: todayLocal(), by: i.by, text: i.text.trim().slice(0, 1500) });
  check((await db().from("recruitment_candidates").update({ log: log.slice(0, 200), next_on: i.nextOn || null, next_step: i.nextStep?.trim().slice(0, 200) || null, updated_at: new Date().toISOString() }).eq("id", id)).error);
}

export async function talentLink(kind: Kind, id: string | null, coachId: string | null): Promise<string> {
  const real = kind === "membre" ? await memberId(id, coachId) : id;
  if (!real) throw new StructureInputError("Fiche introuvable.");
  const r = await row(kind, real);
  if (r.form_token) return r.form_token;
  const t = token();
  check((await db().from(TABLE[kind]).update({ form_token: t }).eq("id", real)).error);
  return t;
}

/** JPEG, PNG ou WebP de 3 Mo au plus, dans le stockage privé. */
function readImage(dataUrl: string): { body: Buffer; type: string } {
  const m = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  const body = m ? Buffer.from(m[2], "base64") : null;
  if (!m || !body || body.length > 3_000_000) throw new StructureInputError("Photo illisible : choisis une image JPEG ou PNG.");
  return { body, type: m[1] };
}
async function storePhoto(id: string, dataUrl: string): Promise<string> {
  const { body, type } = readImage(dataUrl);
  const path = `talents/${id}-${token().slice(0, 8)}.${type.split("/")[1].replace("jpeg", "jpg")}`;
  check((await db().storage.from(BUCKET).upload(path, body, { contentType: type })).error);
  return path;
}
export async function setTalentPhoto(kind: Kind, id: string | null, coachId: string | null, dataUrl: string): Promise<void> {
  const real = kind === "membre" ? await memberId(id, coachId) : id;
  if (!real) throw new StructureInputError("Fiche introuvable.");
  const r = await row(kind, real);
  const old = normalizeProfile(r.profile);
  const photoPath = await storePhoto(real, dataUrl);
  check((await db().from(TABLE[kind]).update({ profile: { ...old, photoPath } }).eq("id", real)).error);
  if (old.photoPath) await db().storage.from(BUCKET).remove([old.photoPath]);
}

/** Loi 25 : tout effacer d'une candidature fermée, photo comprise. */
export async function eraseTalentPhoto(id: string): Promise<void> {
  const path = normalizeProfile((await row("talent", id)).profile).photoPath;
  if (path) await db().storage.from(BUCKET).remove([path]);
}

/* ── Le formulaire public ───────────────────────────────── */

export const OPEN_FORM = "nouveau";
/** La personne derrière un lien ; null = lien inconnu. On ne renvoie que son nom, jamais nos notes. */
export async function findForm(t: string): Promise<{ kind: Kind; id: string; name: string; filled: boolean } | null> {
  if (!/^[\w-]{12,40}$/.test(t)) return null;
  for (const kind of ["talent", "membre"] as Kind[]) {
    const { data } = await db().from(TABLE[kind]).select("id, full_name, form_filled_at").eq("club_id", CLUB_ID).eq("form_token", t).maybeSingle();
    if (data) return { kind, id: data.id, name: data.full_name, filled: Boolean(data.form_filled_at) };
  }
  return null;
}

export interface FormAnswers {
  name: string;
  email: string;
  phone: string;
  profile: unknown;
  photo: string | null;
}
/** Champs que la personne remplit ; le reste (groupe, choix de JP, photo publique) nous appartient. */
const ANSWERED: (keyof TalentProfile)[] = ["licence", "licenceDetail", "played", "clubs", "studies", "expertise", "years", "ages", "strengths", "roles", "free", "city", "travels", "languages", "checkOk", "instagram", "link"];
export async function submitForm(t: string, a: FormAnswers): Promise<boolean> {
  const now = new Date().toISOString();
  let who = t === OPEN_FORM ? null : await findForm(t);
  if (!who && t !== OPEN_FORM) return false;
  if (a.photo) readImage(a.photo);
  if (!who) {
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const { count } = await db().from("recruitment_candidates").select("id", { count: "exact", head: true }).eq("club_id", CLUB_ID).gte("form_filled_at", since);
    if ((count ?? 0) >= 40) throw new StructureInputError("Trop de demandes aujourd'hui : écris-nous à info@newvalkyria.com.");
    const { data, error } = await db().from("recruitment_candidates").insert({ club_id: CLUB_ID, full_name: a.name.trim(), position: "À définir", stage: "candidat", stage_dates: { candidat: todayLocal() }, form_token: token(), profile: { group: "Formulaire" } }).select("id, full_name").single();
    check(error);
    who = { kind: "talent", id: data.id, name: data.full_name, filled: false };
  }
  const before = await row(who.kind, who.id);
  const old = normalizeProfile(before.profile);
  const next = normalizeProfile(a.profile);
  const merged: TalentProfile = { ...old };
  for (const k of ANSWERED) {
    const v = next[k];
    if (v !== null && v !== "" && !(Array.isArray(v) && !v.length)) (merged as unknown as Record<string, unknown>)[k] = v;
  }
  if (a.photo) merged.photoPath = await storePhoto(who.id, a.photo);
  const talent = who.kind === "talent";
  const moves = talent && ["potentiel", "annonce"].includes(before.stage);
  const role = merged.roles[0];
  check(
    (
      await db()
        .from(TABLE[who.kind])
        .update({
          profile: merged,
          form_filled_at: now,
          updated_at: now,
          // Le nom, le courriel et le téléphone d'un membre servent à la paie et au portail : seulement complétés, jamais remplacés.
          ...(talent ? { full_name: a.name.trim(), email: a.email.trim(), phone: a.phone.trim(), log: [{ id: token(), on: todayLocal(), by: "Formulaire", text: "Fiche remplie." }, ...normalizeLog(before.log)] } : { email: before.email ?? a.email.trim(), phone: before.phone ?? a.phone.trim() }),
          ...(talent && role && before.position === "À définir" ? { position: role } : {}),
          ...(moves ? { stage: "candidat", stage_dates: { ...(before.stage_dates ?? {}), candidat: todayLocal() } } : {})
        })
        .eq("id", who.id)
    ).error
  );
  if (a.photo && old.photoPath) await db().storage.from(BUCKET).remove([old.photoPath]);
  if (talent) await syncRefTask(`talent:${who.id}`, { title: `Talents : lire la fiche de ${a.name.trim()} et l'appeler`, due: todayLocal(), details: "Le formulaire vient d'être rempli : Entraîneurs, Talents." }).catch((e) => console.error("tâche talent", e));
  return true;
}
