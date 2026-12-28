import Link from "next/link";

import { ideaPotential, ideaRaised, isActivity, TRIP_PROJECT, type FundIdea, type FundProject } from "@/lib/fundraising";
import { dollars } from "@/lib/launch-calculator";
import { TRIP_FRAME, type TripCost } from "@/lib/trip-plan";

/** Chapitre « Voyage et financement » du lancement : ce que le voyage coûte, et chaque activité pour le payer, avec celles
 *  qui démarrent pendant la saison. L'argent des familles n'entre jamais dans le résultat de la saison. */

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "UTC" });

export function LaunchTrip({ title, cost, funding, startsOn, endsOn }: { title: string; cost: TripCost; funding: { ideas: FundIdea[]; trip: FundProject } | null; startsOn: string | null; endsOn: string | null }) {
  const mine = (funding?.ideas ?? []).filter((x) => x.project === TRIP_PROJECT && x.status !== "non");
  const kept = mine.filter(isActivity).sort((a, b) => (a.on ?? "9").localeCompare(b.on ?? "9"));
  const open = mine.filter((x) => !isActivity(x)).sort((a, b) => (ideaPotential(b)?.cents ?? -1) - (ideaPotential(a)?.cents ?? -1));
  const inSeason = kept.filter((x) => x.on && startsOn && endsOn && x.on >= startsOn && x.on <= endsOn).length;
  const row = (x: FundIdea) => {
    const p = ideaPotential(x);
    return (
      <li key={x.id}>
        <span>
          <strong>{x.title}</strong>
          <small>{[x.on ? day(x.on) : x.when || "Date à choisir", ideaRaised(x) ? `${dollars(ideaRaised(x))} ramassés` : ""].filter(Boolean).join(" · ")}</small>
          {x.before ? <small>Avant : {x.before}</small> : null}
        </span>
        <b>{p ? `${p.atMost ? "au plus " : ""}${dollars(p.cents)}` : "—"}</b>
      </li>
    );
  };
  return (
    <>
      <p style={{ margin: 0 }}>
        <strong>{title}</strong> : {cost.girls} filles, {dollars(cost.parentCents)} par parent.{" "}
        {funding ? `${dollars(funding.trip.raisedCents)} ramassés sur ${dollars(funding.trip.goalCents)} visés par les activités retenues.` : "Le financement ne se lit pas pour l'instant."}
      </p>
      <p style={{ margin: 0 }}>
        Élite 2015–2016 seulement, de {TRIP_FRAME.min} à {TRIP_FRAME.max} filles, optionnel et hors des frais de saison. Matchs amicaux puis tournoi final. Comité de parents dès {TRIP_FRAME.committee}, tournois New Valkyria et levées de fonds. Engagement d&apos;un an : si une joueuse quitte avant, sa part levée reste dans la cagnotte.
      </p>
      <h3 className="sl-h3">Activités retenues : {kept.length}{inSeason ? `, dont ${inSeason} pendant la saison` : ""}</h3>
      {kept.length ? <ul className="sl-levers">{kept.map(row)}</ul> : <p className="mda-muted" style={{ margin: 0 }}>Aucune pour l&apos;instant : choisis-en une dans la liste.</p>}
      {open.length ? (
        <>
          <h3 className="sl-h3">Idées à décider : {open.length}</h3>
          <ul className="sl-levers">{open.map(row)}</ul>
        </>
      ) : null}
      <div className="sl-foot">
        <Link className="admin-btn-ghost sl-add" href="/admin/financement">Choisir et dater les activités</Link>
        <Link className="admin-btn-ghost sl-add" href="/admin/lancement/voyage">Prix du voyage</Link>
      </div>
      <small>Argent des familles : jamais dans le résultat de la saison.</small>
    </>
  );
}
