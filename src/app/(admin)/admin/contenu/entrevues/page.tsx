import { CandidatePicker, InterviewTable, SlotDelete, SlotForm, SoloSlotsButton } from "@/components/content-admin";
import { requireAdmin } from "@/lib/admin-auth";
import { COSY_GUIDE, COSY_SETUP, FILMED_STATUSES, INTERVIEW_GOAL, INTERVIEW_GUIDE, INTERVIEW_SETUP, INTERVIEWS_START, interviewsPerWeek, slotRemaining, soloInterviewSlots } from "@/lib/content-core";
import { slotLabel } from "@/lib/content-format";
import { interviewCandidates, listInterviews, listSlots, soloDays } from "@/lib/content-repo";

export const metadata = { title: "Entrevues — Création de contenu", robots: "noindex" };
export const dynamic = "force-dynamic";

const COSY_FROM = "2027-01-04";
const COSY_TO = "2027-02-28";

const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

/** Espace Contenu › Entrevues : le projet avant/après (P8.1, P3.2.07, P3.2.08). Les journées d'entrevues, les filles
 *  choisies, l'invitation aux familles (lien personnel pour choisir l'heure) et le guide de questions. */
export default async function EntrevuesPage() {
  await requireAdmin();
  const today = todayIso();
  const [slots, interviews, candidates, solos] = await Promise.all([listSlots(), listInterviews(), interviewCandidates(), soloDays(COSY_FROM, COSY_TO).catch(() => [])]);
  const cosyProposed = soloInterviewSlots(solos, COSY_FROM, COSY_TO).filter((p) => !slots.some((s) => s.day === p.day && s.start_time.slice(0, 5) === p.startTime));
  const cosyTaken = new Set(interviews.filter((i) => i.kind === "cosy").map((i) => i.registration_id));
  const cosyYes = candidates.filter((c) => c.imageConsent && !cosyTaken.has(c.registrationId));
  const cosyAsk = candidates.filter((c) => !c.imageConsent).length;
  const filmed = interviews.filter((i) => FILMED_STATUSES.includes(i.status)).length;
  const upcoming = slots.filter((s) => s.day >= today);
  const slotOptions = slots.map((s) => ({ ...s, label: slotLabel(s) }));
  const rows = interviews.map((i) => ({ ...i, slotLabel: slots.find((s) => s.id === i.slot_id) ? slotLabel(slots.find((s) => s.id === i.slot_id)!) : null }));
  const taken = new Set(interviews.map((i) => i.registration_id));

  return (
    <div className="admin-content">
      <div className="admin-section mda" style={{ maxWidth: 1100 }}>
        <header>
          <p className="mda-eyebrow">La preuve la plus forte : la joueuse et son parent, au début puis à la fin</p>
          <h1 className="mda-h1">Entrevues</h1>
          <p className="mda-lead">
            Objectif : {INTERVIEW_GOAL} filles d&apos;ici la fin de la saison, à partir de la semaine du 21 novembre. {filmed} filmée{filmed > 1 ? "s" : ""} jusqu&apos;ici ; rythme à tenir :{" "}
            {interviewsPerWeek(filmed, today)} par semaine. Les familles reçoivent une invitation et choisissent elles-mêmes leur moment : on sait qui vient quand.
          </p>
        </header>

        <section className="mda-card">
          <h2 className="mda-h2" style={{ marginTop: 0 }}>Entrevues cosy de janvier et février (journées solo, Noura filme)</h2>
          <p style={{ margin: "0 0 10px", color: "var(--adm-text-2)", fontSize: "0.9rem" }}>
            Pendant les solos du vendredi et du samedi au Club des Recrues : deux plages de 25 minutes juste après le dernier solo. Une joueuse assise, parfois avec un parent, qui parle à JP. À visage découvert : seulement les familles qui ont donné l&apos;autorisation photo.
          </p>
          {cosyProposed.length ? (
            <>
              <ul style={{ margin: "0 0 10px", paddingLeft: 18, fontSize: "0.88rem", display: "grid", gap: 3 }}>
                {cosyProposed.map((p) => (
                  <li key={`${p.day}-${p.startTime}`}>
                    {slotLabel({ day: p.day, start_time: p.startTime, end_time: p.endTime, place: p.place })}
                  </li>
                ))}
              </ul>
              <SoloSlotsButton from={COSY_FROM} to={COSY_TO} count={cosyProposed.length} />
            </>
          ) : (
            <p style={{ margin: "0 0 10px", fontSize: "0.88rem" }}>{solos.length ? "Les plages des journées solo sont déjà ajoutées (voir 1. ci-dessous)." : "Aucune journée solo trouvée dans MonClubSportif entre le 4 janvier et le 28 février."}</p>
          )}
          <p style={{ margin: "12px 0 0", fontSize: "0.88rem" }}>
            <strong>{cosyYes.length}</strong> fille{cosyYes.length > 1 ? "s" : ""} peu{cosyYes.length > 1 ? "vent" : "t"} être filmée{cosyYes.length > 1 ? "s" : ""} à visage découvert
            {cosyYes.length ? ` : ${cosyYes.map((c) => c.player).join(", ")}` : ""}. {cosyAsk} famille{cosyAsk > 1 ? "s" : ""} sans autorisation : leur demander l&apos;autorisation photo d&apos;abord (Mon compte de l&apos;espace famille). Choisis-les en 2. avec « Entrevue cosy » ; rien ne part sans ton clic « Envoyer l&apos;invitation ».
          </p>
        </section>

        <section className="mda-card">
          <h2 className="mda-h2" style={{ marginTop: 0 }}>1. Les journées d&apos;entrevues</h2>
          {upcoming.length ? (
            <ul style={{ margin: "0 0 14px", paddingLeft: 0, listStyle: "none", display: "grid", gap: 8 }}>
              {upcoming.map((s) => (
                <li key={s.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: "0.9rem" }}>
                  <span>
                    {slotLabel(s)} · {slotRemaining(s, interviews)} place(s) sur {s.capacity}
                    {s.note ? <span style={{ color: "var(--adm-text-3)" }}> · {s.note}</span> : null}
                  </span>
                  <SlotDelete id={s.id} />
                </li>
              ))}
            </ul>
          ) : (
            <p style={{ margin: "0 0 12px", color: "var(--adm-text-2)", fontSize: "0.9rem" }}>Aucune journée prévue. Ajoute la première ci-dessous.</p>
          )}
          <SlotForm defaultDay={today > INTERVIEWS_START ? today : INTERVIEWS_START} defaultPlace="Club des recrues" />
        </section>

        <section className="mda-card">
          <h2 className="mda-h2" style={{ marginTop: 0 }}>2. Les filles à interviewer</h2>
          <CandidatePicker candidates={candidates.map((c) => ({ ...c, taken: taken.has(c.registrationId) }))} />
        </section>

        <section className="mda-card-flush">
          <div className="mda-card-head">
            <h2 className="mda-h2">3. Invitations et suivi ({interviews.length})</h2>
          </div>
          <div style={{ padding: "0 16px 16px" }}>
            {rows.length ? <InterviewTable rows={rows} slots={slotOptions} /> : <p style={{ margin: 0, color: "var(--adm-text-2)" }}>Choisis d&apos;abord des filles ci-dessus.</p>}
          </div>
        </section>

        <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))" }}>
          {[...COSY_GUIDE, ...INTERVIEW_GUIDE].map((g) => (
            <section key={`${g.who}-${g.when}`} className="mda-card">
              <h2 className="mda-h2" style={{ marginTop: 0 }}>
                🎙️ {g.who} · {g.when}
              </h2>
              <ol style={{ margin: 0, paddingLeft: 18, fontSize: "0.88rem", display: "grid", gap: 5, lineHeight: 1.5 }}>
                {g.questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ol>
            </section>
          ))}
          <section className="mda-card">
            <h2 className="mda-h2" style={{ marginTop: 0 }}>🎬 Installer l&apos;entrevue</h2>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.88rem", display: "grid", gap: 5, lineHeight: 1.5 }}>
              {INTERVIEW_SETUP.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </section>
          <section className="mda-card">
            <h2 className="mda-h2" style={{ marginTop: 0 }}>Installer l&apos;entrevue cosy</h2>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.88rem", display: "grid", gap: 5, lineHeight: 1.5 }}>
              {COSY_SETUP.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
