import type { PrivateProgramView } from "@/components/private-program-content";
import { env } from "@/lib/env";
import { activeEarlyPrice, datesFromOf } from "@/lib/private-program-pricing";
import { countHeldPlaces, type PrivateProgram } from "@/lib/private-programs-repo";
import { getProgramDates } from "@/lib/session-programs-repo";

/** Marque affichée sur la page : New Valkyria (par défaut) ou FC Atlantic (programme garçons 2014,
 *  présenté sans mention de New Valkyria). Réglée dans presentation.brand. */
export type ProgramBrand = "nv" | "atlantic";

export function programBrand(program: Pick<PrivateProgram, "presentation">): ProgramBrand {
  return (program.presentation as { brand?: string } | null)?.brand === "atlantic" ? "atlantic" : "nv";
}

/** Programme « en attente » : seulement une inscription à la liste d'attente (aucune date ni prix). */
export function isWaitlistOnly(program: Pick<PrivateProgram, "presentation">): boolean {
  return Boolean((program.presentation as { waitlistOnly?: boolean } | null)?.waitlistOnly);
}

/** Programme « essai gratuit seulement » : la page n'offre que la réservation d'un essai (ex. 2018). */
export function isTrialOnly(program: Pick<PrivateProgram, "presentation">): boolean {
  return Boolean((program.presentation as { trialOnly?: boolean } | null)?.trialOnly);
}

/** Places affichées (JP, 17 déc. 2026, garçons 2018-2019) : presentation.shownPlaces = { left, baseHeld } affiche
 *  « left » places au moment du réglage, une de moins à chaque nouvelle inscription, jamais moins de 1 tant qu'il reste
 *  une vraie place, jamais plus que les vraies places ; les inscriptions restent ouvertes jusqu'à max_capacity. */
export function shownRemaining(presentation: unknown, remaining: number, held: number): number | null {
  const sp = (presentation as { shownPlaces?: { left?: number; baseHeld?: number } } | null)?.shownPlaces;
  if (!sp || typeof sp.left !== "number") return null;
  if (remaining <= 0) return 0;
  return Math.min(remaining, Math.max(1, sp.left - Math.max(0, held - Number(sp.baseHeld ?? held))));
}

export async function buildPrivateProgramView(program: PrivateProgram, live: boolean): Promise<PrivateProgramView> {
  const [dates, held] = await Promise.all([getProgramDates(program.slug as never), countHeldPlaces(program.slug)]);
  const remaining = Math.max(0, program.max_capacity - held);
  const presentation = (program.presentation ?? {}) as PrivateProgramView["presentation"];
  const waitlistOnly = isWaitlistOnly(program);
  const early = activeEarlyPrice(program);
  // Calendrier de la page à partir de presentation.datesFrom (les anciennes séances restent en base, ex. essais passés).
  const datesFrom = datesFromOf(program.presentation);
  const shownDates = datesFrom ? dates.filter((d) => d.session_date >= datesFrom) : dates;

  return {
    slug: program.slug,
    name: program.name,
    shortName: `${program.gender === "filles" ? "Filles" : program.gender === "mixte" ? "Joueurs" : "Garçons"} ${program.birth_years.replace("-", "–")}`,
    birthYearsLabel: program.birth_years.replace("-", " et "),
    genderLabel: program.gender === "filles" ? "Filles nées" : program.gender === "mixte" ? "Joueurs nés" : "Garçons nés",
    draft: !live,
    eligibleBirthYears: program.eligible_birth_years ?? [],
    priceCents: early?.cents ?? program.price_cents,
    regularPriceCents: program.price_cents,
    earlyPriceUntil: early?.until ?? null,
    saturdayPackageCents: waitlistOnly ? null : (program.saturday_package_price_cents ?? null),
    capacity: program.max_capacity,
    minCapacity: program.min_capacity,
    remaining,
    shownRemaining: shownRemaining(program.presentation, remaining, held),
    isFull: waitlistOnly || remaining <= 0,
    practices: program.practices_count ?? 16,
    matches: program.matches_count ?? 3,
    installmentFeeCents: program.installment_fee_cents,
    referralDiscountCents: program.referral_discount_cents,
    secondInstallmentDate: program.second_installment_date,
    dates: waitlistOnly ? [] : shownDates,
    presentation,
    origin: env.publicSiteUrl,
    brand: programBrand(program),
    waitlistOnly,
    trialOnly: isTrialOnly(program)
  };
}
