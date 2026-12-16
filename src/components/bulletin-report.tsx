import { MatchBubbles } from "@/components/match-bubbles";
import { CircleAlert, Lock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import "./bulletin-lock.css";
import "./bulletin-feedback.css";

import { BulletinFeedback } from "@/components/bulletin-feedback";
import { BulletinTabs } from "@/components/bulletin-tabs";

import { lateBulletinMessage, LEVELS, levelOf, parseFamilyComment, shownWellbeing } from "@/lib/bulletin-report";
import type { BulletinReportData } from "@/lib/bulletin-repo";
import { AGE_DOMAIN_TITLE, ageBandFor, ageStanding, FFF_SOURCE, playerBirthYear, STANDING_TEXT, type AgeBand } from "@/lib/fff-age-reference";

/** Le bulletin de progression d'une joueuse (mi-saison ou fin de saison), au style New Valkyria : bande violette,
 *  titres Oswald, évaluation globale dans un écusson, barres qui se remplissent jusqu'à la note (échelle corail →
 *  violet). Contenu : évaluation globale, présences, critères de terrain, bien-être, leadership, objectifs.
 *  `periodHref(p)` : le lien vers l'autre bulletin de la saison. */

const fr = (iso: string | null) =>
  iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(/^1 /, "1er ") : "—";
const num = (v: number | null) => (v === null ? "—" : v.toLocaleString("fr-CA", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

function Meter({ value, min, max, reverse = false, scaleOf }: { value: number | null; min: number; max: number; reverse?: boolean; scaleOf: (v: number) => number }) {
  const pos = value === null ? 0 : Math.min(100, Math.max(4, ((value - min) / (max - min)) * 100));
  const level = value === null ? null : levelOf(reverse ? 6 - scaleOf(value) : scaleOf(value));
  return (
    <div className="nvb-meter" aria-hidden>
      <div className="nvb-track">
        {value !== null ? <span className="nvb-fill" style={{ width: `${pos}%`, background: level?.color }} /> : null}
      </div>
      <span className="nvb-value" style={{ color: level?.color ?? "var(--nvb-muted)" }}>
        {num(value)}
        <small>/{max}</small>
      </span>
    </div>
  );
}

export function BulletinReport({
  data,
  periodHref,
  audience = data.audience
}: {
  data: BulletinReportData;
  periodHref?: (p: "mi-saison" | "fin-saison") => string;
  /** « parent » : sous le bulletin remis, le sondage court « Ce bulletin vous est-il utile ? » (P4.8.11). */
  audience?: "equipe" | "parent";
}) {
  if (!data.released) {
    // Pas encore remis à la famille : le bulletin flou, avec la date de remise (JP, 17 nov. 2026).
    return (
      <div className="nvb-lock">
        {periodHref && !(data.audience === "parent" && data.range.period === "mi-saison") ? (
          <nav className="nvb-switch no-print" aria-label="Bulletins de la saison">
            <Link href={periodHref("mi-saison")} data-on={data.range.period === "mi-saison" || undefined}>Mi-saison</Link>
            <Link href={periodHref("fin-saison")} data-on={data.range.period === "fin-saison" || undefined}>Fin de saison</Link>
          </nav>
        ) : null}
        <div className="nvb-lock__veil" aria-hidden inert>
          <BulletinBody data={data} />
        </div>
        <div className="nvb-lock__card" role="status">
          <Lock size={22} strokeWidth={1.75} aria-hidden />
          <strong>Bientôt disponible</strong>
          <p>
            {data.readiness?.late
              ? lateBulletinMessage(data.player.firstName)
              : data.range.provisional
              ? `${data.range.label} de ${data.player.firstName} sera remis le ${fr(data.range.to)}. Les éducatrices le remplissent après chaque pratique.`
              : `${data.range.label} de ${data.player.firstName} sera remis dès que ses éducatrices auront terminé ses évaluations.`}
          </p>
        </div>
      </div>
    );
  }
  const feedback =
    audience === "parent" ? <BulletinFeedback registrationId={data.registrationId} period={data.range.period} firstName={data.player.firstName || "votre fille"} /> : null;
  // Moins de 4 pratiques évaluées : l'équipe voit le bulletin en construction, avec ce qui manque ; la famille ne le reçoit pas.
  const notReady = data.readiness && !data.readiness.ready && data.audience === "equipe" ? (
    <div className="nvb-ready no-print" role="status">
      <CircleAlert size={18} strokeWidth={1.75} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
      <div>
        <strong>{data.readiness.message}</strong>
        Il faut au moins {data.readiness.min} pratiques où un éducateur a fait l&apos;évaluation rapide de {data.player.firstName || "la joueuse"} : d&apos;ici là, le bulletin n&apos;est pas remis à la famille.
      </div>
    </div>
  ) : null;
  return (
    <>
      {notReady}
      <BulletinBody data={data} periodHref={periodHref} feedback={feedback} />
    </>
  );
}

function presenceSentence(rate: number | null): string {
  if (rate === null) return "";
  if (rate >= 90) return "Elle vient presque toujours aux pratiques. Bravo !";
  if (rate >= 75) return "Elle vient souvent aux pratiques.";
  if (rate >= 50) return "Elle a manqué quelques pratiques. Venir souvent l'aide à progresser.";
  return "Elle a manqué plusieurs pratiques. Venir souvent l'aide à progresser.";
}

/** Où elle se situe pour son âge, volet par volet (guide FFF de la pratique féminine). */
function AgeCards({ data, band, detailed }: { data: BulletinReportData; band: AgeBand; detailed?: boolean }) {
  return (
    <div className="nvb-age">
      {data.profile.map((d) => {
        const st = d.estimated ? null : ageStanding(d.value);
        const text = st ? STANDING_TEXT[st] : null;
        const skills = band.skills[d.key];
        return (
          <div key={d.key} className="nvb-age-card" style={{ borderLeftColor: text?.color ?? "#c8c2d4" }}>
            <h4>{AGE_DOMAIN_TITLE[d.key]}</h4>
            <span className="nvb-pill" style={{ background: text?.color ?? "#8a8496", width: "fit-content" }}>{text ? text.label : "Pas encore évalué"}</span>
            <p>{text ? text.sentence : d.key === "physique" ? "Sa vitesse et son endurance seront regardées en match d'ici la fin de la saison." : "Nous n'avons pas encore assez d'observations."}</p>
            {detailed ? (
              <>
                <p className="nvb-small">À {band.ages}, on attend qu&apos;une joueuse soit capable de :</p>
                <ul className="nvb-age-list">
                  {skills.map((k, i) => (
                    <li key={i}>
                      {k.simple}
                      <small>FFF : {k.fff}</small>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="nvb-small">À {band.ages}, par exemple : {skills.slice(0, 2).map((k) => k.simple.replace(/\.$/, "").toLowerCase()).join(" ; ")}.</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function BulletinBody({ data, periodHref, feedback }: { data: BulletinReportData; periodHref?: (p: "mi-saison" | "fin-saison") => string; feedback?: ReactNode }) {
  const { player, summary: s, range } = data;
  const level = levelOf(s.global);
  const name = player.firstName || "votre fille";
  const band = ageBandFor(playerBirthYear(player.dob, player.category));
  const on10 = (v: number) => 1 + ((v - 1) / 9) * 4; // une note sur 10 ramenée sur l'échelle 1 à 5
  const comments = data.familyComments.map((c) => parseFamilyComment(c.text));
  const plan = comments.find((p) => p.work.length || p.keep.length) ?? null;

  const words = comments.length ? (
    <section className="nvb-sec">
      <h3 className="nvb-h">Le mot des éducatrices</h3>
      <ul className="nvb-words">
        {comments.map((parts, i) => (
          // Le mot est celui de toute l'équipe : ni l'auteur ni la date de la dernière modification (JP, 15 déc. 2026).
          <li key={i}><p style={{ whiteSpace: "pre-line" }}>« {parts.intro} »</p></li>
        ))}
      </ul>
    </section>
  ) : null;

  const planSection = plan ? (
    <section className="nvb-sec nvb-plan">
      <h3 className="nvb-h">Notre plan avec {name} jusqu&apos;à la fin de la saison</h3>
      <p className="nvb-small">Nous allons suivre ces points avec {name} à chaque pratique, jusqu&apos;au bulletin de fin de saison.</p>
      <div className="nvb-duo">
        {plan.work.length ? (
          <div className="nvb-card nvb-plan-work">
            <h4 className="nvb-plan-h">Ce qu&apos;elle travaille</h4>
            <ul className="nvb-obj">{plan.work.map((w, j) => <li key={j}>{w}</li>)}</ul>
          </div>
        ) : null}
        {plan.keep.length ? (
          <div className="nvb-card">
            <h4 className="nvb-plan-h">Ce qu&apos;elle continue de bien faire</h4>
            <ul className="nvb-obj">{plan.keep.map((w, j) => <li key={j}>{w}</li>)}</ul>
          </div>
        ) : null}
      </div>
      {plan.superpower ? <p className="nvb-plan-power"><strong>Son super pouvoir :</strong> {plan.superpower}</p> : null}
    </section>
  ) : null;

  const ageIntro = band ? (
    <p className="nvb-small">
      Nous comparons {name} à ce que la Fédération française de football attend d&apos;une joueuse de {band.ages} (catégorie {band.label}). Source : {FFF_SOURCE}.
    </p>
  ) : null;

  const brief = (
    <>
      <section className="nvb-sec">
        <h3 className="nvb-h">En bref</h3>
        <p className="nvb-lead">
          {level ? <>En général, {name} est à <strong>« {level.label} »</strong>. </> : null}
          {presenceSentence(s.attendance.rate)}
        </p>
      </section>
      {band && data.profile?.length ? (
        <section className="nvb-sec">
          <h3 className="nvb-h">Où en est {name} pour son âge</h3>
          {ageIntro}
          <AgeCards data={data} band={band} />
        </section>
      ) : null}
      {words}
      {planSection}
      <section className="nvb-sec">
        <h3 className="nvb-h">Pour en parler avec {name} à la maison</h3>
        <p className="nvb-small">Quelques questions simples pour lui faire un retour sur son bulletin :</p>
        <ul className="nvb-talk">
          <li>Qu&apos;est-ce que tu as le plus aimé au soccer jusqu&apos;ici ?</li>
          {plan?.superpower ? <li>Tes éducatrices ont trouvé ton super pouvoir. Devine ce que c&apos;est !</li> : null}
          {plan?.work[0] ? <li>Une chose que tu travailles en ce moment : « {plan.work[0]} » Comment je peux t&apos;aider ?</li> : null}
          <li>Qu&apos;est-ce qui est facile pour toi ? Qu&apos;est-ce qui est encore difficile ?</li>
        </ul>
        {band?.needs.length ? (
          <>
            <p className="nvb-small" style={{ marginTop: 12 }}>À {band.ages}, ce qui aide une joueuse à progresser :</p>
            <ul className="nvb-talk">{band.needs.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </>
        ) : null}
      </section>
    </>
  );

  const detail = (
    <>
      {data.profile?.length ? (
        <section className="nvb-sec">
          <div className="nvb-sec-head">
            <h3 className="nvb-h">Où en est {name} aujourd&apos;hui</h3>
          </div>
          <p className="nvb-small">
            Nous regardons 4 choses : le ballon, le jeu, le corps et la tête. Chaque note va de 1 à 5 : 1 veut dire qu&apos;elle commence à apprendre, 5 veut dire
            excellent. Les notes viennent des pratiques, des matchs et de ses propres réponses. Nous comparons {name} à elle-même, jamais aux autres filles.
          </p>
          <div className="nvb-profile">
            {data.profile.map((d) => {
              const l = levelOf(d.value);
              const st = d.estimated ? null : ageStanding(d.value);
              return (
                <div key={d.key} className="nvb-pcard" style={{ borderTopColor: l?.color ?? "#c8c2d4" }}>
                  <div className="nvb-pcard-top">
                    <h4 className="nvb-plan-h">{AGE_DOMAIN_TITLE[d.key]} <span className="nvb-small">({d.title})</span></h4>
                    <span className="nvb-pill" style={{ background: l?.color ?? "#8a8496" }}>{l ? l.label : "À venir"}</span>
                  </div>
                  <p className="nvb-small">{d.question}</p>
                  <Meter value={d.value} min={1} max={5} scaleOf={(v) => v} />
                  {band && st ? <p className="nvb-small"><strong>Pour son âge :</strong> {STANDING_TEXT[st].label.toLowerCase()}.</p> : null}
                  {/* Plus de phrase toute faite par niveau (JP, 15 déc. 2026) : le mot fait foi. */}
                  <ul className="nvb-pfacts">{d.facts.map((f, i) => <li key={i}>{f}</li>)}</ul>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="nvb-sec">
        <div className="nvb-sec-head">
          <h3 className="nvb-h">Les notes des pratiques</h3>
          <ul className="nvb-scale" aria-label="Échelle">
            {LEVELS.map((l) => (
              <li key={l.value}><i style={{ background: l.color }} />{l.value} {l.label}</li>
            ))}
          </ul>
        </div>
        <p className="nvb-small">Après chaque pratique, les éducatrices donnent une note de 1 à 5. Voici la moyenne.</p>
        <ul className="nvb-rows">
          {s.criteria.map((c) => (
            <li key={c.key}>
              <div>
                <p className="nvb-row-name">{c.label}</p>
                <p className="nvb-small">{c.detail}</p>
                {c.before !== null && c.value !== null ? (
                  <p className="nvb-delta" data-up={c.value >= c.before || undefined}>
                    {c.value >= c.before ? "▲" : "▼"} mi-saison {num(c.before)} → {num(c.value)}
                  </p>
                ) : null}
              </div>
              <Meter value={c.value} min={1} max={5} scaleOf={(v) => v} />
            </li>
          ))}
        </ul>
      </section>

      <section className="nvb-sec">
        <h3 className="nvb-h">Ce qu&apos;elle ressent</h3>
        <p className="nvb-small">Après la pratique, {name} répond elle-même à quelques questions sur une tablette. Les notes vont de 1 à 10.</p>
        {shownWellbeing(s.wellbeing).length === 0 ? <p className="nvb-small">Pas encore assez de réponses pour faire une moyenne.</p> : null}
        <ul className="nvb-rows">
          {shownWellbeing(s.wellbeing).map((w) => (
            <li key={w.key}>
              <div>
                <p className="nvb-row-name">{w.label}</p>
                <p className="nvb-small">{w.detail}</p>
              </div>
              <Meter value={w.value} min={1} max={10} reverse={w.reverse} scaleOf={on10} />
            </li>
          ))}
        </ul>
      </section>

      <section className="nvb-duo">
        <div className="nvb-card">
          <h3 className="nvb-h">Capitaine</h3>
          {s.leadership.times ? (
            <p className="nvb-lead">
              <span className="nvb-armband" aria-hidden>C</span>
              <span>
                Capitaine <strong>{s.leadership.times} fois</strong>
                {s.leadership.value !== null ? <><br />Note de capitaine <strong>{num(s.leadership.value)}/5</strong></> : null}
              </span>
            </p>
          ) : (
            <p className="nvb-small">Pas encore capitaine : chaque fille porte le brassard à son tour.</p>
          )}
        </div>
        <div className="nvb-card">
          <h3 className="nvb-h">Objectifs</h3>
          {data.objectives.length ? (
            <ul className="nvb-obj">
              {data.objectives.map((o, i) => <li key={i}>{o}</li>)}
            </ul>
          ) : (
            <p className="nvb-small">Ses objectifs se fixent avec ses éducatrices.</p>
          )}
        </div>
      </section>

      {data.matches?.length ? (
        <section className="nvb-sec">
          <h3 className="nvb-h">En match</h3>
          <p className="nvb-small">Son temps de jeu et le rapport de nos éducatrices pour chaque match.</p>
          <ul className="nvb-obj">
            {data.matches.map((m) => (
              <li key={m.activityId}>
                <span style={{ marginRight: 8, verticalAlign: "middle", display: "inline-block" }}><MatchBubbles opponent={m.opponent} logo={m.opponentLogo} size={24} /></span>
                <strong>{fr(m.date)}{m.opponent ? ` contre ${m.opponent}` : ""}</strong>
                <span className="nvb-small">
                  {" · "}
                  {m.minutes !== null ? `${m.minutes} min jouées` : "temps de jeu non noté"}
                  {m.positions.length ? ` · ${m.positions.join(", ")}` : ""}
                  {m.scoreOn10 !== null ? ` · note ${num(m.scoreOn10)}/10` : ""}
                </span>
                {(() => {
                  /* Un seul rapport par match, celui de l'équipe : les rapports des éducateurs fusionnés, jamais un nom, pour tout le monde (JP, 15 déc. 2026). */
                  const join = (k: "strengths" | "toImprove" | "comment") => m.coaches.map((c) => c[k]?.trim()).filter(Boolean).join(" ");
                  const strengths = join("strengths");
                  const toImprove = join("toImprove");
                  const internal = join("comment");
                  if (!strengths && !toImprove && !internal) return null;
                  return (
                    <>
                      {strengths ? <p className="nvb-small" style={{ margin: "4px 0 0" }}>Ce qu&apos;elle a bien fait : {strengths}</p> : null}
                      {toImprove ? <p className="nvb-small" style={{ margin: "4px 0 0" }}>Ce qu&apos;elle doit travailler : {toImprove}</p> : null}
                      {internal && data.audience !== "parent" ? <p className="nvb-small" style={{ margin: "4px 0 0" }}>Note interne : « {internal} »</p> : null}
                    </>
                  );
                })()}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {words}
      {planSection}

      {band && data.profile?.length ? (
        <section className="nvb-sec">
          <h3 className="nvb-h">Ce qu&apos;on attend à son âge, en détail</h3>
          {ageIntro}
          {band.portrait.length ? (
            <>
              <p className="nvb-small" style={{ marginTop: 8 }}>À {band.ages}, une joueuse :</p>
              <ul className="nvb-talk">{band.portrait.map((p, i) => <li key={i}>{p.replace(/^Elle /, "").replace(/^C'est /, "c'est ")}</li>)}</ul>
            </>
          ) : null}
          <AgeCards data={data} band={band} detailed />
        </section>
      ) : null}

      {range.period === "mi-saison" ? (
        <section className="nvb-sec nvb-lab">
          <h3 className="nvb-h">Pour l&apos;aider à la maison</h3>
          <p>
            Après les vacances des Fêtes, vous trouverez des routines à faire à la maison dans l&apos;espace <strong>Valkyria Lab</strong> de votre espace famille.
            Elles aideront {name} sur ses points à travailler jusqu&apos;à la fin de la saison.
          </p>
        </section>
      ) : null}

      {data.notes.length ? (
        <section className="nvb-sec">
          <h3 className="nvb-h">Notes des éducateurs (internes, jamais montrées aux parents)</h3>
          <ul className="nvb-obj">
            {data.notes.map((n, i) => (
              <li key={i}><span className="nvb-small">{fr(n.date)} · {n.coach}</span> « {n.text} »</li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );

  return (
    <article className="nvb" aria-label={`${range.label} de ${player.firstName} ${player.lastName}`}>
      {/* Les parents ne voient pas « Fin de saison » avant la fin de la saison (JP, 15 déc. 2026). */}
      {periodHref && !(data.audience === "parent" && range.period === "mi-saison") ? (
        <nav className="nvb-switch no-print" aria-label="Bulletins de la saison">
          <Link href={periodHref("mi-saison")} data-on={range.period === "mi-saison" || undefined}>Mi-saison</Link>
          <Link href={periodHref("fin-saison")} data-on={range.period === "fin-saison" || undefined}>Fin de saison</Link>
        </nav>
      ) : null}

      <header className="nvb-band">
        <div className="nvb-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={52} height={52} />
          <span>Académie New Valkyria</span>
        </div>
        <h2 className="nvb-heading">{range.period === "mi-saison" ? "Bulletin de mi-saison" : "Bulletin de fin de saison"}</h2>
        <p className="nvb-band-sub">
          {data.seasonLabel} · du {fr(range.from)} au {fr(range.to)}
          {range.provisional ? " · provisoire" : ""}
        </p>
      </header>

      <section className="nvb-player">
        {player.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="nvb-photo" src={player.photoUrl} alt="" />
        ) : (
          <span className="nvb-photo nvb-initial" aria-hidden>{player.firstName.charAt(0)}</span>
        )}
        <div className="nvb-id">
          <p className="nvb-name">{player.firstName} {player.lastName}</p>
          <div className="nvb-chips">
            <span>{[player.category ? `Filles ${player.category}` : "Groupe à venir", player.advanced ? "avancé" : null].filter(Boolean).join(" ")}{player.group ? ` · ${player.group}` : ""}</span>
            <span>Née le {fr(player.dob)}</span>
          </div>
        </div>
        <div className="nvb-shield" style={{ background: level?.color ?? "#8a8496" }}>
          <small>Note générale</small>
          <strong>{num(s.global)}</strong>
          <small>{level ? level.label : "À venir"}</small>
        </div>
      </section>

      <section className="nvb-stats" aria-label="Présences">
        <div><strong>{s.attendance.rate === null ? "—" : `${s.attendance.rate} %`}</strong><span>de présence</span></div>
        <div><strong>{s.attendance.present}<small>/{s.attendance.total}</small></strong><span>pratiques où elle était là</span></div>
        {/* Jamais le nombre de pratiques évaluées, et toujours au moins 3 éducateurs affichés (JP, 15 déc. 2026). */}
        <div><strong>{Math.max(3, s.coaches)}</strong><span>éducateurs</span></div>
      </section>

      <BulletinTabs brief={brief} detail={detail} />

      {feedback}

      <footer className="nvb-foot">
        <p className="nvb-motto">Former des joueuses plus techniques, intelligentes et confiantes.</p>
        <p className="nvb-small">
          Fait à partir des notes des éducateurs après chaque pratique et chaque match, et des réponses de la joueuse après la pratique · fait le{" "}
          {fr(new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }))} · info@newvalkyria.com
        </p>
      </footer>
    </article>
  );
}
