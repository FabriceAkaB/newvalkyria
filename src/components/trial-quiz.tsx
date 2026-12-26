"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";

import { AcquisitionFields } from "@/components/acquisition-fields";
import { acquisitionErrors, EMPTY_ACQUISITION, firstAcquisitionError, toAcquisitionPayload, type AcquisitionValue } from "@/lib/acquisition-core";
import { currentPartnerCode } from "@/lib/partner-link";
import { parseRefCode, parseSourceParam } from "@/lib/trial-invite";
import { DAY_NAMES, GOALS, groupName, LEVELS, postalCode, recommend, roadmap, slotLabel, type Goal, type Level, type QuizActivity } from "@/lib/trial-quiz";

/** Le quiz « Trouver son groupe » : une question à la fois, puis la feuille de route et la date d'essai. */

const noSubscribe = () => () => {};
const choice = (on: boolean) => ({ display: "grid", gap: 2, width: "100%", minHeight: 56, padding: "12px 16px", textAlign: "left" as const, borderRadius: 12, cursor: "pointer", color: "#fff", font: "inherit", border: `1px solid ${on ? "#b090c8" : "rgba(255,255,255,0.18)"}`, background: on ? "rgba(176,144,200,0.18)" : "rgba(255,255,255,0.04)" });
const soft = { color: "rgba(255,255,255,0.75)", margin: 0 } as const;
const STEPS = 5;

