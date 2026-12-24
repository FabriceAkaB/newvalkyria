import { normalizeCity } from "@/lib/avatar-core";
import { buildBook, type BookEntry, type BookFamily, type BookStatus } from "@/lib/client-book";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Lecture du carnet des familles : toutes les tables d'inscription, d'essai et de contact, jamais recopiées ailleurs. */

const db = () => getSupabaseAdminClient() as any;

async function rows(table: string, cols: string): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db().from(table).select(cols).order("created_at", { ascending: false }).range(from, from + 999);
    if (error) throw new Error(`${table} : ${error.message}`);
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) return out;
  }
}

export async function getClientBook(): Promise<BookFamily[]> {
  const [regs, seasons, sessions, programs, se, boys, leads, prospects, orders] = await Promise.all([
    rows("registrations", "parent_name, parent_email, parent_phone, player_first_name, player_last_name, player_dob, category_id, status, is_trial, season_id, city, postal_address, postal_code, created_at"),
    rows("seasons", "id, label, is_active, created_at"),
    rows("session_program_registrations", "parent_name, parent_email, parent_phone, player_first_name, player_last_name, player_dob, birth_year, status, program_slug, city, created_at"),
    rows("session_programs", "slug, name, gender, created_at"),
    rows("sport_etudes_registrations", "parent_first_name, parent_last_name, parent_email, parent_phone, player_first_name, player_last_name, player_dob, status, created_at"),
    rows("boys_trials", "parent_name, parent_email, parent_phone, player_first_name, player_last_name, birth_year, created_at"),
    rows("leads", "parent_name, email, phone, player_age, goal, status, city, created_at"),
    rows("trial_prospects", "parent_name, parent_email, parent_phone, first_name, last_name, birth_year, created_at"),
    rows("shop_orders", "customer_email, shipping_address, shipping_city, shipping_postal_code, created_at")
  ]);
  const season = new Map(seasons.map((s) => [s.id, s]));
  const program = new Map(programs.map((p) => [p.slug, p]));
  const base = (r: any) => ({ email: r.parent_email ?? null, parent: r.parent_name ?? null, phone: r.parent_phone ?? null, first: r.player_first_name ?? null, last: r.player_last_name ?? null, at: String(r.created_at ?? "") });
  const entries: BookEntry[] = [];
  for (const r of regs) {
    if (r.season_id === "demo") continue;
    const s = season.get(r.season_id);
    const status: BookStatus = r.status === "paid" ? (s?.is_active ? "inscrite" : "ancienne") : r.is_trial ? "essai" : "contact";
    entries.push({ ...base(r), birth: r.player_dob ?? r.category_id ?? null, gender: "fille", status, where: s?.label ?? "Saison", city: r.city, address: [r.postal_address, r.postal_code].filter(Boolean).join(", ") });
  }
  for (const r of sessions) {
    const p = program.get(r.program_slug);
    const recent = Date.now() - Date.parse(r.created_at) < 200 * 86_400_000;
    entries.push({ ...base(r), birth: r.player_dob ?? (r.birth_year ? String(r.birth_year) : null), gender: p?.gender === "filles" ? "fille" : p?.gender === "garcons" ? "garcon" : null, status: r.status === "paid" || r.status === "confirmed" ? (recent ? "inscrite" : "ancienne") : "contact", where: p?.name ?? r.program_slug, city: r.city });
  }
  for (const r of se) entries.push({ ...base(r), parent: `${r.parent_first_name ?? ""} ${r.parent_last_name ?? ""}`, birth: r.player_dob ?? null, gender: null, status: r.status === "paid" ? "ancienne" : "contact", where: "Sport-Études" });
  for (const r of boys) entries.push({ ...base(r), birth: r.birth_year ? String(r.birth_year) : null, gender: "garcon", status: "essai", where: "Essai garçons" });
  for (const r of leads) {
    const child = String(r.goal ?? "").match(/Joueuse:\s*([^·]+)/)?.[1]?.trim() ?? "";
    const [first, ...last] = child.split(/\s+/);
    entries.push({ email: r.email, parent: r.parent_name, phone: r.phone, first: first || null, last: last.join(" ") || null, birth: r.player_age ?? null, gender: child ? "fille" : null, status: r.status === "paid" ? "ancienne" : "contact", where: "Été 2026", at: String(r.created_at ?? ""), city: r.city });
  }
  for (const r of prospects) entries.push({ email: r.parent_email, parent: r.parent_name, phone: r.parent_phone, first: r.first_name, last: r.last_name, birth: r.birth_year ? String(r.birth_year) : null, gender: "fille", status: "contact", where: "Fille à suivre", at: String(r.created_at ?? "") });
  const book = buildBook(entries);
  // Une adresse de livraison de la boutique complète une famille déjà connue ; elle n'en crée jamais une.
  const byEmail = new Map(book.map((f) => [f.email, f]));
  for (const o of orders) {
    const f = byEmail.get(String(o.customer_email ?? "").trim().toLowerCase());
    if (!f || !o.shipping_address) continue;
    f.address ||= [o.shipping_address, o.shipping_city, o.shipping_postal_code].filter(Boolean).join(", ");
    f.city ||= normalizeCity(o.shipping_city) ?? "";
  }
  return book;
}
