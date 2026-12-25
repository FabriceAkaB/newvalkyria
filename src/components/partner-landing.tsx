"use client";

import { ArrowDown, Check, Copy, Gift, Lock, MapPin, Send, Users } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import logo from "@/content/image/logo/LogoNewValkeryarealincolor.png";
import { rememberPartner } from "@/lib/partner-link";
import { birthYearOf, draftGaps, EMPTY_DRAFT, EXPERIENCE, friendFits, inviteText, normalizeDraft, PAINS, placeName, UNIFORM_SIZES, withFriend, type PartnerDraft, type PartnerSlot } from "@/lib/partner-trial";
import { dayFr, deFr, hourFr } from "@/lib/trial-schedule";

import "./partner-landing.css";

/** La page des familles d'une académie partenaire (JP, 24 déc. 2026) : les coordonnées ouvrent la page, puis tout mène à
 *  une seule action, réserver l'essai. Chaque réponse part au fur et à mesure ; la famille en est avisée. */

interface Props {
  code: string;
  club: string;
  clubCity: string | null;
  logo: string | null;
  slots: Record<number, PartnerSlot[]> | null;
  quotes: { id: string; name: string; quote: string }[];
  score: { average: number; families: number } | null;
  girls: number | null;
  /** Une fille inscrite quitte l'académie, qui la recommande chez nous. */
  transfer: boolean;
  invite: { code: string; from: string; year: number | null; slot: PartnerSlot } | null;
  /** Le moyen qui a amené la famille (courriel, texto, photo, site). */
  par: string;
}
interface Me {
  name: string;
  email: string;
  phone: string;
}
interface Done {
  activity: { date: string; start: string; end: string | null; location: string | null } | null;
  place: string | null;
  mailed: boolean;
  invite: string | null;
}
const NONE: PartnerSlot[] = [];
const time = (s: { start: string; end: string | null }) => (s.end ? `${hourFr(s.start)} à ${hourFr(s.end)}` : hourFr(s.start));
const dayTitle = (iso: string) => dayFr(iso).replace(/^./, (x) => x.toUpperCase());

