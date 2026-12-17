import { NextResponse } from "next/server";
import { z, ZodError } from "zod";

import { jsonError } from "@/lib/http";
import { getRequestOrigin } from "@/lib/request-origin";
import { getStripeClient } from "@/lib/stripe";
import { isValidPhone } from "@/lib/form-validation";
import { checkSlotPass } from "@/lib/match-links";
import { MATCH_FORMAT, reservedFor, restrictionLabel } from "@/lib/match-slots-core";
import {
  cancelBookings,
  getRequestsForProfile,
  getSlotsWithAvailability,
  getTeamProfileByToken,
  MatchConflictError,
  MATCH_RESERVATION_MINUTES,
  MAX_SLOTS_PER_TEAM,
  reserveSlots,
  setBookingsCheckoutSession
} from "@/lib/match-slots-repo";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const token = params.get("equipe");
  // Lien de paiement direct (?plage=…&cle=…) : cette plage (et sa double cédule) est ouverte à ce club d'office.
  const plage = params.get("plage");
  const directId = checkSlotPass(plage, params.get("cle")) ? plage : null;
  const profile = token ? await getTeamProfileByToken(token) : null;
  const requests = profile ? await getRequestsForProfile(profile.id) : [];
  // Le lien direct marche aussi pour une plage pas encore en vente (masquée de la page) : elle n'apparaît qu'à ce club.
  const all = await getSlotsWithAvailability({ includeInactive: Boolean(directId) });
  // Une plage réservée (ou une double cédule dont une moitié l'est) disparaît de la page publique.
  const directSlot = directId ? all.find((s) => s.id === directId) : null;
  // Plage « réservée pour un club » (JP, 16 déc. 2026) : ouverte d'office à ce club (reconnu par sa fiche), fermée
  // à tout autre club qui a une fiche. Sans fiche, le paiement refait la vérification (reserveSlots).
  const reservedKey = (s: (typeof all)[number]) => reservedFor({ planned_org_key: s.planned_org_key ?? null, reserved_at: s.reserved_at ?? null });
  const mine = (s: (typeof all)[number]) => Boolean(profile && reservedKey(s) && reservedKey(s) === profile.org_key);
  const closedToMe = (s: (typeof all)[number]) => Boolean(profile && reservedKey(s) && reservedKey(s) !== profile.org_key);
  const isDirect = (s: (typeof all)[number]) => mine(s) || Boolean(directSlot && (s.id === directSlot.id || (directSlot.double_group && s.double_group === directSlot.double_group)));
  // Une plage « en attente » reste payable par le club qui a reçu son lien direct.
  const open = (s: (typeof all)[number]) => !closedToMe(s) && (s.available || (isDirect(s) && s.openForDirect));
  const blockedGroups = new Set(all.filter((s) => !open(s) && s.double_group).map((s) => s.double_group));
  const slots = all.filter((s) => (s.active || isDirect(s)) && open(s) && !(s.double_group && blockedGroups.has(s.double_group)));
  return NextResponse.json({
    maxPerTeam: MAX_SLOTS_PER_TEAM,
    /** Lien direct : la plage visée, ou « taken » si elle n'est plus libre. */
    direct: directId ? (directSlot && slots.some((s) => s.id === directId) ? directId : "taken") : null,
    slots: slots.map((s) => ({
      id: s.id,
      date: s.slot_date,
      start: s.start_time,
      end: s.end_time,
      location: s.location,
      field: s.field_label,
      depositCents: s.price_cents,
      balanceDueCents: s.balance_due_cents,
      format: s.match_format || MATCH_FORMAT,
      opponent: s.opponent,
      allowedGender: s.allowed_gender,
      birthYearMin: s.birth_year_min,
      birthYearMax: s.birth_year_max,
      restriction: restrictionLabel(s),
      preferred: s.preferred_note,
      rules: {
        allowed_gender: s.allowed_gender,
        birth_year_min: s.birth_year_min,
        birth_year_max: s.birth_year_max,
        restriction_note: null,
        allowed_categories: s.allowed_categories
      },
      doubleGroup: s.double_group,
      allowRequests: s.allow_requests,
      request: isDirect(s) ? "approved" : (requests.find((r) => r.slot_id === s.id)?.status ?? null),
      direct: isDirect(s),
      notes: s.notes,
      available: open(s)
    }))
  });
}