export function TrialQuiz({ acts, days, cities, today }: { acts: QuizActivity[]; days: number[]; cities: string[]; today: string }) {
  const [step, setStep] = useState(0);
  const [a, setA] = useState<{ girl: string; dob: string; city: string; level: Level | ""; goal: Goal | ""; days: number[] }>({ girl: "", dob: "", city: "", level: "", goal: "", days: [] });
  const [picked, setPicked] = useState<string | null>(null);
  const [p, setP] = useState({ first: "", last: "", girlLast: "", email: "", phone: "", address: "", postal: "", mail: false, site: "" });
  const search = useSyncExternalStore(noSubscribe, () => window.location.search, () => "");
  const partner = useSyncExternalStore(noSubscribe, currentPartnerCode, () => null);
  const fromLink = useMemo((): AcquisitionValue => {
    const sp = new URLSearchParams(search);
    const ref = parseRefCode(sp.get("ref"));
    const src = parseSourceParam(sp.get("source"));
    if (ref) return { ...EMPTY_ACQUISITION, source: "parrainage", detail: ref };
    if (src) return { ...EMPTY_ACQUISITION, source: src.source, detail: src.detail };
    return partner ? { ...EMPTY_ACQUISITION, source: "club_partenaire" } : EMPTY_ACQUISITION;
  }, [search, partner]);
  const [acqEdit, setAcq] = useState<AcquisitionValue | null>(null);
  const acq = acqEdit ?? fromLink;
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  const linkCity = useMemo(() => cities.find((c) => c === new URLSearchParams(search).get("ville")) ?? "", [search, cities]);
  const answers = a.level && a.goal ? { birthYear: Number(a.dob.slice(0, 4)), city: a.city, level: a.level, goal: a.goal, days: a.days } : null;
  const result = answers ? recommend(answers, acts, today) : null;
  const slot = result?.best ? [result.best, ...result.others].find((x) => x.id === picked) ?? result.best : null;
  const girl = a.girl.trim() || "votre fille";

  const go = (n: number) => {
    setError(null);
    setStep(n);
    top.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const next = () => {
    if (step === 0) {
      const y = Number(a.dob.slice(0, 4));
      if (!a.girl.trim()) return setError("Écrivez le prénom de votre fille.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(a.dob) || y < 2005 || a.dob > today) return setError("Entrez sa date de naissance.");
    }
    if (step === 0 && linkCity && !a.city) setA((o) => ({ ...o, city: linkCity }));
    if (step === 1 && a.city.trim().length < 2) return setError("Écrivez votre ville.");
    // Une famille qui vient de la page de JP Coach a déjà donné ses coordonnées : on ne les redemande pas.
    if (step === 0 && !p.email) {
      try {
        const k = JSON.parse(sessionStorage.getItem("nv-coordonnees") ?? "null");
        if (k) setP((o) => ({ ...o, first: o.first || String(k.first ?? ""), last: o.last || String(k.last ?? ""), email: String(k.email ?? ""), phone: o.phone || String(k.phone ?? "") }));
      } catch {
        /* rien de gardé */
      }
    }
    go(step + 1);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    const acqError = firstAcquisitionError(acquisitionErrors(acq));
    if (!p.first.trim() || !p.last.trim() || !p.girlLast.trim()) return setError("Écrivez votre nom et celui de votre fille.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) return setError("Entrez votre courriel.");
    if (p.phone.replace(/\D/g, "").length < 10) return setError("Entrez un numéro de téléphone à 10 chiffres.");
    if (p.mail && (!p.address.trim() || !postalCode(p.postal))) return setError("Pour la lettre, il nous faut l'adresse et le code postal.");
    if (acqError) return setError(acqError);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/inscription/essai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parentName: `${p.first} ${p.last}`.trim(), parentEmail: p.email.trim(), parentPhone: p.phone, city: a.city.trim(), playerFirstName: a.girl.trim(), playerLastName: p.girlLast.trim(), playerDob: a.dob,
          playerLevel: LEVELS.find((l) => l.id === a.level)?.label, acquisition: toAcquisitionPayload(acq), partnerCode: partner ?? undefined, site: p.site,
          ...(p.mail ? { postalAddress: p.address.trim(), postalCode: p.postal, mailConsent: true } : {}),
          quiz: { ...answers, status: result?.status, wishActivityId: slot?.id ?? null }
        })
      });
      const j = await res.json().catch(() => null);
      if (!res.ok) throw new Error(j?.error ?? "Une erreur est survenue. Réessayez.");
      setSent(true);
      go(STEPS);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const field = (k: keyof typeof p, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="insc-field">
      <span>{label}</span>
      <input className="insc-input" value={String(p[k])} onChange={(e) => setP((x) => ({ ...x, [k]: e.target.value }))} {...extra} />
    </label>
  );
  const question = (t: string) => <h2 style={{ margin: 0, fontSize: "1.35rem", color: "#fff" }}>{t}</h2>;

  return (
    <div ref={top} style={{ display: "grid", gap: 20, marginTop: 24, padding: "1.4rem", borderRadius: 16, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.04)" }}>
      {step < STEPS ? (
        <div role="progressbar" aria-valuemin={0} aria-valuemax={STEPS} aria-valuenow={step + 1} aria-label={`Question ${step + 1} sur ${STEPS}`} style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${((step + 1) / STEPS) * 100}%`, background: "#b090c8" }} />
        </div>
      ) : null}

      {step === 0 ? (
        <>
          {question("Parlez-nous de votre fille")}
          <div className="nv27-grid2">
            <label className="insc-field">
              <span>Son prénom</span>
              <input className="insc-input" value={a.girl} onChange={(e) => setA({ ...a, girl: e.target.value })} />
            </label>
            <label className="insc-field">
              <span>Sa date de naissance</span>
              <input type="date" className="insc-input" max={today} value={a.dob} onChange={(e) => setA({ ...a, dob: e.target.value })} />
            </label>
          </div>
        </>
      ) : null}

      {step === 1 ? (
        <>
          {question("Dans quelle ville habitez-vous ?")}
          <label className="insc-field">
            <span>On cherche le gymnase le plus proche</span>
            <input className="insc-input" list="villes" value={a.city} autoComplete="address-level2" onChange={(e) => setA({ ...a, city: e.target.value })} />
          </label>
          <datalist id="villes">{cities.map((c) => <option key={c} value={c} />)}</datalist>
        </>
      ) : null}

      {step === 2 ? (
        <>
          {question(`Quel est le niveau de ${girl} ?`)}
          <div style={{ display: "grid", gap: 10 }}>
            {LEVELS.map((l) => (
              <button key={l.id} type="button" style={choice(a.level === l.id)} aria-pressed={a.level === l.id} onClick={() => (setA({ ...a, level: l.id }), go(3))}>
                <strong>{l.label}</strong>
                <span style={{ ...soft, fontSize: "0.88rem" }}>{l.hint}</span>
              </button>
            ))}
          </div>
          <p style={{ ...soft, fontSize: "0.88rem" }}>Pas certain ? Choisissez le plus proche. Une coach la verra jouer.</p>
        </>
      ) : null}

      {step === 3 ? (
        <>
          {question(`Qu'est-ce qui compte le plus pour ${girl} ?`)}
          <div style={{ display: "grid", gap: 10 }}>
            {GOALS.map((g) => (
              <button key={g.id} type="button" style={choice(a.goal === g.id)} aria-pressed={a.goal === g.id} onClick={() => (setA({ ...a, goal: g.id }), go(days.length ? 4 : STEPS))}>
                <strong>{g.label}</strong>
              </button>
            ))}
          </div>
        </>
      ) : null}

      {step === 4 ? (
        <>
          {question("Quels soirs sont possibles ?")}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {days.map((d) => {
              const on = a.days.includes(d);
              return (
                <button key={d} type="button" style={{ ...choice(on), width: "auto" }} aria-pressed={on} onClick={() => setA({ ...a, days: on ? a.days.filter((x) => x !== d) : [...a.days, d] })}>
                  {DAY_NAMES[d]}
                </button>
              );
            })}
          </div>
          <p style={{ ...soft, fontSize: "0.88rem" }}>Rien de coché : tous les soirs conviennent.</p>
        </>
      ) : null}

      {error && step < STEPS ? <p className="nv27-pay-error" role="alert">{error}</p> : null}
      {step < STEPS ? (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {step > 0 ? <button type="button" className="nv27-btn-ghost" style={{ minHeight: 44, padding: "0 16px", background: "none", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 10, color: "#fff" }} onClick={() => go(step - 1)}>Retour</button> : null}
          {step < 2 || step === 4 ? <button type="button" className="nv27-btn-primary" onClick={next}>{step === 4 ? "Voir son groupe" : "Continuer"}</button> : null}
        </div>
      ) : null}

      {step === STEPS && answers && result ? (
        <>
          <div style={{ display: "grid", gap: 6 }}>
            <p className="text-xs uppercase tracking-[0.2em] text-accent-soft" style={{ margin: 0 }}>La feuille de route de {girl}</p>
            {question(sent ? (slot ? "C'est noté, on vous confirme la date." : "C'est noté, on vous écrit dès qu'un groupe ouvre.") : slot ? `${groupName(slot)}, à ${slot.city}` : "Son groupe n'est pas encore à l'horaire")}
            {sent ? <p style={soft}>{slot ? `Date demandée : ${slotLabel(slot)}. Une personne de l'équipe vous écrit pour la confirmer.` : "Vos réponses sont bien arrivées."}</p> : null}
            {!sent && slot && result.km !== null && slot.id === result.best!.id ? <p style={soft}>{result.km < 3 ? "Tout près de chez vous." : `À environ ${result.km} km de chez vous.`}</p> : null}
            {!sent && result.daysIgnored ? <p style={soft}>Aucune pratique de son groupe ne tombe sur vos soirs. Voici la plus proche.</p> : null}
          </div>
          <ol style={{ display: "grid", gap: 14, margin: 0, padding: 0, listStyle: "none" }}>
            {roadmap(a.girl, answers, result).map((s, i) => (
              <li key={s.title} style={{ display: "grid", gridTemplateColumns: "32px 1fr", gap: 12 }}>
                <span aria-hidden style={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: 999, background: "#5b2a86", color: "#fff", fontWeight: 700 }}>{i + 1}</span>
                <span>
                  <strong style={{ color: "#fff" }}>{s.title}</strong>
                  <p style={soft}>{s.text}</p>
                </span>
              </li>
            ))}
          </ol>
          {sent ? (
            <Link href="/routine-maison" className="nv27-btn-primary" style={{ justifySelf: "start" }}>La routine de 10 minutes à la maison</Link>
          ) : (
            <form onSubmit={submit} className="nv27-form-fields" noValidate>
              {slot && result.best ? (
                <fieldset style={{ display: "grid", gap: 10, border: 0, margin: 0, padding: 0 }}>
                  <legend style={{ color: "#fff", fontWeight: 600, marginBottom: 10 }}>Sa date d&apos;essai gratuit</legend>
                  {[result.best, ...result.others].map((x, i) => (
                    <button key={x.id} type="button" style={choice(x.id === slot.id)} aria-pressed={x.id === slot.id} onClick={() => setPicked(x.id)}>
                      <strong>{slotLabel(x).replace(/^./, (c) => c.toUpperCase())}</strong>
                      <span style={{ ...soft, fontSize: "0.88rem" }}>{i === 0 ? "Recommandée pour elle" : groupName(x)}</span>
                    </button>
                  ))}
                </fieldset>
              ) : null}
              <div className="nv27-grid2">
                {field("first", "Votre prénom", { autoComplete: "given-name" })}
                {field("last", "Votre nom", { autoComplete: "family-name" })}
                {field("girlLast", `Nom de famille de ${girl}`)}
                {field("phone", "Votre téléphone", { type: "tel", autoComplete: "tel" })}
              </div>
              {field("email", "Votre courriel", { type: "email", autoComplete: "email" })}
              <label style={{ display: "flex", gap: 10, alignItems: "flex-start", color: "#fff" }}>
                <input type="checkbox" checked={p.mail} onChange={(e) => setP({ ...p, mail: e.target.checked })} style={{ width: 22, height: 22, marginTop: 1, flexShrink: 0 }} />
                <span>J&apos;accepte de recevoir des lettres de New Valkyria par la poste. <span style={soft}>Facultatif, et vous pouvez arrêter quand vous voulez.</span></span>
              </label>
              {p.mail ? (
                <div className="nv27-grid2">
                  {field("address", "Adresse", { autoComplete: "street-address" })}
                  {field("postal", "Code postal", { autoComplete: "postal-code" })}
                </div>
              ) : null}
              <input type="text" name="site" tabIndex={-1} autoComplete="off" aria-hidden="true" value={p.site} onChange={(e) => setP({ ...p, site: e.target.value })} style={{ position: "absolute", left: "-9999px", width: 1, height: 1 }} />
              <AcquisitionFields value={acq} onChange={setAcq} errors={tried ? acquisitionErrors(acq) : undefined} showBusiness={false} />
              {error ? <p className="nv27-pay-error" role="alert">{error}</p> : null}
              <button type="submit" className="nv27-btn-primary" disabled={busy}>{busy ? "Envoi…" : slot ? "Demander cette date" : "Me prévenir"}</button>
              <p style={{ ...soft, fontSize: "0.82rem" }}>
                Gratuit, sans engagement. <Link href="/politique-confidentialite" style={{ textDecoration: "underline" }}>Politique de confidentialité</Link>
              </p>
              <button type="button" onClick={() => go(0)} style={{ background: "none", border: 0, color: "rgba(255,255,255,0.75)", textDecoration: "underline", justifySelf: "start", minHeight: 44 }}>Changer mes réponses</button>
            </form>
          )}
        </>
      ) : null}
    </div>
  );
}