async function send(code: string, body: Record<string, unknown>): Promise<any> {
  const stop = AbortSignal.timeout(55_000);
  const res = await fetch(`/api/avec/${code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: stop }).catch(() => null);
  const json = await res?.json().catch(() => null);
  if (!res?.ok) throw new Error(json?.error ?? "La connexion a coupé. Vos réponses sont gardées ici : réessayez.");
  return json;
}

export function PartnerLanding({ code, club, clubCity, logo: theirs, slots, quotes, score, girls, transfer, invite, par }: Props) {
  const key = `nv_avec_${code}`;
  const [me, setMe] = useState<Me>({ name: "", email: "", phone: "" });
  const [token, setToken] = useState<string | null>(null);
  const [d, setD] = useState<PartnerDraft>(EMPTY_DRAFT);
  const [consent, setConsent] = useState(false);
  const [site, setSite] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const formRef = useRef<HTMLElement>(null);
  const pending = useRef(false);
  const latest = useRef({ token, d });

  // Une visite par appareil et par jour ; une famille qui revient retrouve ses réponses.
  useEffect(() => {
    rememberPartner(code);
    const t = setTimeout(() => {
      try {
        // Le premier moyen reste le bon, même si elle revient plus tard par le lien simple.
        if (par !== "autre" && par !== "apercu" && !localStorage.getItem(`${key}_par`)) localStorage.setItem(`${key}_par`, par);
        const saved = JSON.parse(localStorage.getItem(key) ?? "null") as { token?: string; me?: Me; d?: unknown; done?: Done } | null;
        if (saved?.token && saved.me) {
          setToken(saved.token);
          setMe(saved.me);
          setD(normalizeDraft(saved.d));
          // Essai déjà réservé : la famille retrouve sa date et son lien, jusqu'au jour même.
          if (saved.done && (saved.done.activity?.date ?? "") >= new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" })) setDone(saved.done);
        }
        // Le responsable de l'académie regarde sa page : ce n'est pas une famille.
        if (par === "apercu") return;
        const today = new Date().toDateString();
        if (localStorage.getItem(`${key}_vu`) === today) return;
        localStorage.setItem(`${key}_vu`, today);
      } catch {
        // Stockage refusé : la page marche quand même.
      }
      void send(code, { action: "visit", par: invite ? "amie" : par }).catch(() => null);
    }, 0);
    return () => clearTimeout(t);
  }, [code, key, par, invite]);

  const remember = useCallback(
    (x: { token: string; me: Me; d: PartnerDraft; done?: Done }) => {
      try {
        localStorage.setItem(key, JSON.stringify(x));
      } catch {
        // rien
      }
    },
    [key]
  );
  useEffect(() => {
    latest.current = { token, d };
    if (!token || !pending.current) return;
    remember({ token, me, d });
    const t = setTimeout(() => {
      pending.current = false;
      void send(code, { action: "draft", token, draft: d }).catch(() => (pending.current = true));
    }, 700);
    return () => clearTimeout(t);
  }, [d, token, me, code, remember]);
  // La famille ferme la page en plein milieu : la dernière réponse part quand même.
  useEffect(() => {
    const leave = () => {
      const { token: k, d: x } = latest.current;
      if (!k || !pending.current) return;
      pending.current = false;
      navigator.sendBeacon?.(`/api/avec/${code}`, new Blob([JSON.stringify({ action: "draft", token: k, draft: x })], { type: "application/json" }));
    };
    const hide = () => document.visibilityState === "hidden" && leave();
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", hide);
    return () => (window.removeEventListener("pagehide", leave), document.removeEventListener("visibilitychange", hide));
  }, [code]);

  const set = (x: Partial<PartnerDraft> | ((o: PartnerDraft) => Partial<PartnerDraft>)) => {
    pending.current = true;
    setErr(null);
    setD((o) => ({ ...o, ...(typeof x === "function" ? x(o) : x) }));
  };
  const open = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await send(code, { action: "start", ...me, site, invite: invite?.code, par: firstWay(key) ?? par });
      setToken(r.token);
      remember({ token: r.token, me, d });
      setTimeout(() => document.getElementById("suite")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 80);
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Réessayez.");
    } finally {
      setBusy(false);
    }
  };
  const year = birthYearOf(d);
  const together = friendFits(year, invite?.year ?? null);
  const mine = useMemo(() => (year && slots ? withFriend(slots[year] ?? NONE, invite?.slot ?? null, together) : NONE), [year, slots, invite, together]);
  const picked = mine.find((s) => s.id === d.slotId) ?? null;
  const waiting = Boolean(year && slots && !mine.length);
  const missing = draftGaps(picked || !d.slotId ? d : { ...d, slotId: "" }).filter((x) => !(waiting && x === "la date de l'essai"));
  const reserve = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (missing.length) return setErr(`Il manque ${missing.join(", ")}.`);
    if (!consent) return setErr("Cochez la case pour réserver l'essai.");
    setBusy(true);
    setErr(null);
    pending.current = false;
    try {
      const r = (await send(code, { action: "submit", token, draft: d, consent })) as Done;
      setDone(r);
      if (token) remember({ token, me, d, done: r });
      setTimeout(() => document.getElementById("fini")?.scrollIntoView(), 50);
    } catch (x) {
      const m = x instanceof Error ? x.message : "Réessayez.";
      setErr(m);
      // Sa fiche n'existe plus : la page rechargée repart du début au lieu de tourner en rond.
      if (/rechargez-la/.test(m)) forget(key);
    } finally {
      setBusy(false);
    }
  };
  /** Une sœur : mêmes coordonnées, nouveau formulaire. */
  const another = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await send(code, { action: "start", ...me, site, invite: done?.invite?.split("amie=")[1] ?? invite?.code, par: firstWay(key) ?? par });
      setToken(r.token);
      setD(EMPTY_DRAFT);
      setDone(null);
      setTried(false);
      setConsent(false);
      remember({ token: r.token, me, d: EMPTY_DRAFT });
      toForm();
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Réessayez.");
    } finally {
      setBusy(false);
    }
  };
  const toForm = () => formRef.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const girl = d.firstName || "votre fille";
  const parent = me.name.trim().split(/\s+/)[0];

  return (
    <main className="av">
      <section className="av-hero" data-open={token ? true : undefined}>
        <Image src="/brand/google/5-filles-en-action.jpg" alt="" fill priority sizes="(max-width: 860px) 100vw, 50vw" className="av-photo" />
        <div className="av-in">
          <div className="av-duo">
          <div className="av-crests">
            <span>
              {theirs ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={theirs} alt={`Blason de ${club}`} />
              ) : (
                <b>{club.slice(0, 2).toUpperCase()}</b>
              )}
            </span>
            <i aria-hidden>×</i>
            <span>
              <Image src={logo} alt="Blason de New Valkyria" height={88} />
            </span>
          </div>
          <p className="av-with">
            {transfer ? `${club} vous recommande New Valkyria` : `${club} et New Valkyria, partenaires`}
          </p>
          </div>
          <h1>Du soccer juste entre filles</h1>
          <p className="av-sub">
            Offrez un essai <strong>gratuit</strong> à votre fille. Un <strong>uniforme complet</strong> l&apos;attend, en cadeau.
          </p>
          {invite && !done ? (
            <p className="av-invited">
              <Users size={22} aria-hidden />
              <span>
                <b>{invite.from || "Une famille"} vous invite.</b> Vos filles essaient ensemble, le {dayFr(invite.slot.date)}.
              </span>
            </p>
          ) : null}
          {token ? (
            <div className="av-gate av-open">
              <p>
                <Check size={20} aria-hidden /> Merci {parent} ! {done ? "Son essai est réservé." : "Tout est ouvert. Il reste à choisir sa date."}
              </p>
              {done ? null : (
                <button type="button" className="av-btn" onClick={toForm}>
                  Choisir sa date <ArrowDown size={18} aria-hidden />
                </button>
              )}
            </div>
          ) : (
            <form className="av-gate" onSubmit={open}>
              <h2>Voir les dates d&apos;essai</h2>
              <label>
                Votre nom
                <input required autoComplete="name" maxLength={120} value={me.name} onChange={(e) => setMe({ ...me, name: e.target.value })} />
              </label>
              <label>
                Courriel
                <input required type="email" autoComplete="email" maxLength={160} value={me.email} onChange={(e) => setMe({ ...me, email: e.target.value })} />
              </label>
              <label>
                Téléphone
                <input required type="tel" autoComplete="tel" maxLength={40} value={me.phone} onChange={(e) => setMe({ ...me, phone: e.target.value })} />
              </label>
              <input className="av-hide" tabIndex={-1} autoComplete="off" aria-hidden value={site} onChange={(e) => setSite(e.target.value)} />
              {err ? (
                <p role="alert" className="av-err">
                  {err}
                </p>
              ) : null}
              <button className="av-btn" disabled={busy}>
                {busy ? "Un instant…" : "Voir les dates d'essai"}
              </button>
              <small>On garde vos réponses au fur et à mesure pour vous aider à finir, et on peut vous appeler. Pour les faire effacer : info@newvalkyria.com.</small>
            </form>
          )}
        </div>
      </section>

      <div className="av-veil" data-locked={token ? undefined : true}>
        {token ? null : (
          <button type="button" className="av-lock" onClick={() => document.querySelector<HTMLInputElement>(".av-gate input")?.focus()}>
            <Lock size={18} aria-hidden /> Laissez vos coordonnées en haut pour voir la suite
          </button>
        )}
        <div inert={!token}>
          <nav className="av-tabs" aria-label="Sur cette page">
            <a href="#essai">{done ? "Votre essai" : "Réserver"}</a>
            <a href="#amie">Inviter une amie</a>
            <a href="#questions">Questions</a>
          </nav>
          <section className="av-sec" id="suite">
            <div className="av-in">
              <h2>Ce qu&apos;on fait</h2>
              <p className="av-lead">
                New Valkyria est une école de soccer 100 % filles. Chaque semaine, elles se retrouvent entre joueuses de leur âge, elles touchent beaucoup le ballon, et leurs coachs leur disent quoi travailler.{transfer ? null : ` ${deCap(girl)} reste une joueuse de ${club} : elle vient chez nous en plus.`}
              </p>
              {transfer ? (
                <p className="av-lead">
                  <b>{club} veut le mieux pour ses filles.</b> C&apos;est pour ça qu&apos;il vous recommande New Valkyria. Si {girl} s&apos;inscrit après l&apos;essai, elle continue son soccer avec nous.
                </p>
              ) : null}
              <h3>Est-ce que ça ressemble à {girl} ?</h3>
              <p className="av-help">Touchez ce qui est vrai pour elle. Sa coach le saura avant qu&apos;elle arrive.</p>
              <div className="av-pains">
                {PAINS.map((p) => {
                  const on = d.pains.includes(p.id);
                  return (
                    <button key={p.id} type="button" aria-pressed={on} onClick={() => set((o) => ({ pains: o.pains.includes(p.id) ? o.pains.filter((x) => x !== p.id) : [...o.pains, p.id] }))}>
                      <b>{p.label}</b>
                      <span>{p.promise}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="av-sec av-white" id="essai" ref={formRef}>
            <div className="av-in av-narrow">
              {done ? (
                <div className="av-done" id="fini">
                  <h2>{done.activity ? `C'est réservé, ${parent} !` : `Merci ${parent} !`}</h2>
                  {done.activity ? (
                    <>
                      <p className="av-when">
                        {dayTitle(done.activity.date)}
                        <span>{time(done.activity)}</span>
                      </p>
                      <p className="av-line">
                        <MapPin size={20} aria-hidden /> <span>{done.place}</span>
                        {done.activity.location && /\d/.test(done.activity.location) ? (
                          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(done.activity.location)}`} target="_blank" rel="noreferrer">
                            Voir le chemin
                          </a>
                        ) : null}
                      </p>
                      <p className="av-line">
                        <Gift size={20} aria-hidden /> <span>Arrivez 20 minutes avant si possible : son uniforme complet, taille {d.size}, l&apos;attend.</span>
                      </p>
                      <p>{done.mailed ? `La confirmation est dans votre courriel (${me.email}). Un rappel suit la veille, puis le matin même.` : "Votre place est gardée. Le courriel de confirmation n'est pas parti : on vous appelle."}</p>
                    </>
                  ) : (
                    <p>On n&apos;a pas de groupe à l&apos;horaire pour son âge en ce moment. On vous appelle pour trouver la meilleure solution.</p>
                  )}
                  {err ? (
                    <p role="alert" className="av-err">
                      {err}
                    </p>
                  ) : null}
                  <button type="button" className="av-link" disabled={busy} onClick={another}>
                    Réserver pour une autre de mes filles
                  </button>
                </div>
              ) : (
                <form onSubmit={reserve} noValidate>
                  <h2>Réservez l&apos;essai gratuit {deFr(girl)}</h2>
                  <p className="av-help">Une minute. Aucun paiement, aucun engagement.</p>
                  <div className="av-two">
                    <label>
                      Son prénom
                      <input maxLength={60} value={d.firstName} aria-invalid={tried && !d.firstName} onChange={(e) => set({ firstName: e.target.value })} />
                    </label>
                    <label>
                      Son nom
                      <input maxLength={80} value={d.lastName} aria-invalid={tried && !d.lastName} onChange={(e) => set({ lastName: e.target.value })} />
                    </label>
                  </div>
                  <label>
                    Sa date de naissance
                    <input type="date" min="2005-01-01" max="2023-12-31" value={d.dob} aria-invalid={tried && !d.dob} onChange={(e) => {
                        const dob = e.target.value;
                        // Invitée par une amie : sa date est déjà choisie, elle peut la changer.
                        const pick = invite && !d.slotId && friendFits(birthYearOf({ dob }), invite.year) ? { slotId: invite.slot.id, slotLabel: label(invite.slot) } : {};
                        set({ dob, ...pick });
                      }} />
                  </label>
                  <fieldset>
                    <legend>Son soccer aujourd&apos;hui</legend>
                    <div className="av-chips">
                      {EXPERIENCE.map((x) => (
                        <button key={x} type="button" aria-pressed={d.experience === x} onClick={() => set({ experience: x })}>
                          {x}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend>La date de son essai</legend>
                    {!slots ? (
                      <p className="av-help">Les dates ne s&apos;affichent pas pour l&apos;instant. Rechargez la page.</p>
                    ) : !year ? (
                      <p className="av-help">Écrivez sa date de naissance : les dates de son groupe apparaissent ici.</p>
                    ) : waiting ? (
                      <p className="av-help">Pas de groupe à l&apos;horaire pour une fille née en {year}. Envoyez quand même : on vous appelle.</p>
                    ) : (
                      <div className="av-dates">
                        {mine.map((s) => (
                          <button key={s.id} type="button" aria-pressed={d.slotId === s.id} onClick={() => set({ slotId: s.id, slotLabel: label(s) })}>
                            <b>{dayTitle(s.date)}</b>
                            <span>{time(s)}</span>
                            <span>{placeName(s)}</span>
                            {invite?.slot.id === s.id ? <em>Avec la fille de {invite.from || "votre amie"}</em> : s.closest && clubCity ? <em>Le plus près de {clubCity}</em> : null}
                          </button>
                        ))}
                      </div>
                    )}
                    {invite && year && !together ? <p className="av-help av-note">Vos filles ont plus de deux ans d&apos;écart : voici les dates de son groupe à elle.</p> : null}
                  </fieldset>
                  <fieldset>
                    <legend>
                      <Gift size={18} aria-hidden /> La taille de son uniforme cadeau
                    </legend>
                    <div className="av-chips">
                      {UNIFORM_SIZES.map((x) => (
                        <button key={x} type="button" aria-pressed={d.size === x} onClick={() => set({ size: x })}>
                          {x}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <label>
                    Autre chose à nous dire ? <small>Facultatif</small>
                    <textarea rows={2} maxLength={600} value={d.note} onChange={(e) => set({ note: e.target.value })} />
                  </label>
                  <label className="av-ok">
                    <input type="checkbox" checked={consent} onChange={(e) => (setConsent(e.target.checked), setErr(null))} />
                    <span>
                      New Valkyria peut me contacter, et dire à {club} que {girl} vient à un essai (nos noms et la date).
                    </span>
                  </label>
                  {err ? (
                    <p role="alert" className="av-err">
                      {err}
                    </p>
                  ) : null}
                  <button className="av-btn" disabled={busy}>
                    {busy ? "On réserve…" : "Réserver l'essai gratuit"}
                  </button>
                </form>
              )}
            </div>
          </section>

          <section className="av-sec av-friend" id="amie">
            <div className="av-in av-narrow">
              <h2>Elle vient avec une amie ?</h2>
              {done?.invite ? (
                <InviteShare text={inviteText(d.firstName, done.activity, done.invite)} url={done.invite} />
              ) : (
                <>
                  <p className="av-lead">Partagez un lien à l&apos;autre parent. Son amie a la même date, dans le même groupe, et reçoit aussi son uniforme.</p>
                  <p className="av-help">{done ? "Dès que sa date est fixée, on vous donne le lien." : `Réservez d'abord l'essai ${deFr(girl)} : le lien apparaît ici tout de suite après.`}</p>
                  {done ? null : (
                    <button type="button" className="av-btn" onClick={toForm}>
                      Choisir sa date
                    </button>
                  )}
                </>
              )}
            </div>
          </section>

          <section className="av-sec">
            <div className="av-in">
              <h2>Le jour de l&apos;essai</h2>
              <ol className="av-steps">
                <li>
                  <b>Vous arrivez 20 minutes avant</b>
                  <span>On vous accueille, et elle reçoit son uniforme complet. Elle le met tout de suite.</span>
                </li>
                <li>
                  <b>Elle joue avec les filles</b>
                  <span>Une vraie pratique, avec un groupe de son âge. Pas un test.</span>
                </li>
                <li>
                  <b>Une coach vous parle</b>
                  <span>Ce qu&apos;elle fait bien, et ce qu&apos;elle peut travailler.</span>
                </li>
                <li>
                  <b>Vous décidez à la maison</b>
                  <span>Aucun engagement. Elle garde son uniforme.</span>
                </li>
              </ol>
            </div>
          </section>

          <figure className="av-team">
            <Image src="/brand/google/2-photo-toutes-les-filles.jpg" alt="Toutes les filles de New Valkyria réunies sur le terrain" width={2000} height={996} sizes="100vw" />
            <figcaption>{girls ? <>{girls >= 100 ? `Plus de ${Math.floor(girls / 50) * 50}` : girls} filles se sont déjà entraînées ici. Il y a une place pour {girl}.</> : <>Il y a une place pour {girl}.</>}</figcaption>
          </figure>

          {quotes.length || score ? (
            <section className="av-sec">
              <div className="av-in">
                <h2>{score ? `Les parents nous donnent ${score.average.toLocaleString("fr-CA", { maximumFractionDigits: 1 })} sur 10` : "Ce que les parents disent"}</h2>
                {score ? <p className="av-help">Leur note quand on demande s&apos;ils nous recommandent : {score.families} familles, à la mi-saison.</p> : null}
                <div className="av-quotes">
                  {quotes.map((q) => (
                    <blockquote key={q.id}>
                      <p>« {q.quote} »</p>
                      <footer>{q.name}, parent</footer>
                    </blockquote>
                  ))}
                </div>
              </div>
            </section>
          ) : null}

          <section className="av-sec av-last" id="questions">
            <div className="av-in av-narrow">
              <h2>Vos questions</h2>
              <dl>
                <dt>Est-ce qu&apos;elle doit quitter {club} ?</dt>
                <dd>
                  {transfer
                    ? `Pas pour l'essai. Si elle s'inscrit ensuite, elle devient une joueuse de New Valkyria et ne joue plus avec ${club}. C'est ${club} qui vous le recommande, parce qu'il veut le mieux pour elle.`
                    : `Non. Elle reste une joueuse de ${club}. New Valkyria s'ajoute à ce qu'elle fait déjà.`}
                </dd>
                <dt>Est-ce qu&apos;une amie peut venir avec elle ?</dt>
                <dd>Oui. Une fois votre date réservée, partagez votre lien : son amie a la même date et le même groupe.</dd>
                <dt>Et si elle n&apos;a jamais joué ?</dt>
                <dd>Tant mieux. Dites-le dans le formulaire : sa coach s&apos;ajuste.</dd>
                <dt>Où ont lieu les pratiques ?</dt>
                <dd>À Blainville, Sainte-Thérèse, Prévost et Terrebonne. Le formulaire montre l&apos;endroit de chaque date.</dd>
                <dt>L&apos;essai est vraiment gratuit ?</dt>
                <dd>Oui, uniforme compris. On ne demande aucune carte.</dd>
              </dl>
              {done ? null : (
                <button type="button" className="av-btn" onClick={toForm}>
                  Réserver l&apos;essai gratuit
                </button>
              )}
              <p className="av-fine">
                {club} est partenaire de New Valkyria et reçoit une part de l&apos;inscription si elle s&apos;inscrit. Vous payez le même prix. Une question ? <a href="mailto:info@newvalkyria.com">info@newvalkyria.com</a>
              </p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
const firstWay = (key: string) => {
  try {
    return localStorage.getItem(`${key}_par`);
  } catch {
    return null;
  }
};
const forget = (key: string) => {
  try {
    localStorage.removeItem(key);
  } catch {
    // rien
  }
};
const label = (s: PartnerSlot) => `${dayFr(s.date)}, ${time(s)}, ${placeName(s)}`;

/** Le partage : la feuille du téléphone d'abord, sinon copier. Rien ne part sans que le parent l'envoie lui-même. */
function InviteShare({ text, url }: { text: string; url: string }) {
  const [state, setState] = useState<"idle" | "ok" | "non">("idle");
  const copy = () => (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error())).then(() => setState("ok"), () => setState("non"));
  const share = () => {
    if (!navigator.share) return void copy();
    // Fermer la feuille de partage n'est pas une erreur.
    navigator.share({ text }).catch((e: unknown) => (e instanceof Error && e.name === "AbortError" ? null : copy()));
  };
  return (
    <div className="av-share">
      <p className="av-lead">Envoyez ce message à l&apos;autre parent. Son amie aura la même date, dans le même groupe.</p>
      <p className="av-msg">{text}</p>
      <div>
        <button type="button" className="av-btn" onClick={share}>
          <Send size={18} aria-hidden /> Partager le lien
        </button>
        <button type="button" className="av-btn av-ghost" onClick={copy}>
          <Copy size={18} aria-hidden /> {state === "ok" ? "Copié" : "Copier"}
        </button>
      </div>
      <p role="status" className="av-help">
        {state === "non" ? `Copiez ce lien à la main : ${url}` : ""}
      </p>
    </div>
  );
}
const deCap = (s: string) => s.replace(/^./, (x) => x.toUpperCase());