const schema = z.object({
  profileId: z.string({ message: "Remplissez d'abord le formulaire de votre équipe." }).uuid("Remplissez d'abord le formulaire de votre équipe."),
  slotIds: z.array(z.string().min(1)).min(1, "Choisissez au moins une plage.").max(MAX_SLOTS_PER_TEAM, `Une équipe ne peut réserver que ${MAX_SLOTS_PER_TEAM} plages.`),
  orgName: z.string().trim().min(2, "Nom de l'académie ou du club requis"),
  teamGender: z.enum(["filles", "garcons", "mixte"], { message: "Genre de l'équipe requis" }),
  teamBirthYear: z.number().int().min(2000, "Année de naissance invalide").max(2026, "Année de naissance invalide"),
  teamBirthYearTo: z.number().int().min(2000).max(2026).nullable().optional(),
  teamLabel: z.string().trim().min(1, "Nom ou catégorie de l'équipe requis"),
  contactName: z.string().trim().min(2, "Nom du responsable requis"),
  contactEmail: z.string().trim().email("Courriel invalide"),
  contactPhone: z.string().refine(isValidPhone, "Numéro de téléphone invalide (10 chiffres)"),
  notes: z.string().optional(),
  termsAccepted: z.boolean().refine((v) => v, { message: "L'acceptation des conditions est obligatoire" }),
  plage: z.string().optional().nullable(),
  cle: z.string().optional().nullable()
});

/** Réserve 1 ou 2 plages de match (une double cédule en bloc) et ouvre le paiement Stripe.
 *  Depuis nov. 2026 : le prix complet de la plage est payé en ligne (pas de solde) ; si une
 *  plage a encore un solde (balance_due_cents > 0), le paiement en ligne est un acompte.
 *  Prix, admissibilité et règles (2 plages max par équipe) toujours validés côté serveur. */
export async function POST(request: Request) {
  try {
    const payload = schema.parse(await request.json());
    const { bookings, slots, totalCents, balanceCents } = await reserveSlots({
      slotIds: payload.slotIds,
      orgName: payload.orgName,
      teamLabel: payload.teamLabel,
      contactName: payload.contactName,
      contactEmail: payload.contactEmail,
      contactPhone: payload.contactPhone,
      teamGender: payload.teamGender,
      teamBirthYear: payload.teamBirthYear,
      teamBirthYearTo: payload.teamBirthYearTo ?? payload.teamBirthYear,
      profileId: payload.profileId,
      notes: payload.notes?.trim() || null,
      directSlotId: checkSlotPass(payload.plage, payload.cle) ? payload.plage : null
    });

    try {
      const stripe = getStripeClient();
      const baseUrl = getRequestOrigin(request);
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: payload.contactEmail,
        payment_method_types: ["card"],
        expires_at: Math.floor(Date.now() / 1000) + MATCH_RESERVATION_MINUTES * 60,
        line_items: bookings.map((b) => {
          const s = slots.find((x) => x.id === b.slot_id)!;
          const label = new Date(s.slot_date + "T12:00:00").toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" });
          return {
            quantity: 1,
            price_data: {
              currency: "cad",
              product_data: {
                name: `${b.balance_due_cents > 0 ? "Acompte de réservation" : "Réservation"} — match New Valkyria, ${label}, ${s.start_time}`,
                description:
                  b.balance_due_cents > 0
                    ? `${payload.orgName} (${payload.teamLabel}) · solde de ${(b.balance_due_cents / 100).toFixed(2).replace(".", ",")} $ payable le jour du match`
                    : `${payload.orgName} (${payload.teamLabel}) · match payé au complet`
              },
              unit_amount: b.price_cents
            }
          };
        }),
        metadata: { checkoutType: "match-slot", bookingIds: bookings.map((b) => b.id).join(",") },
        success_url: `${baseUrl}/prive/matchs/confirmation?ids=${bookings.map((b) => b.id).join(",")}`,
        cancel_url: `${baseUrl}/prive/matchs?cancelled=1`
      });
      if (!session.url) throw new Error("Stripe n'a pas retourné d'URL de paiement.");
      await setBookingsCheckoutSession(bookings.map((b) => b.id), session.id);
      return NextResponse.json({ ok: true, checkoutUrl: session.url, totalCents, balanceCents });
    } catch (stripeError) {
      await cancelBookings(bookings.map((b) => b.id), "Paiement non démarré").catch(() => {});
      throw stripeError;
    }
  } catch (error) {
    if (error instanceof ZodError) return jsonError(error.issues[0]?.message ?? "Données invalides", 422);
    if (error instanceof MatchConflictError) return NextResponse.json({ error: error.message, code: "conflict" }, { status: 409 });
    if (error instanceof Error) return jsonError(error.message, 422);
    return jsonError("Erreur serveur", 500);
  }
}
