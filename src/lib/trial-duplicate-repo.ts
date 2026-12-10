import { logAudit } from "@/lib/audit-repo";
import { normEmail, normName, sameName } from "@/lib/stripe-orphan-match";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/**
 * Une fille déjà inscrite à l'essai (ou avec un formulaire pas payé) que le parent inscrit de nouveau par le formulaire
 * complet ou un lien direct (JP, 9 déc. 2026) : une seule joueuse. L'inscription payée reste, l'ancienne fiche en attente
 * est annulée, son offre personnelle est fermée (aucun 2e paiement) et le cadeau promis par l'offre (sac à dos) est remis.
 * Même joueuse = même prénom et nom (accents, espaces, majuscules ignorés) et même courriel ou même nom de parent.
 */
export async function absorbDuplicateRegistrations(paid: Record<string, any>): Promise<string[]> {
  if (!paid?.id || !paid.season_id || !paid.player_first_name) return [];
  const db = getSupabaseAdminClient() as any;
  const player = `${normName(paid.player_first_name)}|${normName(paid.player_last_name)}`;
  const { data } = await db
    .from("registrations")
    .select("*")
    .eq("season_id", paid.season_id)
    .eq("status", "pending")
    .neq("id", paid.id)
    .limit(2000);
  const dups = ((data ?? []) as any[]).filter(
    (r) =>
      `${normName(r.player_first_name)}|${normName(r.player_last_name)}` === player &&
      (normEmail(r.parent_email) === normEmail(paid.parent_email) || sameName(r.parent_name, paid.parent_name))
  );
  if (!dups.length) return [];
  const now = new Date().toISOString();
  const playerName = `${String(paid.player_first_name).trim()} ${String(paid.player_last_name ?? "").trim()}`.trim();

  // Ce que l'ancienne fiche savait et que la nouvelle n'a pas (date de naissance, ville).
  const fill: Record<string, unknown> = {};
  for (const key of ["player_dob", "city"]) {
    const v = dups.find((d) => d[key])?.[key];
    if (!paid[key] && v) fill[key] = v;
  }
  if (Object.keys(fill).length) await db.from("registrations").update({ ...fill, updated_at: now }).eq("id", paid.id);

  for (const d of dups) {
    await db.from("registrations").update({ status: "cancelled", updated_at: now }).eq("id", d.id).eq("status", "pending");
    await logAudit({
      actorRole: "system",
      actorLabel: "Paiement Stripe",
      action: d.is_trial ? "trial_converted" : "registration_merged",
      entityType: "registration",
      entityId: d.id,
      entityLabel: playerName,
      before: { status: "pending", is_trial: Boolean(d.is_trial) },
      after: { status: "cancelled", note: `Même joueuse inscrite et payée par la fiche ${paid.id} : fiche en double annulée` }
    } as any).catch(() => null);
  }

  // Offres personnelles de l'ancienne fiche : fermées ; leur cadeau (ex. sac à dos) est donné une seule fois.
  const ids = new Set(dups.map((d) => d.id));
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data: offers } = await db.from("special_offers").select("*").is("paid_at", null).gte("created_at", since).limit(500);
  const mine = ((offers ?? []) as any[]).filter((o) => ((o.registrations ?? []) as any[]).some((x) => ids.has(x.registrationId)));
  const gift = mine.find((o) => o.bonus && o.bonus_product_id);
  for (const o of mine) await db.from("special_offers").update({ expires_at: now }).eq("id", o.id).is("paid_at", null);
  if (gift) {
    try {
      const { createOrder, decrementProductInventory, syncOrderTask } = await import("@/lib/shop-repo");
      const { data: product } = await db.from("products").select("id, name").eq("id", gift.bonus_product_id).maybeSingle();
      const { data: already } = await db.from("shop_orders").select("id").eq("registration_id", paid.id).eq("status", "paid").limit(1);
      if (product && !(already ?? []).length) {
        const { orderId } = await createOrder({
          customerName: paid.parent_name,
          customerEmail: paid.parent_email,
          customerPhone: paid.parent_phone ?? null,
          shippingAddress: null,
          shippingCity: null,
          shippingPostalCode: null,
          items: [{ productId: product.id, variantId: null, productName: `${product.name} (offert)`, variantLabel: null, unitPriceCents: 0, quantity: 1 }],
          registrationId: paid.id,
          seasonKey: paid.season_id ?? null
        } as any);
        await db.from("shop_orders").update({ status: "paid", notes: `Bonus de l'offre « ${gift.title} » (inscription faite par le formulaire)`, updated_at: now }).eq("id", orderId);
        await decrementProductInventory(product.id, 1);
        await syncOrderTask(orderId).catch(() => null);
      }
    } catch (error) {
      console.error("Cadeau de l'offre", error);
    }
  }
  return dups.map((d) => d.id);
}
