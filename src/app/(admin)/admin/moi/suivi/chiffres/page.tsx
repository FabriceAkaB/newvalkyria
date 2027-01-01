import { NumbersForm } from "@/components/jp-suivi";
import { NoPlan, SuiviPage } from "@/components/jp-suivi-page";
import { Bar } from "@/components/mandalart/ui";
import { requireAdmin } from "@/lib/admin-auth";
import { addDays } from "@/lib/jp-core";
import { leadCost, moneyAt, pace } from "@/lib/jp-suivi-kpis";
import { getNumbers } from "@/lib/jp-suivi-repo";
import { dollars } from "@/lib/launch-calculator";

export const metadata = { title: "Mes chiffres — Espace JP", robots: "noindex" };
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const pct = (x: number) => `${Math.round(x * 100)} %`;
/** La cible de remplissage de son plan. */
const AIM = 0.85;

/** New Valkyria et JP Coach, toujours dans deux cartes ; une projection seulement quand de vraies ventes existent. */
export default async function SuiviNumbersPage() {
  await requireAdmin({ roles: ["admin"] });
  const v = await getNumbers();
  if (!v) return <SuiviPage><NoPlan /></SuiviPage>;
  const { plan, now, nv } = v;
  // Les réservations de la base visent 70 % des places : le rythme ramène au remplissage prévu à l'ouverture.
  const nvFill = nv && nv.shouldBe > 0 && nv.capacity ? Math.min(1, (nv.count / nv.shouldBe) * (nv.goal / nv.capacity)) : null;
  const rhythm = pace(plan.offers, plan.milestones, plan.opensOn, now);
  const persoFill = rhythm === null ? null : Math.min(1, rhythm * AIM);
  const at = (key: "nv" | "perso" | "winter", fill: number) => moneyAt(plan.money, key, fill);
  const goal = { nv: at("nv", AIM), perso: at("perso", AIM) + at("winter", AIM) };
  const plays = { nv: nvFill === null ? null : at("nv", nvFill), perso: persoFill === null ? null : at("perso", persoFill) + at("winter", persoFill) };
  const cost = leadCost(now);
  const stale = now && now.on < addDays(v.today, -8);
  const card = (title: string, aim: number, money: number | null, fill: number | null, wait: string) => (
    <section className="mda-card sv-card">
      <h2>{title}</h2>
      <p className="mda-num">{money === null ? "—" : dollars(money)}</p>
      <p className="sv-muted">{money === null || fill === null ? wait : `À ce rythme : ${pct(fill)} des places.`} Cible à 85 % : {dollars(aim)}.</p>
      <Bar value={money === null ? 0 : money / aim} color={fill !== null && fill < 0.8 ? "var(--adm-warn)" : undefined} />
    </section>
  );
  return (
    <SuiviPage wide>
      <header>
        <p className="mda-eyebrow">Pour toi sur 12 mois, avant impôt</p>
        <h1 className="mda-h1">{plays.nv !== null && plays.perso !== null ? `${dollars(plays.nv + plays.perso)} à ce rythme` : "Pas encore de ventes à mesurer"}</h1>
        <p className="mda-lead">Ton plan à 85 % : {dollars(goal.nv)} de New Valkyria et {dollars(goal.perso)} de JP Coach, soit {dollars(goal.nv + goal.perso)}. Il manque {dollars(plan.goalCents - goal.nv - goal.perso)} pour ton objectif de {dollars(plan.goalCents)}.</p>
      </header>
      <div className="mda-cols-2">
        {card("New Valkyria", goal.nv, plays.nv, nvFill, nv ? "Les ventes ne sont pas ouvertes." : "Les réservations n'ont pas pu être lues.")}
        {card("JP Coach", goal.perso, plays.perso, persoFill, "Aucune vente notée depuis l'ouverture.")}
      </div>
      <p className="sv-muted">Ces montants suivent ton plan d’année du 1er janvier, été et hiver au même remplissage. Ta paie calculée avec tes vraies charges est dans Budgets 2027.</p>
      <section className="mda-cols-3">
        <div className="mda-card"><p className="mda-num">{now?.diagnostics ?? "—"}</p><p className="mda-label">Diagnostics reçus</p></div>
        <div className="mda-card"><p className="mda-num">{now?.diagnostics && now.families !== null ? pct(now.families / now.diagnostics) : "—"}</p><p className="mda-label">Diagnostics devenus des familles</p></div>
        <div className="mda-card"><p className="mda-num" style={{ color: cost !== null && cost > plan.maxLeadCents ? "var(--adm-bad)" : undefined }}>{cost === null ? "—" : dollars(cost, true)}</p><p className="mda-label">Publicité par diagnostic, {dollars(plan.maxLeadCents)} au plus</p></div>
      </section>
      {stale ? <p className="sv-note">Derniers chiffres notés le {now!.on}.</p> : null}
      <NumbersForm offers={plan.offers} now={now} followers={v.followers} />
      <section className="mda-card sv-card">
        <h2>Abonnés</h2>
        <div className="sv-scroll">
          <table className="sv-table">
            <thead><tr><th>Compte</th><th>Abonnés</th><th>7 jours</th><th>Lu le</th></tr></thead>
            <tbody>{v.followers.map((f) => <tr key={f.scope + f.channel}><th>{f.scope === "perso" ? "JP Coach" : "New Valkyria"}, {f.label}</th><td>{f.followers?.toLocaleString("fr-CA") ?? "—"}</td><td>{f.gained === null ? "—" : `${f.gained > 0 ? "+" : ""}${f.gained}`}</td><td>{f.on ? `${f.on}${f.auto ? ", tout seul" : ""}` : "—"}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
    </SuiviPage>
  );
}
