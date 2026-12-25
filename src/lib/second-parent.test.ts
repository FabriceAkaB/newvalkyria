import { expect, it } from "vitest";
import { parseSecondParents } from "@/lib/second-parent";

it("deuxième parent : courriel en minuscules, inscriptions valides seulement, jamais une valeur brisée", () => {
  const id = "7e81a309-dadb-4458-bb22-7b554a200efd";
  expect(parseSecondParents(JSON.stringify({ " Maman@X.com ": [id, "abc", 3], "pas-un-courriel": [id], "vide@x.com": [] }))).toEqual({ "maman@x.com": [id] });
  expect([parseSecondParents("{brisé"), parseSecondParents(null), parseSecondParents([id])]).toEqual([{}, {}, {}]);
});
