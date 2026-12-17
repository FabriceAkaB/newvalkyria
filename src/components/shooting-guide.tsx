import { Backpack, Camera, CalendarClock, Clapperboard, Heart, ListChecks, ShieldCheck, Timer } from "lucide-react";
import type { ReactNode } from "react";

import { ShotDiagram } from "@/components/shot-diagrams";
import { APPEALS, HOLIDAY_EDIT_DAY, HOLIDAY_HOURS, HOLIDAY_PLACE, HOLIDAY_SPARE_DAYS, holidayMornings, READY_BY_FIRST_POST, SESSION_FILMING, VALKYRIE_LIFE } from "@/lib/content-holiday-shoots";
import { CAMERA_KIT, clipCount, CTA, FORMATS, PRACTICE_MOMENTS, PRACTICE_SHOTS, SHOOT_RULES, SHOT_TYPES, shotLabel, shotListFor } from "@/lib/shooting-guide-core";

/** Le guide de tournage (P3.2.24), le même pour l'admin (/admin/contenu/guide) et le portail des éducateurs
 *  (/entraineur/guide-tournage) : la personne caméra, puis Will, filment « comme chez nous » sans JP. */

const icon = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;
const DAYS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const day = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
const hour = (t: string) => t.replace(/^0/, "").replace(":", " h ").replace(" h 00", " h");
const p: React.CSSProperties = { margin: 0, fontSize: "0.88rem", color: "var(--adm-text-2)", lineHeight: 1.5 };

function Section({ id, title, ic, lead, children }: { id: string; title: string; ic: ReactNode; lead?: string; children: ReactNode }) {
  return (
    <section className="mda-card" id={id} style={{ scrollMarginTop: 80 }}>
      <h2 className="mda-h2" style={{ marginTop: 0, display: "flex", gap: 8, alignItems: "center" }}>
        <span style={{ color: "var(--adm-accent)", display: "inline-flex" }}>{ic}</span>
        {title}
      </h2>
      {lead ? <p style={{ ...p, margin: "0 0 14px" }}>{lead}</p> : null}
      {children}
    </section>
  );
}

