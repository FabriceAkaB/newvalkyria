import type { HotelRow } from "@/lib/tournament-hotel";
import type { getAdminTournament } from "@/lib/tournaments-repo";

type Data = NonNullable<Awaited<ReturnType<typeof getAdminTournament>>>;

/** Chaque fille d'un tournoi avec sa réponse et sa chambre : la même liste pour la fiche et pour le résumé des tournois. */
export function hotelRowsOf(data: Data): HotelRow[] {
  return [
    ...data.people.map(({ girl, response }) => ({ girl: `${girl.firstName} ${girl.lastName}`, parentName: response?.parentName || girl.parentName, parentEmail: response?.parentEmail || girl.parentEmail, r: response })),
    ...data.others.map((r) => ({ girl: `${r.firstName} ${r.lastName}`, parentName: r.parentName ?? "", parentEmail: r.parentEmail ?? "", r }))
  ].map(({ r, ...x }) => ({ ...x, id: r?.id ?? null, answer: r?.response ?? null, lodging: r?.lodging ?? null, offerStatus: r?.offerStatus ?? null, stay: r?.stay ?? null }));
}
