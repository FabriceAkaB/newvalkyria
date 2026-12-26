"use client";

import { ArrowLeft, ArrowRight, Check, MessageCircle, UserRound, UsersRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { ChannelIcon } from "@/components/channel-icon";
import { AGES, goalOf, GOALS, needsParent, SEGMENTS, segmentOf, WANTS, ZONES, type Gender, type HubStep, type Interest, type Want, type Zone } from "@/lib/jp-hub";
import type { FollowerNetwork } from "@/lib/marketing-posts-core";

type Who = "moi" | "enfant";
interface Answers {
  forWhom: Who | null;
  gender: Gender | null;
  age: number | null;
  goal: string | null;
  zone: Zone | null;
}
const EMPTY: Answers = { forWhom: null, gender: null, age: null, goal: null, zone: null };
const STEPS = ["gender", "age", "goal", "zone", "contact"] as const;
type View = "accueil" | "qui" | (typeof STEPS)[number] | "collab" | "plan" | "merci";

/** randomUUID n'existe pas dans les vieux navigateurs intégrés aux applications (Instagram, TikTok). */
const newId = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const h = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20)}`;
};

async function send(body: object): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch("/api/jp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(20_000) : undefined, keepalive: true });
    const d = await res.json().catch(() => ({}));
    return res.ok ? { ok: true } : { ok: false, error: d?.error };
  } catch {
    return { ok: false };
  }
}
const RETRY = "Ça n'a pas fonctionné. Vérifie ta connexion et réessaie : tes réponses sont encore là.";

function Choices<T extends string | number>({ options, value, onPick, compact }: { options: { id: T; label: string }[]; value: T | null; onPick: (id: T) => void; compact?: boolean }) {
  return (
    <div className="jh-choices" data-compact={compact}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onPick(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Consent({ on, set, child }: { on: boolean; set: (v: boolean) => void; child?: boolean }) {
  return (
    <label className="jh-check">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
      <span>
        {child ? "Je suis son parent ou son tuteur. " : ""}JP peut m&apos;écrire pour m&apos;aider et m&apos;avertir quand une place ouvre. Je peux me retirer quand je veux.{" "}
        <a href="/politique-confidentialite" target="_blank" rel="noreferrer">Confidentialité</a>
      </span>
    </label>
  );
}

/** Un seul lien dans la bio, une première question tout de suite, un plan à la fin, et la personne dans le bon canal. */
export function JpHub({ network, socials, academy }: { network: FollowerNetwork | null; socials: { id: FollowerNetwork; label: string; url: string }[]; academy: string }) {
  const [view, setView] = useState<View>("accueil");
  const [a, setA] = useState<Answers>(EMPTY);
  const [interest, setInterest] = useState<Interest>("plan");
  const [f, setF] = useState({ firstName: "", contactName: "", email: "", phone: "", message: "", site: "" });
  const [consent, setConsent] = useState(false);
  const [wants, setWants] = useState<Want[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clientId = useRef("");
  const visit = useRef("");
  const noted = useRef(new Set<HubStep>());
  const head = useRef<HTMLHeadingElement>(null);

  const step = (s: HubStep) => {
    if (noted.current.has(s)) return;
    noted.current.add(s);
    if (!visit.current) visit.current = newId();
    void send({ action: "etape", step: s, visit: visit.current, network });
  };
  useEffect(() => {
    step("vu");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Chaque écran commence en haut, et un lecteur d'écran lit la nouvelle question.
  const go = (v: View) => {
    setError(null);
    setView(v);
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      head.current?.focus({ preventScroll: true });
    });
  };
  const answer = (patch: Partial<Answers>, next: View) => {
    setA((x) => ({ ...x, ...patch }));
    go(next);
  };
  const start = (forWhom: Who, i: Interest) => {
    step("commence");
    if (!clientId.current || noted.current.has("fini")) clientId.current = newId();
    setInterest(i);
    answer({ forWhom }, "gender");
  };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const child = a.forWhom === "enfant";
  const parent = a.forWhom && a.age ? needsParent(a.forWhom, a.age) : false;
  const goal = goalOf(a.goal);
  const segment = a.gender && a.age && a.zone ? segmentOf({ gender: a.gender, age: a.age, zone: a.zone }) : "autres";

  // Rien ne se perd : ce qui est écrit part tout seul, une seconde après la dernière touche, et quand la page se ferme.
  const pending = useRef<object | null>(null);
  const flush = useCallback(() => {
    if (!pending.current) return;
    void send(pending.current);
    pending.current = null;
  }, []);
  const typing = view === "contact" || view === "collab";
  useEffect(() => {
    if (!typing || busy || (!f.email.includes("@") && f.phone.replace(/\D/g, "").length < 10)) return;
    pending.current = { action: "brouillon", clientId: clientId.current, network, interest: view === "collab" ? "collab" : interest, ...a, ...f };
    const t = setTimeout(flush, 1000);
    return () => clearTimeout(t);
  }, [typing, busy, view, f, a, interest, network, flush]);
  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", flush);
    };
  }, [flush]);

  const submit = async (e: React.FormEvent, kind: Interest | "collab") => {
    e.preventDefault();
    if (busy) return;
    if (!clientId.current) clientId.current = newId();
    pending.current = null;
    setBusy(true);
    setError(null);
    const r = await send({ action: "contact", clientId: clientId.current, network, interest: kind, ...a, ...f, consent });
    setBusy(false);
    if (!r.ok) return setError(r.error ?? RETRY);
    if (kind === "collab") {
      clientId.current = "";
      return go("merci");
    }
    step("fini");
    go("plan");
  };
  const toggle = (w: Want) => {
    const next = wants.includes(w) ? wants.filter((x) => x !== w) : [...wants, w];
    setWants(next);
    void send({ action: "envies", clientId: clientId.current, wants: next });
  };

  const at = STEPS.indexOf(view as (typeof STEPS)[number]);
  const back: View = at > 0 ? STEPS[at - 1] : "accueil";
  const title = (text: string) => (
    <h1 ref={head} tabIndex={-1}>
      {text}
    </h1>
  );
  const trap = <input className="jh-trap" type="text" name="site" tabIndex={-1} autoComplete="off" aria-hidden value={f.site} onChange={set("site")} />;

  return (
    <div className="jh">
      <div className="jh-cover" data-small={view !== "accueil"} aria-hidden />
      <main className="jh-main">
        {view === "accueil" ? (
          <>
            <header className="jh-id">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/jp-coach/photo.jpg" alt="JP Aka" width={104} height={104} />
              <p>JP Aka · Coach de soccer</p>
              {title("Prends plus de plaisir. Deviens meilleur.")}
            </header>
            <section className="jh-card jh-start">
              <h2>Ton plan de 7 jours, gratuit</h2>
              <p>Réponds à 5 questions. C&apos;est pour qui ?</p>
              <div className="jh-who">
                <button type="button" onClick={() => start("moi", "plan")}><UserRound size={22} strokeWidth={1.75} aria-hidden />Pour moi</button>
                <button type="button" onClick={() => start("enfant", "plan")}><UsersRound size={22} strokeWidth={1.75} aria-hidden />Pour mon enfant</button>
              </div>
              <small>30 secondes. Tu le reçois tout de suite, à l&apos;écran.</small>
            </section>
            <nav className="jh-links" aria-label="Autres liens">
              <button type="button" onClick={() => go("qui")}>
                <span><strong>Me faire coacher un à un</strong>Liste d&apos;attente : gars et filles, jeunes et adultes</span>
                <ArrowRight size={18} aria-hidden />
              </button>
              <a href={academy}>
                <span><strong>Un groupe de soccer pour ma fille</strong>New Valkyria, l&apos;académie où je coache, 8 à 14 ans</span>
                <ArrowRight size={18} aria-hidden />
              </a>
              <button type="button" onClick={() => { clientId.current = newId(); go("collab"); }}>
                <span><strong>Club, école ou marque</strong>Travailler ensemble</span>
                <MessageCircle size={18} aria-hidden />
              </button>
            </nav>
            {socials.length ? (
              <div className="jh-socials">
                {socials.map((s) => (
                  <a key={s.id} href={s.url} target="_blank" rel="noreferrer" aria-label={`JP sur ${s.label}`}><ChannelIcon id={s.id} size={44} /></a>
                ))}
              </div>
            ) : null}
          </>
        ) : null}

        {view === "qui" ? (
          <section className="jh-card jh-step">
            <div className="jh-bar"><button type="button" onClick={() => go("accueil")} aria-label="Retour"><ArrowLeft size={20} aria-hidden /></button></div>
            {title("Le coaching un à un, c'est pour qui ?")}
            <p>Tu réponds à quelques questions, tu entres sur la liste, et tu repars avec un plan gratuit en attendant.</p>
            <Choices<Who> options={[{ id: "moi", label: "Pour moi" }, { id: "enfant", label: "Pour mon enfant" }]} value={a.forWhom} onPick={(w) => start(w, "un-a-un")} />
          </section>
        ) : null}

        {at >= 0 ? (
          <section className="jh-card jh-step">
            <div className="jh-bar">
              <button type="button" onClick={() => go(back)} aria-label="Retour"><ArrowLeft size={20} aria-hidden /></button>
              <i style={{ "--p": `${((at + 1) / (STEPS.length + 1)) * 100}%` } as React.CSSProperties} role="progressbar" aria-label="Avancement" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={at + 1} />
              <span>{at + 1} sur {STEPS.length}</span>
            </div>
            {view === "gender" ? (
              <>
                {title(child ? "C'est une fille ou un gars ?" : "Tu es une fille ou un gars ?")}
                <Choices<Gender> options={[{ id: "fille", label: "Une fille" }, { id: "gars", label: "Un gars" }, { id: "autre", label: "Je préfère ne pas le dire" }]} value={a.gender} onPick={(gender) => answer({ gender }, "age")} />
              </>
            ) : null}
            {view === "age" ? (
              <>
                {title(child ? "Quel âge a ton enfant ?" : "Quel âge as-tu ?")}
                <Choices<number> compact options={AGES.map((n) => ({ id: n, label: n === 18 ? "18 et +" : n === 5 ? "5 et −" : String(n) }))} value={a.age} onPick={(age) => answer({ age }, "goal")} />
              </>
            ) : null}
            {view === "goal" ? (
              <>
                {title(child ? "Qu'est-ce qui l'aiderait le plus en ce moment ?" : "Qu'est-ce que tu veux le plus en ce moment ?")}
                <Choices<string> options={GOALS.map((g) => ({ id: g.id, label: child ? g.child : g.me }))} value={a.goal} onPick={(g) => answer({ goal: g }, "zone")} />
              </>
            ) : null}
            {view === "zone" ? (
              <>
                {title(child ? "Vous habitez où ?" : "Tu habites où ?")}
                <Choices<Zone> options={ZONES.map((z) => ({ id: z.id, label: z.label }))} value={a.zone} onPick={(zone) => { step("infos"); answer({ zone }, "contact"); }} />
              </>
            ) : null}
            {view === "contact" ? (
              <form className="jh-form" onSubmit={(e) => submit(e, interest)}>
                {title(child ? "Son plan est prêt. Dernière étape." : "Ton plan est prêt. Dernière étape.")}
                {parent && !child ? <p className="jh-note">Tu as moins de 14 ans : demande à un parent de remplir cette partie avec toi.</p> : null}
                <label>{parent && !child ? "Courriel de ton parent" : "Ton courriel"}<input type="email" inputMode="email" value={f.email} onChange={set("email")} required maxLength={160} autoComplete="email" /></label>
                <label>Cellulaire (si tu préfères un texto)<input type="tel" inputMode="tel" value={f.phone} onChange={set("phone")} maxLength={30} autoComplete="tel" /></label>
                {parent ? (
                  <label>{child ? "Prénom de ton enfant" : "Ton prénom"}<input value={f.firstName} onChange={set("firstName")} required minLength={2} maxLength={40} autoComplete="off" /></label>
                ) : null}
                <label>{parent ? (child ? "Ton nom" : "Nom de ton parent") : "Ton prénom et ton nom"}<input value={f.contactName} onChange={set("contactName")} required minLength={2} maxLength={80} autoComplete="name" /></label>
                {trap}
                <Consent on={consent} set={setConsent} child={parent} />
                {error ? <p className="jh-error" role="alert">{error}</p> : null}
                <button type="submit" className="jh-go" disabled={busy}>{busy ? "Un instant…" : "Voir mon plan"}</button>
                <small>Tes réponses se gardent au fur et à mesure, entre nous. Je ne les vends jamais.</small>
              </form>
            ) : null}
          </section>
        ) : null}

        {view === "plan" && goal ? (
          <>
            <section className="jh-card jh-plan">
              <p className="jh-tag"><Check size={15} strokeWidth={2.5} aria-hidden />{child ? "Son plan de 7 jours" : "Ton plan de 7 jours"}</p>
              {title(goal.result)}
              <ol>
                {goal.plan.map((d) => (
                  <li key={d.days}>
                    <span>{d.days}</span>
                    <strong>{d.title}</strong>
                    <p>{d.how}</p>
                  </li>
                ))}
              </ol>
              <small>Fais une capture d&apos;écran pour le garder.</small>
            </section>
            <section className="jh-card jh-next">
              <h2>{SEGMENTS[segment].title}</h2>
              <p>{SEGMENTS[segment].next}</p>
              {segment === "filles-academie" ? (
                <a className="jh-go" href={academy}>Trouver le bon groupe</a>
              ) : (
                <fieldset>
                  <legend>{child ? "Qu'est-ce qui vous intéresserait ?" : "Qu'est-ce qui t'intéresserait ?"}</legend>
                  <div className="jh-choices">
                    {WANTS.map((w) => (
                      <button key={w.id} type="button" aria-pressed={wants.includes(w.id)} onClick={() => toggle(w.id)}>
                        {w.label}
                        {wants.includes(w.id) ? <Check size={18} strokeWidth={2.5} aria-hidden /> : null}
                      </button>
                    ))}
                  </div>
                  <small>Ça me dit quoi ouvrir en premier.</small>
                </fieldset>
              )}
            </section>
            {socials.length ? (
              <section className="jh-follow">
                <p>En attendant, on continue ici :</p>
                <div className="jh-socials">
                  {socials.map((s) => (
                    <a key={s.id} href={s.url} target="_blank" rel="noreferrer" aria-label={`JP sur ${s.label}`}><ChannelIcon id={s.id} size={44} /></a>
                  ))}
                </div>
              </section>
            ) : null}
          </>
        ) : null}

        {view === "collab" ? (
          <section className="jh-card jh-step">
            <div className="jh-bar"><button type="button" onClick={() => go("accueil")} aria-label="Retour"><ArrowLeft size={20} aria-hidden /></button></div>
            <form className="jh-form" onSubmit={(e) => submit(e, "collab")}>
              {title("Travailler ensemble")}
              <label>Ton nom et ton organisation<input value={f.contactName} onChange={set("contactName")} required minLength={2} maxLength={80} autoComplete="name" /></label>
              <label>Ton courriel<input type="email" inputMode="email" value={f.email} onChange={set("email")} required maxLength={160} autoComplete="email" /></label>
              <label>Ce que tu as en tête<textarea rows={5} value={f.message} onChange={set("message")} required minLength={5} maxLength={2000} /></label>
              {trap}
              <Consent on={consent} set={setConsent} />
              {error ? <p className="jh-error" role="alert">{error}</p> : null}
              <button type="submit" className="jh-go" disabled={busy}>{busy ? "Un instant…" : "Envoyer"}</button>
              <small>Ce que tu écris se garde au fur et à mesure.</small>
            </form>
          </section>
        ) : null}
        {view === "merci" ? (
          <section className="jh-card jh-next">
            {title(SEGMENTS.collab.title)}
            <p>{SEGMENTS.collab.next}</p>
            <button type="button" className="jh-go" onClick={() => go("accueil")}>Revenir à la page</button>
          </section>
        ) : null}
        <footer className="jh-foot"><a href="/politique-confidentialite">Confidentialité</a></footer>
      </main>
    </div>
  );
}