export function ShootingGuide({ consent }: { consent?: { given: number; total: number } | null }) {
  const gymClips = clipCount(shotListFor({ gym: true }));
  const fieldClips = clipCount(shotListFor({ gym: false }));
  return (
    <>
      <nav aria-label="Sections du guide" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {[
          ["fetes", "Tournages des Fêtes"],
          ["quand", "Quand filmer"],
          ["regles", "Les règles"],
          ["plans", "Les 9 plans"],
          ["pratique", "À chaque pratique"],
          ["formats", "Les formats"],
          ["materiel", "Le matériel"]
        ].map(([id, l]) => (
          <a key={id} href={`#${id}`} className="mda-pill" style={{ textDecoration: "none", padding: "6px 12px", fontSize: "0.8rem" }}>
            {l}
          </a>
        ))}
      </nav>

      <Section
        id="fetes"
        title="Tournages des Fêtes : 8 matins pour la réserve"
        ic={<CalendarClock {...icon} />}
        lead={`De ${hour(HOLIDAY_HOURS.from)} à ${hour(HOLIDAY_HOURS.to)} au ${HOLIDAY_PLACE}, JP au trépied (Will s'il est libre), aucune fille. Chaque corps se filme une fois, puis ses 3 accroches tout de suite : une vidéo, 3 versions. Reprise au besoin le ${HOLIDAY_SPARE_DAYS.map(day).join(" ou le ")} ; montage final le ${day(HOLIDAY_EDIT_DAY.date)} ; ${READY_BY_FIRST_POST.videos} vidéos montées au ${day(READY_BY_FIRST_POST.date)}, la veille de la première publication.`}
      >
        <div style={{ border: "1px solid var(--adm-line)", borderRadius: 10, padding: "10px 12px", marginBottom: 12 }}>
          <strong style={{ fontSize: "0.9rem", color: "var(--adm-text)" }}>Les 3 appels, filmés une fois le premier matin</strong>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: "0.85rem", display: "grid", gap: 3, color: "var(--adm-text)" }}>
            {APPEALS.map((a) => (
              <li key={a.id}>
                « {a.text} » <span style={{ color: "var(--adm-text-3)" }}>({a.use})</span>
              </li>
            ))}
          </ul>
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          {holidayMornings().map((m) => (
            <details key={m.date} style={{ border: "1px solid var(--adm-line)", borderRadius: 12, padding: "10px 14px" }}>
              <summary style={{ cursor: "pointer", fontSize: "0.92rem", color: "var(--adm-text)" }}>
                <strong style={{ textTransform: "capitalize" }}>{day(m.date)}</strong> · {m.theme}{" "}
                <span style={{ color: "var(--adm-text-3)", fontSize: "0.8rem" }}>({m.pieces.length} prises)</span>
              </summary>
              <ol style={{ margin: "10px 0 0", padding: 0, listStyle: "none", display: "grid", gap: 4 }}>
                {m.schedule.map((st) => (
                  <li key={st.at} style={{ display: "grid", gridTemplateColumns: "64px 1fr", gap: 8, fontSize: "0.83rem", lineHeight: 1.45 }}>
                    <span style={{ color: "var(--adm-accent)", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{st.at}</span>
                    <span style={{ color: "var(--adm-text)" }}>{st.what}</span>
                  </li>
                ))}
              </ol>
              <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
                {m.pieces.map((pc, i) => (
                  <article key={pc.key} style={{ borderTop: "1px solid var(--adm-line)", paddingTop: 10, display: "grid", gap: 6, fontSize: "0.84rem", lineHeight: 1.45 }}>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
                      <strong style={{ color: "var(--adm-text)" }}>
                        {i + 1}. {pc.title}
                      </strong>
                      <span className="mda-pill" data-tone={pc.account === "jpcoach" ? "warn" : "accent"} style={{ fontSize: "0.7rem" }}>
                        {pc.account === "jpcoach" ? "JP Coach" : "New Valkyria"}
                      </span>
                      {pc.publishOn ? <span style={{ color: "var(--adm-text-3)", fontSize: "0.78rem" }}>publié le {day(pc.publishOn)}</span> : null}
                    </div>
                    {pc.hooks.length ? (
                      <div>
                        <span style={{ color: "var(--adm-text-2)" }}>Accroches à filmer :</span>
                        <ol style={{ margin: "2px 0 0", paddingLeft: 20, color: "var(--adm-text)" }}>
                          {pc.hooks.map((h) => (
                            <li key={h}>« {h} »</li>
                          ))}
                        </ol>
                      </div>
                    ) : null}
                    <p style={{ ...p, fontSize: "0.84rem", color: "var(--adm-text)" }}>
                      <strong>Corps :</strong> {pc.body}
                    </p>
                    <p style={{ ...p, fontSize: "0.82rem" }}>
                      <strong style={{ color: "var(--adm-text)" }}>Cadrage :</strong> {pc.shots}
                    </p>
                    <p style={{ ...p, fontSize: "0.82rem" }}>
                      <strong style={{ color: "var(--adm-text)" }}>Appel :</strong> {pc.appeal}
                    </p>
                  </article>
                ))}
              </div>
              {m.extraHooks.length ? (
                <div style={{ borderTop: "1px solid var(--adm-line)", paddingTop: 10, marginTop: 10, fontSize: "0.84rem" }}>
                  <strong style={{ color: "var(--adm-text)" }}>Accroches de plus, face caméra (pour les pubs) :</strong>
                  <ul style={{ margin: "4px 0 0", paddingLeft: 18, color: "var(--adm-text)", display: "grid", gap: 2 }}>
                    {m.extraHooks.map((h) => (
                      <li key={h}>« {h} »</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </details>
          ))}
        </div>
      </Section>

      <Section
        id="quand"
        title="Quand filmer selon la séance (dès le 4 janvier)"
        ic={<Timer {...icon} />}
        lead="Le temps avec les filles passe d'abord : le contenu créatif se fait avant ou après, jamais pendant l'enseignement. Visage seulement pour une fille qui a l'autorisation photo ; jamais les garçons."
      >
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))" }}>
          {SESSION_FILMING.map((s) => (
            <article key={s.id} style={{ border: "1px solid var(--adm-line)", borderRadius: 12, padding: 14, display: "grid", gap: 8, alignContent: "start" }}>
              <div>
                <strong style={{ fontSize: "0.98rem", color: "var(--adm-text)" }}>{s.label}</strong>
                <div style={{ fontSize: "0.78rem", color: "var(--adm-text-3)", marginTop: 2 }}>{s.when}</div>
              </div>
              <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
                {s.moments.map((m) => (
                  <li key={m.at} style={{ display: "grid", gap: 2, fontSize: "0.84rem", lineHeight: 1.45 }}>
                    <span style={{ display: "flex", gap: 6, alignItems: "baseline", flexWrap: "wrap" }}>
                      <strong style={{ color: "var(--adm-text)" }}>{m.at}</strong>
                      <span className="mda-pill" data-tone={m.creative ? "accent" : undefined} style={{ fontSize: "0.7rem" }}>
                        {m.creative ? "Créatif" : "Terrain"} · {m.who}
                      </span>
                    </span>
                    <span style={{ color: "var(--adm-text-2)" }}>{m.what}</span>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
        <h3 style={{ margin: "16px 0 6px", fontSize: "0.92rem", fontWeight: 600, color: "var(--adm-text)", display: "flex", gap: 6, alignItems: "center" }}>
          <Heart size={16} strokeWidth={1.75} aria-hidden /> La vie d&apos;une Valkyrie (coulisses, journées solo du Club des Recrues)
        </h3>
        <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
          {VALKYRIE_LIFE.map((v) => (
            <li key={v.scene} style={{ fontSize: "0.84rem", lineHeight: 1.45, borderBottom: "1px solid var(--adm-line)", paddingBottom: 6 }}>
              <strong style={{ color: "var(--adm-text)" }}>{v.scene}</strong>
              <span style={{ color: "var(--adm-text-2)" }}> · sans visage : {v.faceless}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="regles" title="Les règles, avant tout" ic={<ShieldCheck {...icon} />}>
        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))" }}>
          {SHOOT_RULES.map((r) => (
            <div key={r.title} style={{ border: "1px solid var(--adm-line)", borderLeft: r.strict ? "3px solid var(--adm-bad)" : "1px solid var(--adm-line)", borderRadius: 10, padding: "10px 12px" }}>
              <strong style={{ fontSize: "0.9rem", color: "var(--adm-text)" }}>{r.title}</strong>
              <p style={{ ...p, marginTop: 4, fontSize: "0.85rem" }}>{r.text}</p>
            </div>
          ))}
        </div>
        {consent ? (
          <p className="mda-pill" data-tone={consent.given < consent.total / 2 ? "warn" : "good"} style={{ marginTop: 12, whiteSpace: "normal", lineHeight: 1.4, padding: "6px 12px" }}>
            Consentement photo : {consent.given} joueuse{consent.given > 1 ? "s" : ""} sur {consent.total} cette saison. Pour toutes les autres, on filme de dos, les pieds ou le ballon.
          </p>
        ) : null}
      </Section>

      <Section id="plans" title="Les 9 types de plans" ic={<Camera {...icon} />} lead="Toujours à la verticale, comme on regarde un téléphone. Chaque dessin montre ce qu'on voit dans l'écran.">
        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))" }}>
          {SHOT_TYPES.map((s) => (
            <article key={s.id} style={{ display: "grid", gridTemplateColumns: "84px 1fr", gap: 12, border: "1px solid var(--adm-line)", borderRadius: 12, padding: 12, alignItems: "start" }}>
              <ShotDiagram id={s.id} title={s.label} />
              <div style={{ display: "grid", gap: 4, fontSize: "0.84rem", lineHeight: 1.45, color: "var(--adm-text-2)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 6, alignItems: "baseline" }}>
                  <strong style={{ fontSize: "0.95rem", color: "var(--adm-text)" }}>{s.label}</strong>
                  <span style={{ fontSize: "0.75rem", color: "var(--adm-text-3)", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{s.seconds} s</span>
                </div>
                <span>{s.what}</span>
                <span>
                  <strong style={{ color: "var(--adm-text)" }}>Comment :</strong> {s.how}
                </span>
                <span>
                  <strong style={{ color: "var(--adm-text)" }}>Sert à :</strong> {s.use}
                </span>
                <span style={{ color: "var(--adm-bad)" }}>À éviter : {s.avoid}</span>
              </div>
            </article>
          ))}
        </div>
      </Section>

      <Section
        id="pratique"
        title="La liste des plans à chaque pratique"
        ic={<ListChecks {...icon} />}
        lead={`Dans l'ordre de la pratique : environ ${gymClips} clips en gymnase, ${fieldClips} sur le terrain. L'entrevue s'ajoute les jours où elle est prévue.`}
      >
        <div style={{ display: "grid", gap: 14 }}>
          {PRACTICE_MOMENTS.map((m) => {
            const items = PRACTICE_SHOTS.filter((s) => s.moment === m.id);
            return (
              <div key={m.id}>
                <h3 style={{ margin: "0 0 6px", fontSize: "0.9rem", fontWeight: 600, color: "var(--adm-text)" }}>{m.label}</h3>
                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
                  {items.map((s) => (
                    <li key={s.key} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 10, alignItems: "baseline", fontSize: "0.86rem", padding: "6px 0", borderBottom: "1px solid var(--adm-line)" }}>
                      <span style={{ color: "var(--adm-text)" }}>
                        <span className="mda-pill" style={{ fontSize: "0.72rem", marginRight: 8, verticalAlign: "1px" }}>
                          {shotLabel(s.shot)}
                        </span>
                        {s.what}
                        {s.gymOnly ? <span style={{ color: "var(--adm-text-3)" }}> (gymnase seulement)</span> : null}
                      </span>
                      <span style={{ color: "var(--adm-text-3)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>× {s.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </Section>

      <Section id="formats" title="La recette de chaque format" ic={<Clapperboard {...icon} />} lead={`Chaque contenu finit par le même appel à l'action : « ${CTA} ».`}>
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))" }}>
          {FORMATS.map((f) => (
            <article key={f.id} style={{ border: "1px solid var(--adm-line)", borderRadius: 12, padding: 14, display: "grid", gap: 8, alignContent: "start" }}>
              <div>
                <strong style={{ fontSize: "1rem", color: "var(--adm-text)" }}>{f.label}</strong>
                <div style={{ fontSize: "0.78rem", color: "var(--adm-text-3)", marginTop: 2 }}>{f.length}</div>
              </div>
              <p style={{ ...p, fontSize: "0.85rem" }}>{f.goal}</p>
              <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
                {f.steps.map((st) => (
                  <li key={st.at} style={{ display: "grid", gridTemplateColumns: "92px 1fr", gap: 8, fontSize: "0.84rem", lineHeight: 1.45 }}>
                    <span style={{ color: "var(--adm-accent)", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{st.at}</span>
                    <span style={{ color: "var(--adm-text)" }}>{st.what}</span>
                  </li>
                ))}
              </ol>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                {f.shots.map((s) => (
                  <span key={s} className="mda-pill" data-tone="accent" style={{ fontSize: "0.72rem" }}>
                    {shotLabel(s)}
                  </span>
                ))}
              </div>
              <p style={{ ...p, fontSize: "0.82rem" }}>
                <strong style={{ color: "var(--adm-text)" }}>Texte à l&apos;écran :</strong> {f.text}
              </p>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.82rem", color: "var(--adm-text-2)", display: "grid", gap: 3 }}>
                {f.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </Section>

      <Section id="materiel" title="Le matériel, vérifié la veille" ic={<Backpack {...icon} />}>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.88rem", display: "grid", gap: 4, color: "var(--adm-text)" }}>
          {CAMERA_KIT.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
      </Section>
    </>
  );
}
