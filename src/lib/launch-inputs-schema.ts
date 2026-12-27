import { z } from "zod";

import { FUNDING_ID, MAX_CONTINGENCY, MAX_COST_LINES, MAX_FUNDING_LINES, MAX_INCLUDED_ITEMS, MAX_MONTHS, MAX_SKIP_DATES, isIsoDate } from "@/lib/launch-calculator";

/** Entrées de la fiche d'un projet, telles que la route les accepte (api/admin/calculateur). À part de la route pour
 *  être testé : `normalizeInputs` doit toujours passer ce schéma sans rien perdre (launch-inputs-schema.test.ts). */

const cents = z.number().int().min(0).max(100_000_000);
const hours = z.number().min(0).max(100_000);
const isoDate = (msg: string) => z.string().refine(isIsoDate, msg);
const costKey = z.enum(["field", "coaches", "equipment", "insurance", "marketing"]);
// Chaque champ des entrées doit être ici : zod retire en silence une clé qu'il ne connaît pas (elle serait perdue).
const inputs = z.object({
  pitch: z.string().max(200).optional(),
  audience: z.string().max(120).optional(),
  variantOf: z.string().uuid().nullable().optional(),
  developing: z.boolean().optional(),
  priceCents: cents,
  months: z.number().int().min(0).max(MAX_MONTHS).optional(),
  jpLed: z.boolean().optional(),
  capacity: z.number().int().min(0).max(10_000),
  sessions: z.number().int().min(0).max(1_000),
  hoursPerSession: z.number().min(0).max(24),
  fieldMode: z.enum(["hourly", "contract"]),
  fieldHours: hours.nullable(),
  fieldHourlyCents: cents,
  fieldContractCents: cents,
  coachCount: z.number().int().min(0).max(100),
  coachHours: hours.nullable(),
  coachHourlyCents: cents,
  coachLines: z
    .array(z.object({ name: z.string().max(80), hours: hours.nullable(), hourlyCents: cents }))
    .max(20, "20 éducateurs au maximum.")
    .optional(),
  coachBudgetCents: cents.optional(),
  equipmentCents: cents,
  insuranceCents: cents,
  marketingCents: cents,
  paymentsPerFamily: z.number().min(0).max(24),
  presales: z.number().int().min(0).max(10_000).nullable(),
  startDate: isoDate("Date de début invalide.").nullable(),
  jpHours: hours.optional(),
  format: z.enum(["program", "camp"]).optional(),
  season: z.string().max(40).optional(),
  weeks: z.number().int().min(0).max(60).optional(),
  perWeek: z.number().int().min(0).max(2_000).optional(),
  daysPerWeek: z.number().min(0).max(7).optional(),
  installmentFeeCents: cents.optional(),
  installmentShare: z.number().min(0).max(1).optional(),
  endDate: isoDate("Date de fin invalide.").nullable().optional(),
  days: z.array(z.number().int().min(1).max(7)).max(7).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Heure de début invalide.").nullable().optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Heure de fin invalide.").nullable().optional(),
  location: z.string().max(120).optional(),
  skipDates: z.array(isoDate("Date sans séance invalide.")).max(MAX_SKIP_DATES, `${MAX_SKIP_DATES} dates sans séance au maximum.`).optional(),
  newShare: z.number().min(0).max(1).optional(),
  weeksPerChild: z.number().min(1).max(60).optional(),
  includedItems: z
    .array(
      z.object({
        label: z.string().max(60),
        for: z.enum(["inscrite", "enfant", "nouvelle", "groupe"]),
        costCents: cents.nullable(),
        optionPriceCents: cents.nullable(),
        optionShare: z.number().min(0).max(1)
      })
    )
    .max(MAX_INCLUDED_ITEMS, `${MAX_INCLUDED_ITEMS} articles au maximum.`)
    .optional(),
  costLines: z
    .array(z.object({ label: z.string().max(60), cents, per: z.enum(["fixe", "seance", "inscrite"]) }))
    .max(MAX_COST_LINES, `${MAX_COST_LINES} coûts au maximum.`)
    .optional(),
  contingencyPct: z.number().min(0).max(MAX_CONTINGENCY).optional(),
  fundingLines: z
    .array(
      z.object({
        id: z.string().regex(FUNDING_ID),
        kind: z.enum(["subvention", "salariale", "commandite", "ecole", "ville", "partenaire", "autre"]),
        name: z.string().max(80),
        amountCents: cents,
        per: z.enum(["fixe", "inscrite", "nature"]),
        covers: costKey.nullable(),
        status: z.enum(["a_demander", "demande", "accorde", "recu", "refuse"]),
        deadline: isoDate("Date limite invalide.").nullable(),
        note: z.string().max(300)
      })
    )
    .max(MAX_FUNDING_LINES, `${MAX_FUNDING_LINES} sources de financement au maximum.`)
    .optional(),
  fundingNone: z.boolean().optional(),
  zeroOk: z.array(costKey).max(5).optional(),
  planWho: z.record(z.string().regex(/^[a-z0-9:-]{1,40}$/), z.enum(["JP", "Christine"])).optional(),
  // Anciens champs : un onglet resté ouvert sur l'ancienne fiche est converti au lieu d'être refusé.
  otherFixedCents: cents.optional(),
  kitCents: cents.optional(),
  otherVariableCents: cents.optional(),
  grantCents: cents.optional(),
  grantCounted: z.boolean().optional(),
  welcomeItems: z.array(z.object({ label: z.string().max(60), cents })).max(20).optional()
});
export const calculatorInputsSchema = inputs;
export { cents as centsSchema };
