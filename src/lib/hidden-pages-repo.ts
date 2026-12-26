import { HIDDEN_PAGES, safePreviewPath, type HiddenPage } from "@/lib/hidden-pages";
import { installmentPayKey } from "@/lib/installment-pay";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { kioskKey } from "@/lib/survey-kiosk";

/** Un vrai exemple de chaque page cachée. Lecture seule. Quand l'ouverture d'une page note quelque chose (sondage
 *  « ouvert », tâche « vue »), on prend un exemple déjà ouvert : regarder le design ne change aucun suivi. */

const db = () => getSupabaseAdminClient() as any;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

/** La valeur d'une colonne de la première ligne trouvée ; une lecture qui échoue = pas d'exemple. */
async function first(query: PromiseLike<{ data: any[] | null; error: any }>, column: string): Promise<string | null> {
  const { data, error } = await Promise.resolve(query).catch(() => ({ data: null, error: true }));
  return error || !data?.length ? null : String(data[0][column] ?? "") || null;
}
const latest = (table: string, column: string) => db().from(table).select(column).not(column, "is", null).order("created_at", { ascending: false }).limit(1);

const EXAMPLES: Record<string, () => Promise<string | null>> = {
  "programme-prive": async () => {
    const slug = await first(db().from("session_programs").select("slug").eq("is_private", true).eq("published", true).eq("gender", "garcons").order("created_at", { ascending: false }).limit(1), "slug");
    return slug && `/prive/${slug}`;
  },
  offre: async () => {
    const open = await first(db().from("special_offers").select("token").is("paid_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(1), "token");
    const token = open ?? (await first(latest("special_offers", "token"), "token"));
    return token && `/offre/${token}`;
  },
  completer: async () => {
    const t = await first(latest("registration_completions", "token"), "token");
    return t && `/prive/completer/${t}`;
  },
  versement: async () => {
    const id = await first(db().from("registration_payment_plan_installments").select("id").eq("status", "failed").limit(1), "id");
    return id && `/paiement/versement/season/${id}?cle=${installmentPayKey("season", id)}`;
  },
  essai: async () => {
    const t = await first(db().from("registrations").select("trial_token").not("trial_token", "is", null).not("status", "in", "(cancelled,unavailable)").order("created_at", { ascending: false }).limit(1), "trial_token");
    return t && `/essai/${t}`;
  },
  sondage: async () => {
    const t = await first(db().from("survey_invites").select("token").not("opened_at", "is", null).order("created_at", { ascending: false }).limit(1), "token");
    return t && `/sondage/${t}`;
  },
  invitation: async () => {
    const t = await first(db().from("practice_invitations").select("token").not("sent_at", "is", null).order("created_at", { ascending: false }).limit(1), "token");
    return t && `/invitation/${t}`;
  },
  remise: async () => {
    const t = await first(db().from("shop_orders").select("pickup_token").not("pickup_token", "is", null).neq("status", "cancelled").order("created_at", { ascending: false }).limit(1), "pickup_token");
    return t && `/remise/${t}`;
  },
  fete: async () => {
    const t = await first(db().from("birthday_messages").select("party_token").not("party_token", "is", null).order("updated_at", { ascending: false }).limit(1), "party_token");
    return t && `/fete/${t}`;
  },
  photo: async () => {
    const t = await first(latest("players", "photo_token"), "photo_token");
    return t && `/photo/${t}`;
  },
  entrevue: async () => {
    const t = await first(latest("content_interviews", "token"), "token");
    return t && `/entrevue/${t}`;
  },
  "partenaire-club": async () => {
    const t = await first(latest("match_clubs", "partner_token"), "partner_token");
    return t && `/partenaire-club/${t}`;
  },
  avec: async () => {
    const c = await first(db().from("match_clubs").select("partner_code").not("partner_code", "is", null).eq("partner->>status", "accepte").limit(1), "partner_code");
    return c && `/avec/${c}`;
  },
  tournoi: async () => {
    const t = await first(db().from("hosted_tournaments").select("token").eq("data->>open", "true").order("created_at", { ascending: false }).limit(1), "token");
    return t && `/tournoi/${t}`;
  },
  pointage: async () => {
    const t = await first(latest("hosted_tournaments", "score_token"), "score_token");
    return t && `/pointage/${t}`;
  },
  partenariat: async () => {
    const t = await first(latest("partnership_offers", "token"), "token");
    return t && `/partenariat/${t}`;
  },
  contrat: async () => {
    const t = await first(latest("employee_contracts", "token"), "token");
    return t && `/contrat/${t}`;
  },
  tache: async () => {
    const t = await first(db().from("team_tasks").select("token").not("token", "is", null).not("seen_at", "is", null).order("created_at", { ascending: false }).limit(1), "token");
    return t && `/tache/${t}`;
  },
  borne: async () => {
    const id = await first(db().from("coach_activities").select("id").eq("activity_type", "Pratique").is("organization", null).lte("activity_date", today()).order("activity_date", { ascending: false }).limit(1), "id");
    return id && `/borne/${id}?cle=${kioskKey(id)}`;
  },
  arbitre: async () => {
    const t = await first(latest("referees", "token"), "token");
    return t && `/arbitres/${t}`;
  },
  "arbitre-match": async () => {
    const id = await first(db().from("match_slots").select("id").eq("active", true).gte("slot_date", today()).order("slot_date").limit(1), "id");
    return id && `/arbitres/match/${id}`;
  }
};

export async function getHiddenPages(): Promise<HiddenPage[]> {
  return Promise.all(HIDDEN_PAGES.map(async (p) => ({ ...p, url: safePreviewPath(p.path ?? (await EXAMPLES[p.key]?.().catch(() => null))) })));
}
