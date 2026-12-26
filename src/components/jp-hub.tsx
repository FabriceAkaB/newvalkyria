"use client";

import { ArrowLeft, Check } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { ChannelIcon } from "@/components/channel-icon";
import { AGES, childAlone, contactError, goalOf, GOALS, HELPS, nextQuestion, NO_ANSWERS, okEmail, okPhone, outcomeOf, questionsFor, ZONES, type HubAnswers, type HubStep, type Question } from "@/lib/jp-hub";
import type { FollowerNetwork } from "@/lib/marketing-posts-core";

/** randomUUID n'existe pas dans les vieux navigateurs intégrés aux applications (Instagram, TikTok). */
const newId = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const h = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20)}`;
};

async function send(body: object): Promise<string | null> {
  try {
    const res = await fetch("/api/jp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(20_000) : undefined, keepalive: true });
    return res.ok ? null : ((await res.json().catch(() => null))?.error ?? "Réessaie dans un instant.");
  } catch {
    return "Vérifie ta connexion et réessaie.";
  }
}

function Choices<T extends string | number>({ options, onPick, compact }: { options: readonly { id: T; label: string }[]; onPick: (id: T) => void; compact?: boolean }) {
  return (
    <div className="jh-choices" data-compact={compact}>
      {options.map((o) => (
        <button key={o.id} type="button" onClick={() => onPick(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

const EMPTY = { name: "", phone: "", email: "", site: "" };

/** Ses coordonnées d'abord, ce qu'elle cherche ensuite, puis une suite qui ne dépend que de ses réponses. Une seule
 *  action par écran. Tout se garde au fur et à mesure : quelqu'un qui part en chemin n'est pas perdu. */
export function JpHub({ network, socials, academy }: { network: FollowerNetwork | null; socials: { id: FollowerNetwork; label: string; url: string }[]; academy: string }) {
  const [inside, setInside] = useState(false);
  const [c, setC] = useState(EMPTY);
  const [a, setA] = useState<HubAnswers>(NO_ANSWERS);
  const [trail, setTrail] = useState<HubAnswers[]>([]);
  const [message, setMessage] = useState("");
  const [notified, setNotified] = useState(false);
  /** Demandée seulement à qui veut être averti : c'est ce qui permet de former un groupe près de chez lui. */
  const [zoneLater, setZoneLater] = useState<HubAnswers["zone"]>(null);
  /** Le plan offert à quelqu'un qui cherchait autre chose. */
  const [bonus, setBonus] = useState<"non" | "choix" | string>("non");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clientId = useRef("");
  const visit = useRef("");
  const noted = useRef(new Set<HubStep>());
  const pending = useRef<object | null>(null);
  const head = useRef<HTMLHeadingElement>(null);
  /** Un envoi à la fois, dans l'ordre : une réponse d'avant n'arrive jamais après la suivante. */
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const save = (x: object): Promise<string | null> => {
    const next = line.current.then(() => send(x));
    line.current = next;
    return next;
  };
  /** Ses propres infos, au cas où il s'est trompé d'âge et revient en arrière. */
  const own = useRef(EMPTY);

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
  const id = () => (clientId.current ||= newId());
  const body = (answers: HubAnswers, contact = c, more: object = {}) => ({ action: "garder", clientId: id(), network, ...contact, ...answers, ...more });

  // Ce qui est écrit part tout seul, une seconde après la dernière touche, et quand la page se ferme.
  const flush = useCallback(() => {
    if (!pending.current) return;
    void send(pending.current);
    pending.current = null;
  }, []);
  const question: Question | null = inside ? nextQuestion(a) : null;
  const typing = !inside;
  useEffect(() => {
    if (!typing || busy || (!okEmail(c.email) && c.phone.replace(/\D/g, "").length < 10)) return;
    pending.current = { action: "garder", clientId: (clientId.current ||= newId()), network, ...c, ...a };
    const t = setTimeout(flush, 1000);
    return () => clearTimeout(t);
  }, [typing, busy, c, a, network, flush]);
  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", flush);
    };
  }, [flush]);

  const top = () =>
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      head.current?.focus({ preventScroll: true });
    });
  const set = (k: keyof typeof c) => (e: React.ChangeEvent<HTMLInputElement>) => {
    step("commence");
    setError(null);
    setC((x) => ({ ...x, [k]: e.target.value }));
  };

  const begin = async (e: React.FormEvent) => {
    e.preventDefault();
    const bad = contactError(c);
    if (bad || busy) return setError(bad);
    pending.current = null;
    setBusy(true);
    const err = await save(body(a));
    setBusy(false);
    if (err) return setError(err);
    step("infos");
    setInside(true);
    top();
  };
  const answer = (patch: Partial<HubAnswers>, contact = c) => {
    const next = { ...a, ...patch };
    setTrail((t) => [...t, a]);
    setA(next);
    setError(null);
    // Un jeune seul : ses coordonnées s'effacent ici, le temps que son parent mette les siennes.
    if (childAlone(next) && !next.parentOk) {
      own.current = c;
      setC(EMPTY);
    }
    void save(body(next, contact));
    if (nextQuestion(next) === null) step("fini");
    top();
  };
  const back = () => {
    const last = trail.at(-1);
    setError(null);
    if (!last) return setInside(false);
    if (question === "parent") setC(own.current);
    setTrail((t) => t.slice(0, -1));
    setA(last);
    top();
  };
  const parent = (e: React.FormEvent) => {
    e.preventDefault();
    const bad = contactError(c);
    if (bad) return setError(bad.replace("Écris ton nom", "Écris le nom de ton parent").replace("ton", "son"));
    answer({ parentOk: true }, c);
  };
  const notify = async () => {
    const want = outcomeOf(a).want;
    setBusy(true);
    const err = await save(body(a, c, { notify: true, wants: want ? [want] : [] }));
    setBusy(false);
    if (err) return setError(err);
    setError(null);
    setNotified(true);
  };
  /** Vers l'académie sans rien retaper : le quiz reprend ces coordonnées, sur cet appareil seulement. */
  const carry = () => {
    try {
      const [first, ...rest] = c.name.trim().split(/\s+/);
      sessionStorage.setItem("nv-coordonnees", JSON.stringify({ first, last: rest.join(" "), email: c.email.trim(), phone: c.phone.trim() }));
    } catch {
      /* navigation privée : la famille les retape */
    }
  };

  const child = a.forWhom === "enfant";
  const first = c.name.trim().split(/\s+/)[0];
  const list = questionsFor(a);
  const at = question ? list.indexOf(question) : list.length;
  const h1 = (text: React.ReactNode) => <h1 ref={head} tabIndex={-1}>{text}</h1>;
  const err = error ? <p className="jh-error" role="alert">{error}</p> : null;
  const fields = (who: "toi" | "parent") => (
    <>
      <label>{who === "toi" ? "Ton nom" : "Nom de ton parent"}<input value={c.name} onChange={set("name")} maxLength={80} autoComplete={who === "toi" ? "name" : "off"} /></label>
      <label>{who === "toi" ? "Ton cellulaire" : "Son cellulaire"}<input type="tel" inputMode="tel" value={c.phone} onChange={set("phone")} maxLength={30} autoComplete={who === "toi" ? "tel" : "off"} /></label>
      <label>{who === "toi" ? "Ton courriel" : "Son courriel"}<input type="email" inputMode="email" value={c.email} onChange={set("email")} maxLength={160} autoComplete={who === "toi" ? "email" : "off"} /></label>
    </>
  );
  const plan = (goalId: string | null) => {
    const g = goalOf(goalId);
    return g ? (
      <section className="jh-card jh-plan">
        <p className="jh-tag"><Check size={15} strokeWidth={2.5} aria-hidden />{child ? "Son plan de 7 jours" : "Ton plan de 7 jours"}</p>
        {h1(g.result)}
        <ol>
          {g.plan.map((d) => (
            <li key={d.days}><span>{d.days}</span><strong>{d.title}</strong><p>{d.how}</p></li>
          ))}
        </ol>
        <small>Fais une capture d&apos;écran pour le garder.</small>
      </section>
    ) : null;
  };
  const goals = GOALS.map((g) => ({ id: g.id, label: child ? g.child : g.me }));
  const end = inside && question === null ? outcomeOf(a) : null;

  return (
    <div className="jh">
      <div className="jh-cover" data-small={inside} aria-hidden />
      <main className="jh-main">
        {!inside ? (
          <>
            <header className="jh-id">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/jp-coach/photo.jpg" alt="JP Aka" width={104} height={104} />
              <p>JP Coach · Coach de soccer</p>
              {h1(<><span>Prends plus de plaisir.</span> <span>Deviens meilleur.</span></>)}
            </header>
            <form className="jh-card jh-form" onSubmit={begin} noValidate>
              <p className="jh-intro">Un plan de 7 jours gratuit ou une place avec moi : dis-moi ce que tu cherches.</p>
              {fields("toi")}
              <input className="jh-trap" type="text" name="site" tabIndex={-1} autoComplete="off" aria-hidden value={c.site} onChange={(e) => setC((x) => ({ ...x, site: e.target.value }))} />
              {err}
              <button type="submit" className="jh-go" disabled={busy}>{busy ? "Un instant…" : "Commencer"}</button>
              <small>Gratuit, 30 secondes. Moins de 14 ans ? Mets les infos de ton parent.</small>
            </form>
            {socials.length ? (
              <div className="jh-socials">
                {socials.map((s) => (
                  <a key={s.id} href={s.url} target="_blank" rel="noreferrer" aria-label={`JP sur ${s.label}`}><ChannelIcon id={s.id} size={44} /></a>
                ))}
              </div>
            ) : null}
            <p className="jh-foot">Tes infos se gardent dès que tu les écris, pour que je puisse te répondre. Jamais vendues. <a href="/politique-confidentialite">Confidentialité</a></p>
          </>
        ) : null}

        {question ? (
          <section className="jh-card jh-step">
            <div className="jh-bar">
              <button type="button" onClick={back} aria-label="Retour"><ArrowLeft size={20} aria-hidden /></button>
              <i style={{ "--p": `${((at + 1) / (Math.max(list.length, 4) + 1)) * 100}%` } as React.CSSProperties} aria-hidden />
            </div>
            {question === "help" ? <>{h1(first ? `${first}, qu'est-ce que tu cherches ?` : "Qu'est-ce que tu cherches ?")}<Choices options={HELPS} onPick={(help) => answer({ help })} /></> : null}
            {question === "forWhom" ? <>{h1("C'est pour qui ?")}<Choices options={[{ id: "moi", label: "Pour moi" }, { id: "enfant", label: "Pour mon enfant" }] as const} onPick={(forWhom) => answer({ forWhom })} /></> : null}
            {question === "gender" ? <>{h1(child ? "Une fille ou un gars ?" : "Tu es une fille ou un gars ?")}<Choices options={[{ id: "fille", label: "Une fille" }, { id: "gars", label: "Un gars" }, { id: "autre", label: "Je préfère ne pas le dire" }] as const} onPick={(gender) => answer({ gender })} /></> : null}
            {question === "age" ? <>{h1(child ? "Quel âge a ton enfant ?" : "Quel âge as-tu ?")}<Choices<number> compact options={AGES.map((n) => ({ id: n, label: n === 18 ? "18 et +" : n === 5 ? "5 et −" : String(n) }))} onPick={(age) => answer({ age })} /></> : null}
            {question === "goal" ? <>{h1(child ? "Qu'est-ce qui l'aiderait le plus ?" : "Qu'est-ce que tu veux le plus ?")}<Choices<string> options={goals} onPick={(goal) => answer({ goal })} /></> : null}
            {question === "zone" ? <>{h1(child ? "Vous habitez où ?" : "Tu habites où ?")}<Choices options={ZONES} onPick={(zone) => answer({ zone })} /></> : null}
            {question === "parent" ? (
              <form className="jh-form" onSubmit={parent} noValidate>
                {h1("Demande à ton parent de mettre ses infos")}
                <p>Tu as moins de 14 ans : c&apos;est à lui que j&apos;écris.</p>
                {fields("parent")}
                {err}
                <button type="submit" className="jh-go">Continuer</button>
              </form>
            ) : null}
            {question === "message" ? (
              <form
                className="jh-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (message.trim().length < 5) return setError("Écris-moi une phrase.");
                  answer({ message });
                }}
                noValidate
              >
                {h1("Qu'est-ce que tu as en tête ?")}
                <label>Ton organisation et ton idée<textarea rows={5} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} /></label>
                {err}
                <button type="submit" className="jh-go">Envoyer</button>
              </form>
            ) : null}
          </section>
        ) : null}

        {end ? (
          <>
            {a.help === "plan" ? plan(a.goal) : null}
            <section className="jh-card jh-next">
              {a.help === "plan" ? <h2>{end.title}</h2> : h1(end.title)}
              <p>{end.text}</p>
              {end.kind === "academie" ? <a className="jh-go" href={academy} onClick={carry}>Réserver l&apos;essai gratuit</a> : null}
              {end.want ? (
                notified ? (
                  <>
                    <p className="jh-ok" role="status"><Check size={18} strokeWidth={2.5} aria-hidden />C&apos;est noté. Je t&apos;écris dès que ça ouvre.</p>
                    {a.zone === null && zoneLater === null ? (
                      <>
                        <p>{child ? "Vous habitez où ?" : "Tu habites où ?"} Je t&apos;avertis seulement pour ce qui est près.</p>
                        <Choices options={ZONES} onPick={(zone) => { setZoneLater(zone); void save(body({ ...a, zone }, c, { notify: true, wants: end.want ? [end.want] : [] })); }} />
                      </>
                    ) : null}
                  </>
                ) : (
                  <button type="button" className={end.kind === "academie" ? "jh-soft" : "jh-go"} disabled={busy} onClick={notify}>{busy ? "Un instant…" : end.kind === "academie" ? "Avertis-moi aussi pour le un à un" : "Avertis-moi en premier"}</button>
                )
              ) : null}
              {err}
              {end.want && !notified && end.kind !== "academie" ? <small>Je t&apos;écris seulement quand une place ouvre. Tu peux te retirer quand tu veux.</small> : null}
            </section>
            {a.help !== "plan" && a.help !== "collab" && end.kind !== "academie" ? (
              bonus === "non" ? (
                <button type="button" className="jh-soft" onClick={() => setBonus("choix")}>En attendant, je veux un plan gratuit</button>
              ) : bonus === "choix" ? (
                <section className="jh-card jh-bonus"><h2>{child ? "Qu'est-ce qui l'aiderait le plus ?" : "Qu'est-ce que tu veux le plus ?"}</h2><Choices<string> options={goals} onPick={(g) => { setBonus(g); void save(body({ ...a, goal: g }, c, notified ? { notify: true, wants: end.want ? [end.want] : [] } : {})); }} /></section>
              ) : (
                <div className="jh-bonus">{plan(bonus)}</div>
              )
            ) : null}
            {socials.length ? (
              <div className="jh-socials">
                {socials.map((s) => (
                  <a key={s.id} href={s.url} target="_blank" rel="noreferrer" aria-label={`JP sur ${s.label}`}><ChannelIcon id={s.id} size={44} /></a>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </main>
    </div>
  );
}
