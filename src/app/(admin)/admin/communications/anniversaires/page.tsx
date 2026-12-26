import { Cake } from "lucide-react";

import { BirthdayCard } from "@/components/admin-birthday-card";
import { CoachBirthdayField, PartyChecks, PartySettingsForm } from "@/components/admin-birthday-party";
import { requireAdmin } from "@/lib/admin-auth";
import { collectGirls, getBirthdayOverview, torontoDay } from "@/lib/birthday-messages-repo";
import { FAMILY_START, longDay, whenLabel } from "@/lib/birthday-party";
import { getBirthdayChecks, getParties, getPartySettings, listCoachBirthdays } from "@/lib/birthday-party-repo";

export const metadata = { title: "Anniversaires — Admin New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const stat = (label: string, value: number) => (
  <div className="admin-stat-card">
    <p className="mda-muted" style={{ margin: 0, fontSize: "0.75rem" }}>{label}</p>
    <p style={{ margin: "4px 0 0", fontSize: "1.5rem", fontWeight: 600, color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{value}</p>
  </div>
);

/** Anniversaires des filles (JP, 17 déc. 2026) : un message pré-autorisé par fille, qui part tout seul au parent le
 *  matin de sa fête. Ici : combien sont prêts, les prochaines fêtes, et chaque texte à relire, modifier ou mettre en pause. */
export default async function BirthdaysPage() {
  await requireAdmin({ roles: ["admin", "gerante"] });
  const today = torontoDay();
  const [o, { missingDob }, parties, party, coaches, checks] = await Promise.all([getBirthdayOverview(today), collectGirls(today), getParties({ today, horizon: 30 }), getPartySettings(), listCoachBirthdays(), getBirthdayChecks()]);
  const cakesYear = o.byRelation.membre;
  const in30 = new Date(Date.parse(`${today}T12:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10);
  const soon = o.list.filter((r) => r.next <= in30);
  const later = o.list.filter((r) => r.next > in30);

  return (
    <div className="admin-content">
      <div className="admin-section mda">
        <header>
          <p className="mda-eyebrow">Communications · familles</p>
          <h1 className="mda-h1">Anniversaires</h1>
          <p className="mda-lead">
            Chaque fille qu&apos;on connaît (inscrite, venue à l&apos;essai, ancienne) a son message de bonne fête déjà écrit et autorisé. Il part tout seul au parent le matin de sa fête, entre 8 h et 20 h, une fois par année. Il est refait chaque matin avec ce qu&apos;on sait d&apos;elle (groupe, séances, titres de championne, matchs), sauf si vous l&apos;avez modifié. Jamais d&apos;offre ni de prix.
          </p>
        </header>

        <section className="mda-card" style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
          <Cake size={28} aria-hidden style={{ color: "var(--adm-accent)" }} />
          <div>
            <p style={{ margin: 0, fontSize: "2.25rem", fontWeight: 600, color: "var(--adm-text)", fontVariantNumeric: "tabular-nums" }}>{o.active}</p>
            <p className="mda-muted" style={{ margin: 0 }}>messages de bonne fête prêts et autorisés{o.total > o.active ? ` (${o.total - o.active} en pause)` : ""}</p>
          </div>
        </section>

        <div className="admin-stats" style={{ marginTop: 16 }}>
          {stat("Inscrites", o.byRelation.membre)}
          {stat("Venues à l'essai", o.byRelation.essai)}
          {stat("Anciennes et autres", o.byRelation.ancienne + o.byRelation.contact)}
          {stat("Personnalisés avec ses données", o.personalized)}
        </div>

        <section className="mda-card" style={{ marginTop: 16 }} aria-labelledby="verif">
          <h2 id="verif" className="mda-h" style={{ marginTop: 0, color: checks.length ? "var(--adm-bad)" : undefined }}>
            {checks.length ? `${checks.length} courriel${checks.length > 1 ? "s" : ""} pas parti${checks.length > 1 ? "s" : ""}` : today < FAMILY_START ? "Vérification : elle commence avec les fêtes de janvier" : "Vérification : tout est parti"}
          </h2>
          {checks.map((c) => (
            <p key={`${c.what}-${c.name}-${c.birthday}`} style={{ margin: "6px 0 0" }}>
              <strong>{c.name}</strong>, {longDay(c.birthday)} : {c.what === "avis" ? "le parent n'a pas été prévenu de la fête à la pratique" : "la bonne fête n'est pas partie"}{c.error ? ` (${c.error})` : ""}
            </p>
          ))}
          <p className="mda-muted" style={{ marginBottom: 0 }}>Revue à chaque ouverture, et montrée dans Aujourd&apos;hui dès qu&apos;un courriel manque.</p>
        </section>

        <h2 className="mda-h" style={{ marginTop: 28 }}>À fêter en vrai, dans les 30 prochains jours</h2>
        <p className="mda-muted" style={{ marginTop: 0 }}>Chaque fille inscrite est fêtée à la pratique la plus proche de sa fête. La borne et le portail des coachs le rappellent, avec un message qui surgit 3 jours avant. Le parent prévenu peut choisir un autre jour, avant ou après, et signaler une allergie.</p>
        {parties.length ? (
          <ul className="mda-card" style={{ listStyle: "none", margin: 0 }}>
            {parties.map((p, i) => (
              <li key={p.key} style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "10px 0", borderTop: i ? "1px solid var(--adm-line)" : undefined }}>
                <span style={{ minWidth: 0 }}>
                  <strong>{p.name}</strong>{p.ageOnDay ? `, ${p.ageOnDay} ans` : ""} : {whenLabel(p.birthday, today)}
                  <span className="mda-muted" style={{ display: "block", fontSize: "0.85rem" }}>
                    {p.party ? `À souligner ${whenLabel(p.party.date, today)}, ${p.party.start.replace(":", " h ")} (${p.party.label})` : p.kind === "coach" ? "Le mot de l'académie part le matin de sa fête" : p.choice?.answer === "aucune" ? "La famille préfère ne pas la fêter devant le groupe" : "Aucune pratique prévue près de sa fête : le message suffit"}
                    {p.choice ? " · choisi par la famille" : p.noticeSent ? " · parent prévenu, sans réponse" : ""}
                    {p.choice?.note ? <span style={{ display: "block", color: "var(--adm-text)" }}>Mot du parent : {p.choice.note}</span> : null}
                  </span>
                </span>
                {p.kind === "fille" ? <PartyChecks id={p.id} cakeOn={party.cakeOn} cakeOrdered={p.cakeOrdered} celebrated={p.celebrated} /> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mda-muted">Aucune fête dans les 30 prochains jours.</p>
        )}

        <div className="mda-cols-2" style={{ marginTop: 16 }}>
          <section className="mda-card">
            <h2 className="mda-h" style={{ marginTop: 0 }}>Gâteau et avis au parent</h2>
            <PartySettingsForm settings={party} />
            <p className="mda-muted" style={{ marginBottom: 0 }}>
              {cakesYear} filles inscrites, donc environ {cakesYear} gâteaux par année{party.unitCents !== null ? `, soit ${Math.round((cakesYear * party.unitCents) / 100).toLocaleString("fr-CA")} $` : " (coût : à calculer dès que le prix est connu)"}.
            </p>
          </section>
          <section className="mda-card">
            <h2 className="mda-h" style={{ marginTop: 0 }}>Anniversaires des coachs</h2>
            <p className="mda-muted" style={{ marginTop: 0 }}>Un mot de l&apos;académie part tout seul le matin de leur fête, et l&apos;équipe est prévenue.</p>
            {coaches.map((c) => (
              <CoachBirthdayField key={c.id} id={c.id} name={c.name} birthday={c.birthday} />
            ))}
          </section>
        </div>

        <h2 className="mda-h" style={{ marginTop: 28 }}>Les messages des 30 prochains jours</h2>
        {soon.length ? (
          <div style={{ display: "grid", gap: 12 }}>
            {soon.map((r) => <BirthdayCard key={r.id} row={r} today={today} />)}
          </div>
        ) : (
          <p className="mda-muted">Aucune fête dans les 30 prochains jours.</p>
        )}

        {missingDob.length ? (
          <>
            <h2 className="mda-h" style={{ marginTop: 28 }}>Sans date de naissance ({missingDob.length})</h2>
            <p className="mda-muted" style={{ marginTop: 0 }}>Ces filles n&apos;ont pas de date de naissance dans nos fiches : leur message se crée tout seul dès que la date est ajoutée (inscription ou profil de l&apos;espace famille).</p>
            <p style={{ fontSize: "0.875rem", color: "var(--adm-text-2)", lineHeight: 1.6 }}>{missingDob.map((m) => m.name).join(" · ")}</p>
          </>
        ) : null}

        <details style={{ marginTop: 28 }}>
          <summary className="mda-h" style={{ cursor: "pointer" }}>Toutes les autres fêtes de l&apos;année ({later.length})</summary>
          <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
            {later.map((r) => <BirthdayCard key={r.id} row={r} today={today} />)}
          </div>
        </details>
      </div>
    </div>
  );
}
