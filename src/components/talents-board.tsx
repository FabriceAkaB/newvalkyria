"use client";

import { Camera, Check, Copy, ExternalLink, Plus, Star, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { safeFetch } from "@/lib/admin-post";
import { shrinkImage } from "@/lib/shrink-image";
import { STAGE_HINT, STAGE_LABEL, STAGES, type Stage } from "@/lib/structure-core";
import { CORPS, countStages, EMPTY_PROFILE, isLate, isTalent, LICENCES, PLAYED, profileGaps, talentMessage, talentReasons, type TalentCard, type TalentProfile } from "@/lib/talents-core";

/** Talents (JP, 23 déc. 2026) : une carte par personne, comme la page d'une équipe. L'équipe d'aujourd'hui par corps, et les
 *  personnes à recruter avec leur étape. Une carte ouvre la fiche. */

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-CA", { day: "numeric", month: "long", timeZone: "UTC" }).replace(/^1 /, "1er ");
const blank = (group: string): TalentCard => ({ kind: "talent", key: "nouveau", id: null, coachId: null, name: "", role: "", email: null, phone: null, notes: null, profile: { ...EMPTY_PROFILE, group }, photo: null, formToken: null, filledOn: null, stage: null, since: null, nextOn: null, nextStep: null, log: [] });
const NO_GROUP = "Autres personnes";

async function post(body: unknown) {
  const res = await safeFetch("/api/admin/structure/talents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Pas enregistré : réessaie dans un moment.");
  return json;
}

export function TalentsBoard({ members, talents, today, site }: { members: TalentCard[]; talents: TalentCard[]; today: string; site: string }) {
  const [view, setView] = useState<"equipe" | "recruter">("recruter");
  const [stage, setStage] = useState<Stage | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<TalentCard | null>(null);
  const all = useMemo(() => [...members, ...talents], [members, talents]);
  // Après un enregistrement, la fiche ouverte reprend ses données fraîches.
  const current = open ? (all.find((c) => c.key === open.key) ?? open) : null;

  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      if (h === "equipe" || h === "recruter") setView(h);
    };
    const t = setTimeout(read, 0);
    window.addEventListener("hashchange", read);
    return () => (clearTimeout(t), window.removeEventListener("hashchange", read));
  }, []);
  const show = (v: typeof view) => (setView(v), setStage(null), window.history.replaceState(null, "", `#${v}`));

  const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const match = (c: TalentCard) => !q.trim() || plain([c.name, c.role, c.profile.city, c.profile.expertise, c.profile.position, c.profile.group].join(" ")).includes(plain(q.trim()));
  const live = talents.filter((c) => c.stage !== "refuse");
  const counts = countStages(talents);
  const shown = (stage ? talents.filter((c) => c.stage === stage) : live).filter(match);
  const groups = [...new Set(shown.map((c) => c.profile.group || NO_GROUP))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "fr"));
  const late = live.filter((c) => isLate(c, today));

  return (
    <div className="tb">
      <style>{CSS}</style>
      <div className="tb-bar">
        <div className="tb-seg" role="group" aria-label="Quoi montrer">
          <button type="button" aria-pressed={view === "recruter"} onClick={() => show("recruter")}>
            À recruter <b>{live.length}</b>
          </button>
          <button type="button" aria-pressed={view === "equipe"} onClick={() => show("equipe")}>
            Mon équipe <b>{members.length}</b>
          </button>
        </div>
        <input className="admin-input tb-q" type="search" placeholder="Nom, ville, domaine" aria-label="Chercher une personne" value={q} onChange={(e) => setQ(e.target.value)} />
        {view === "recruter" ? (
          <button type="button" className="admin-btn-primary tb-add" onClick={() => setOpen(blank(""))}>
            <Plus size={18} aria-hidden /> Ajouter un talent
          </button>
        ) : null}
      </div>

      {view === "recruter" ? (
        <>
          <div className="tb-stages" role="group" aria-label="Étapes du recrutement">
            {STAGES.map((s) => (
              <button key={s} type="button" aria-pressed={stage === s} onClick={() => setStage(stage === s ? null : s)}>
                <b>{counts[s] ?? 0}</b>
                {STAGE_LABEL[s]}
              </button>
            ))}
          </div>
          {late.length ? (
            <p className="tb-late">
              À faire maintenant : {late.map((c) => `${c.name}${c.nextStep ? ` (${c.nextStep})` : ""}`).join(", ")}.
            </p>
          ) : null}
          {groups.map((g) => {
            const list = shown.filter((c) => (c.profile.group || NO_GROUP) === g);
            return (
              <section key={g}>
                <h2>
                  {g} <span>{list.length}</span>
                </h2>
                <div className="tb-grid">
                  {list.map((c) => (
                    <Card key={c.key} c={c} today={today} onOpen={() => setOpen(c)} />
                  ))}
                </div>
              </section>
            );
          })}
          {shown.length ? null : <p className="mda-muted">Personne ici pour l&apos;instant.</p>}
          <OpenForm link={`${site}/talent/nouveau`} />
        </>
      ) : (
        CORPS.map((k) => {
          const list = members.filter((c) => c.profile.corps[0] === k.key && match(c));
          const also = members.filter((c) => c.profile.corps.slice(1).includes(k.key));
          return (
            <section key={k.key}>
              <h2>
                {k.label} <span>{list.length}</span>
              </h2>
              <p className="tb-hint">{k.hint}</p>
              {list.length ? (
                <div className="tb-grid">
                  {list.map((c) => (
                    <Card key={c.key} c={c} today={today} onOpen={() => setOpen(c)} />
                  ))}
                </div>
              ) : (
                <p className="mda-muted" style={{ margin: 0 }}>{q ? "Personne avec ces mots." : "Personne dont c'est le rôle principal."}</p>
              )}
              {also.length ? <p className="tb-hint">Donnent aussi un coup de main ici : {also.map((c) => c.name.replace(/\s*\(.*\)$/, "")).join(", ")}.</p> : null}
            </section>
          );
        })
      )}
      {current ? <Fiche key={current.key} c={current} today={today} site={site} groups={[...new Set(talents.map((t) => t.profile.group).filter(Boolean))]} onClose={() => setOpen(null)} onCreated={(id) => setOpen({ ...current, key: id, id })} /> : null}
    </div>
  );
}
const rank = (g: string) => (g === "En attente" ? 0 : g === "Formulaire" ? 1 : g === NO_GROUP ? 9 : 5);

function Names({ name }: { name: string }) {
  const [first, ...rest] = name.replace(/\s*\(.*\)$/, "").split(" ");
  return (
    <>
      {first} <strong>{rest.join(" ")}</strong>
    </>
  );
}
function Photo({ c }: { c: TalentCard }) {
  const [broken, setBroken] = useState(false);
  if (c.photo && !broken)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={c.photo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} data-cut={/\.png(\?|$)/i.test(c.photo) && !c.profile.photoPath ? true : undefined} />;
  return <span className="tb-none" aria-hidden>{c.name.replace(/\s*\(.*\)$/, "").split(/[\s-]+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join("").toUpperCase()}</span>;
}

function Card({ c, today, onOpen }: { c: TalentCard; today: string; onOpen: () => void }) {
  const p = c.profile;
  const reasons = talentReasons(p);
  const talent = isTalent(p);
  const others = c.kind === "membre" ? p.corps.slice(1).map((k) => CORPS.find((x) => x.key === k)!.label.replace("Corps ", "")) : [];
  return (
    <button type="button" className="tb-card" onClick={onOpen}>
      <span className="tb-pic">
        <Photo c={c} />
        {p.number && c.photo && !p.photoPath && /\.png(\?|$)/i.test(c.photo) ? <em>{p.number}</em> : null}
      </span>
      <span className="tb-body">
        <span className="tb-name">
          <Names name={c.name} />
        </span>
        <span className="tb-role">{[c.role, ...others.map((o) => `aussi ${o}`)].filter(Boolean).join(", ")}</span>
        <span className="tb-tags">
          {talent ? (
            <i data-star>
              <Star size={12} aria-hidden /> Talent
            </i>
          ) : p.rising ? (
            <i data-rising>
              <Star size={12} aria-hidden /> Potentiel étoile
            </i>
          ) : c.kind === "membre" && p.chosen === false ? (
            <i>En progression</i>
          ) : null}
          {p.top ? <i data-top>À voir en premier</i> : null}
          {reasons.map((r) => (
            <i key={r}>{r}</i>
          ))}
          {p.minor ? <i data-warn>Moins de 18 ans</i> : null}
        </span>
        {c.stage ? (
          <span className="tb-stage" data-late={isLate(c, today) || undefined}>
            <b>{STAGE_LABEL[c.stage]}</b>
            {c.nextOn ? ` · ${c.nextStep || "suite"} le ${day(c.nextOn)}` : ""}
          </span>
        ) : profileGaps(p).length ? (
          <span className="tb-stage">Il manque : {profileGaps(p).join(", ")}</span>
        ) : (
          <span className="tb-stage">Fiche complète</span>
        )}
      </span>
    </button>
  );
}

function OpenForm({ link }: { link: string }) {
  return (
    <section className="tb-open">
      <div>
        <h2>Le formulaire pour tout le monde</h2>
        <p>Pour quelqu&apos;un qui n&apos;a pas encore de carte. Sa fiche arrive ici toute seule, et une tâche te le dit.</p>
      </div>
      <CopyButton text={link} label="Copier le lien" />
      <a className="admin-btn-ghost" href={link} target="_blank" rel="noreferrer">
        Le voir <ExternalLink size={14} aria-hidden />
      </a>
    </section>
  );
}
function CopyButton({ text, label }: { text: string | (() => Promise<string>); label: string }) {
  const [state, setState] = useState<"idle" | "ok" | "ko">("idle");
  return (
    <button
      type="button"
      className="admin-btn-ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(typeof text === "string" ? text : await text());
          setState("ok");
        } catch {
          setState("ko");
        }
        setTimeout(() => setState("idle"), 2500);
      }}
    >
      {state === "ok" ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {state === "ok" ? "Copié" : state === "ko" ? "Pas copié, réessaie" : label}
    </button>
  );
}

function Fiche({ c, today, site, groups, onClose, onCreated }: { c: TalentCard; today: string; site: string; groups: string[]; onClose: () => void; onCreated: (id: string) => void }) {
  const router = useRouter();
  const box = useRef<HTMLDialogElement>(null);
  const [edit, setEdit] = useState(!c.id && c.kind === "talent");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [text, setText] = useState("");
  const [nextOn, setNextOn] = useState(c.nextOn ?? "");
  const [nextStep, setNextStep] = useState(c.nextStep ?? "");
  const who = { kind: c.kind, id: c.id, coachId: c.coachId };
  const p = c.profile;
  const reasons = talentReasons(p);

  useEffect(() => {
    if (box.current && !box.current.open) box.current.showModal();
  }, []);
  const act = async (body: unknown, done: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await post(body);
      setMsg({ ok: true, text: done });
      router.refresh();
      return r as { id?: string; token?: string };
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" });
      return null;
    } finally {
      setBusy(false);
    }
  };
  const link = async () => {
    const t = c.formToken ?? (await post({ action: "link", ...who })).token;
    if (!c.formToken) router.refresh();
    return `${site}/talent/${t}`;
  };
  const facts: [string, string][] = [
    ["Licence", [p.licence ? LICENCES.find((l) => l.key === p.licence)!.label : "", p.licenceDetail].filter(Boolean).join(". ")],
    ["Carrière", p.played ? PLAYED.find((l) => l.key === p.played)!.label : ""],
    ["Position", p.position],
    ["Études", p.studies],
    ["Clubs", p.clubs],
    ["Grande expérience", p.expertise],
    ["Expérience avec des jeunes", [p.years !== null ? `${p.years} ans` : "", p.ages].filter(Boolean).join(", ")],
    ["Points forts", p.strengths],
    ["Aimerait faire", p.roles.join(", ")],
    ["Libre", p.free.join(", ")],
    ["Ville", [p.city, p.travels === true ? "se déplace" : p.travels === false ? "ne se déplace pas" : ""].filter(Boolean).join(", ")],
    ["Langues", p.languages],
    ["Antécédents", p.checkOk === true ? "accepte la vérification" : p.checkOk === false ? "refuse la vérification" : ""],
    ["Notes", c.notes ?? ""]
  ];
  const known = facts.filter(([, v]) => v);

  return (
    <dialog ref={box} className="tb-dlg" aria-label={c.name || "Nouveau talent"} onClose={onClose} onClick={(e) => e.target === box.current && !edit && !text && box.current?.close()}>
      <button type="button" className="tb-x" aria-label="Fermer" onClick={() => box.current?.close()}>
        <X size={20} aria-hidden />
      </button>
      {edit ? (
        <Editor
          c={c}
          groups={groups}
          busy={busy}
          onCancel={() => (c.id || c.kind === "membre" ? setEdit(false) : box.current?.close())}
          onSave={async (v) => {
            const r = await act({ action: "save", ...who, ...v }, "Fiche enregistrée.");
            if (!r) return;
            setEdit(false);
            if (!c.id && c.kind === "talent" && r.id) onCreated(r.id);
          }}
        />
      ) : (
        <>
          <div className="tb-top">
            <span className="tb-pic">
              <Photo c={c} />
              {c.id || c.coachId ? (
                <label className="tb-cam">
                  <Camera size={16} aria-hidden /> {c.photo ? "Changer" : "Photo"}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={busy}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (!f) return;
                      const image = await shrinkImage(f).catch((x: Error) => (setMsg({ ok: false, text: x.message }), null));
                      if (image) await act({ action: "photo", ...who, image }, "Photo ajoutée.");
                    }}
                  />
                </label>
              ) : null}
            </span>
            <div>
              <h2>
                <Names name={c.name} />
              </h2>
              <p>{[c.role, ...(c.kind === "membre" ? p.corps.map((k) => CORPS.find((x) => x.key === k)!.label) : [])].join(", ")}</p>
              <p className="tb-tags">
                {isTalent(p) ? (
                  <i data-star>
                    <Star size={12} aria-hidden /> Talent
                  </i>
                ) : p.rising ? (
                  <i data-rising>
                    <Star size={12} aria-hidden /> Potentiel étoile
                  </i>
                ) : c.kind === "membre" && p.chosen === false ? (
                  <i>En progression</i>
                ) : null}
                {p.top ? <i data-top>À voir en premier</i> : null}
                {reasons.map((r) => (
                  <i key={r}>{r}</i>
                ))}
              </p>
              <p className="tb-contact">
                {c.phone ? <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>{c.phone}</a> : null}
                {c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : null}
                {p.instagram ? (
                  <a href={`https://www.instagram.com/${p.instagram}/`} target="_blank" rel="noreferrer">
                    @{p.instagram}
                  </a>
                ) : null}
                {p.link ? (
                  <a href={p.link} target="_blank" rel="noreferrer">
                    Sa page <ExternalLink size={12} aria-hidden />
                  </a>
                ) : null}
              </p>
              {p.minor ? <p className="tb-warn">Moins de 18 ans : passe par ses parents et son club, jamais directement par elle.</p> : null}
            </div>
          </div>

          {msg ? (
            <p role="status" className={msg.ok ? "tb-ok" : "tb-warn"}>
              {msg.text}
            </p>
          ) : null}

          {c.stage && c.id ? (
            <section>
              <h3>Où j&apos;en suis</h3>
              <div className="tb-steps" role="group" aria-label="Étape">
                {STAGES.map((s) => (
                  <button key={s} type="button" aria-pressed={c.stage === s} disabled={busy} onClick={() => c.stage !== s && void act({ action: "stage", id: c.id, stage: s }, `Passée à « ${STAGE_LABEL[s]} ».`)}>
                    {STAGE_LABEL[s]}
                  </button>
                ))}
              </div>
              <p className="tb-hint">{STAGE_HINT[c.stage]}</p>
              <form
                className="tb-follow"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await act({ action: "follow", id: c.id, text: text || null, nextOn: nextOn || null, nextStep: nextStep || null }, "Noté.")) setText("");
                }}
              >
                <label data-wide>
                  Quoi de neuf ?
                  <textarea className="admin-input" rows={2} maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex. : je lui ai écrit sur Instagram" />
                </label>
                <label>
                  Prochaine étape
                  <input className="admin-input" maxLength={200} value={nextStep} onChange={(e) => setNextStep(e.target.value)} placeholder="Ex. : la rappeler" />
                </label>
                <label>
                  Quand
                  <input className="admin-input" type="date" value={nextOn} onChange={(e) => setNextOn(e.target.value)} />
                </label>
                <button type="submit" className="admin-btn-primary" disabled={busy || (!text.trim() && nextOn === (c.nextOn ?? "") && nextStep === (c.nextStep ?? ""))}>
                  Noter
                </button>
              </form>
              {c.log.length ? (
                <ul className="tb-log">
                  {c.log.map((n) => (
                    <li key={n.id}>
                      <small>
                        {n.on ? day(n.on) : ""}, {n.by}
                      </small>
                      {n.text}
                    </li>
                  ))}
                </ul>
              ) : null}
              {c.since ? <p className="tb-hint">À cette étape depuis le {day(c.since)}{isLate(c, today) ? ". C'est le moment de la relancer." : "."}</p> : null}
            </section>
          ) : null}

          <section>
            <h3>Sa fiche</h3>
            {known.length ? (
              <dl>
                {known.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="tb-hint">Rien d&apos;écrit encore. Envoie-lui le formulaire, ou remplis sa fiche toi-même.</p>
            )}
            <div className="tb-acts">
              <button type="button" className="admin-btn-ghost" onClick={() => setEdit(true)}>
                Modifier la fiche
              </button>
              {p.minor ? null : <CopyButton label="Copier le message et son lien" text={async () => talentMessage(c, await link())} />}
              <CopyButton label="Copier son lien seulement" text={link} />
              {c.stage === "refuse" ? (
                <button type="button" className="admin-btn-ghost" disabled={busy} onClick={async () => window.confirm(`Effacer pour toujours la fiche de ${c.name} ?`) && (await act({ action: "erase", id: c.id }, "Effacée.")) && box.current?.close()}>
                  Effacer sa fiche
                </button>
              ) : null}
            </div>
            <p className="tb-hint">{c.filledOn ? `Formulaire rempli le ${day(c.filledOn)}.` : "Formulaire pas encore rempli."} Rien ne part tout seul : tu colles le message toi-même.</p>
          </section>
        </>
      )}
    </dialog>
  );
}

function Editor({ c, groups, busy, onSave, onCancel }: { c: TalentCard; groups: string[]; busy: boolean; onSave: (v: { name: string; role: string; email: string | null; phone: string | null; notes: string | null; profile: TalentProfile }) => void; onCancel: () => void }) {
  const [v, setV] = useState({ name: c.name, role: c.role, email: c.email ?? "", phone: c.phone ?? "", notes: c.notes ?? "" });
  const [p, setP] = useState(c.profile);
  const set = (x: Partial<TalentProfile>) => setP((o) => ({ ...o, ...x }));
  const line = (k: "studies" | "licenceDetail" | "ages" | "city" | "languages" | "instagram" | "link" | "position" | "photoUrl", label: string, placeholder = "") => (
    <label>
      {label}
      <input className="admin-input" maxLength={500} placeholder={placeholder} value={p[k]} onChange={(e) => set({ [k]: e.target.value })} />
    </label>
  );
  const area = (k: "clubs" | "expertise" | "strengths", label: string) => (
    <label data-wide>
      {label}
      <textarea className="admin-input" rows={2} maxLength={600} value={p[k]} onChange={(e) => set({ [k]: e.target.value })} />
    </label>
  );
  const pick = <T extends string>(label: string, value: T | null, options: { key: T; label: string }[], on: (x: T | null) => void) => (
    <label>
      {label}
      <select className="admin-input" value={value ?? ""} onChange={(e) => on((e.target.value || null) as T | null)}>
        <option value="">Pas encore su</option>
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <form
      className="tb-edit"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ ...v, email: v.email || null, phone: v.phone || null, notes: v.notes || null, profile: p });
      }}
    >
      <h2>{c.id || c.kind === "membre" ? `Modifier ${c.name}` : "Ajouter un talent"}</h2>
      <label>
        Prénom et nom
        <input className="admin-input" required maxLength={120} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      </label>
      <label>
        Rôle
        <input className="admin-input" maxLength={160} value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })} placeholder="Ex. : animatrice de camp" />
      </label>
      <label>
        Téléphone
        <input className="admin-input" type="tel" maxLength={40} value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} />
      </label>
      <label>
        Courriel
        <input className="admin-input" type="email" maxLength={160} value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
      </label>
      {c.kind === "membre" ? (
        <fieldset data-wide>
          <legend>Ses corps (le premier touché range sa carte)</legend>
          <div className="tb-steps">
            {CORPS.map((k) => (
              <button key={k.key} type="button" aria-pressed={p.corps.includes(k.key)} onClick={() => set({ corps: p.corps.includes(k.key) ? p.corps.filter((x) => x !== k.key) : [...p.corps, k.key] })}>
                {k.label.replace("Corps ", "").replace(/^./, (x) => x.toUpperCase())}
                {p.corps[0] === k.key && p.corps.length > 1 ? " (1er)" : ""}
              </button>
            ))}
          </div>
        </fieldset>
      ) : (
        <label data-wide>
          Groupe
          <input className="admin-input" list="tb-groups" maxLength={80} value={p.group} onChange={(e) => set({ group: e.target.value })} placeholder="Ex. : Roses de Montréal" />
          <datalist id="tb-groups">
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </label>
      )}
      <label data-wide>
        Est-ce un talent ?
        <select className="admin-input" value={p.rising ? "etoile" : p.chosen === null ? "" : String(p.chosen)} onChange={(e) => set({ chosen: e.target.value === "" ? null : e.target.value === "true", rising: e.target.value === "etoile" })}>
          <option value="">Selon ma règle : licence C et plus, pro, ou grande expérience</option>
          <option value="true">Oui, c&apos;est un talent</option>
          <option value="etoile">Potentiel étoile : pas encore, mais je la vois le devenir</option>
          <option value="false">Pas encore, en progression</option>
        </select>
      </label>
      {c.kind === "talent" ? (
        <label data-wide className="tb-check">
          <input type="checkbox" checked={p.top} onChange={(e) => set({ top: e.target.checked })} /> À voir en premier
        </label>
      ) : null}
      {pick("Plus haute licence", p.licence, LICENCES, (licence) => set({ licence }))}
      {pick("Carrière", p.played, PLAYED, (played) => set({ played }))}
      {line("licenceDetail", "Autres diplômes de sport")}
      {line("studies", "Études")}
      {area("expertise", "Grande expérience dans un domaine")}
      {area("clubs", "Clubs")}
      {area("strengths", "Points forts")}
      <label>
        Années avec des jeunes
        <input className="admin-input" type="number" min={0} max={60} value={p.years ?? ""} onChange={(e) => set({ years: e.target.value === "" ? null : Number(e.target.value) })} />
      </label>
      {line("ages", "Âges")}
      {line("city", "Ville")}
      {line("languages", "Langues")}
      {line("instagram", "Instagram")}
      {line("link", "Lien vers sa page", "https://")}
      <label data-wide>
        Notes
        <textarea className="admin-input" rows={3} maxLength={2000} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
      </label>
      <div className="tb-acts" data-wide>
        <button type="submit" className="admin-btn-primary" disabled={busy}>
          {busy ? "Enregistrement…" : "Enregistrer"}
        </button>
        <button type="button" className="admin-btn-ghost" onClick={onCancel}>
          Annuler
        </button>
      </div>
    </form>
  );
}

const CSS = `
.admin-shell .tb { display: grid; gap: 22px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .tb :is(button, a, input, select, textarea) { font: inherit; }
.admin-shell .tb-bar { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
.admin-shell .tb-seg { display: inline-flex; padding: 3px; gap: 2px; border-radius: 12px; background: var(--adm-surface-3); }
.admin-shell .tb-seg button { min-height: 44px; padding: 0 18px; border: 0; border-radius: 9px; background: transparent; color: var(--adm-text-2); cursor: pointer; }
.admin-shell .tb-seg button[aria-pressed="true"] { background: var(--adm-surface); color: var(--adm-accent); font-weight: 600; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12); }
.admin-shell .tb-seg b { margin-left: 6px; font-weight: 500; color: var(--adm-text-3); }
.admin-shell .tb-q { flex: 1 1 200px; max-width: 320px; min-height: 44px; }
.admin-shell .tb-add { min-height: 44px; margin-left: auto; display: inline-flex; gap: 8px; align-items: center; }
.admin-shell .tb-stages { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); border: 1px solid var(--adm-line); border-radius: 12px; overflow: hidden; background: var(--adm-surface); }
.admin-shell .tb-stages button { display: grid; gap: 2px; padding: 12px 14px; border: 0; border-right: 1px solid var(--adm-line); background: transparent; color: var(--adm-text-2); font-size: 0.82rem; text-align: left; cursor: pointer; }
.admin-shell .tb-stages button:last-child { border-right: 0; }
.admin-shell .tb-stages b { font-size: 1.3rem; font-weight: 600; color: var(--adm-text); font-variant-numeric: tabular-nums; }
.admin-shell .tb-stages button[aria-pressed="true"] { background: var(--adm-accent-soft); color: var(--adm-accent); }
.admin-shell .tb-late { margin: 0; padding: 12px 16px; border-radius: 10px; background: var(--adm-warn-soft); color: var(--adm-text); }
.admin-shell .tb section { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .tb h2 { margin: 0; font-size: 1.2rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .tb h2 span { font-weight: 400; color: var(--adm-text-3); }
.admin-shell .tb-hint { margin: 0; font-size: 0.88rem; color: var(--adm-text-3); }
.admin-shell .tb-grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); }
.admin-shell .tb-card { display: grid; grid-template-rows: auto 1fr; padding: 0; border: 1px solid var(--adm-line); border-radius: 14px; background: var(--adm-surface); color: var(--adm-text); text-align: left; overflow: hidden; cursor: pointer; transition: border-color 160ms ease-out; }
.admin-shell .tb-card:hover { border-color: var(--adm-accent); }
.admin-shell .tb-pic { position: relative; display: block; aspect-ratio: 4 / 4.4; overflow: hidden; background: linear-gradient(180deg, #2a1640, #5b2a86); }
.admin-shell .tb-pic img { width: 100%; height: 100%; object-fit: cover; object-position: center top; display: block; }
.admin-shell .tb-pic img[data-cut] { padding: 12px 10px 0; object-fit: contain; object-position: center bottom; }
.admin-shell .tb-pic em { position: absolute; top: 10px; right: 14px; font-style: normal; font-size: 1.7rem; font-weight: 800; line-height: 1; color: #cbb3e6; }
.admin-shell .tb-none { display: grid; place-items: center; height: 100%; font-size: 2.6rem; font-weight: 300; color: #e6d9f5; }
.admin-shell .tb-body { display: grid; gap: 8px; align-content: start; padding: 14px; }
.admin-shell .tb-name { font-size: 1.05rem; line-height: 1.25; font-weight: 400; overflow-wrap: anywhere; }
.admin-shell .tb-name strong { font-weight: 700; }
.admin-shell .tb-role { font-size: 0.86rem; color: var(--adm-text-2); }
.admin-shell .tb-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.admin-shell .tb-tags i { display: inline-flex; gap: 4px; align-items: center; padding: 3px 8px; border-radius: 999px; background: var(--adm-surface-3); color: var(--adm-text-2); font-style: normal; font-size: 0.78rem; }
.admin-shell .tb-tags i[data-star] { background: var(--adm-accent-soft); color: var(--adm-accent); font-weight: 600; }
.admin-shell .tb-tags i[data-warn] { background: var(--adm-warn-soft); color: var(--adm-warn); }
.admin-shell .tb-tags i[data-rising] { background: var(--adm-warn-soft); color: var(--adm-warn); font-weight: 600; }
.admin-shell .tb-tags i[data-top] { background: var(--adm-good-soft); color: var(--adm-good); font-weight: 600; }
.admin-shell .tb-dlg .tb-check { display: flex; gap: 10px; align-items: center; min-height: 44px; }
.admin-shell .tb-check input { width: 20px; height: 20px; accent-color: var(--adm-accent); }
.admin-shell .tb-stage { margin-top: auto; padding-top: 8px; border-top: 1px solid var(--adm-line); font-size: 0.82rem; color: var(--adm-text-3); }
.admin-shell .tb-stage b { font-weight: 600; color: var(--adm-text); }
.admin-shell .tb-stage[data-late] { color: var(--adm-warn); }
.admin-shell .tb .tb-open { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; padding: 18px; border-radius: 14px; background: var(--adm-surface-2); }
.admin-shell .tb-open > div { flex: 1 1 280px; }
.admin-shell .tb-open p { margin: 4px 0 0; font-size: 0.9rem; color: var(--adm-text-2); }
.admin-shell .tb .admin-btn-ghost { min-height: 44px; display: inline-flex; gap: 8px; align-items: center; }
.admin-shell .tb-dlg { width: min(760px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); margin: auto; padding: 24px; border: 1px solid var(--adm-line); border-radius: 18px; background: var(--adm-surface); color: var(--adm-text); overflow-y: auto; overscroll-behavior: contain; }
.admin-shell .tb-dlg::backdrop { background: rgba(12, 6, 20, 0.6); }
.admin-shell .tb-dlg[open] { display: grid; gap: 22px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .tb-x { position: absolute; top: 12px; right: 12px; width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 999px; background: transparent; color: var(--adm-text-2); cursor: pointer; }
.admin-shell .tb-x:hover { background: var(--adm-surface-3); }
.admin-shell .tb-top { display: grid; gap: 20px; grid-template-columns: 170px minmax(0, 1fr); }
.admin-shell .tb-top .tb-pic { border-radius: 12px; align-self: start; }
.admin-shell .tb-top > div { display: grid; gap: 10px; align-content: start; padding-right: 36px; }
.admin-shell .tb-top h2 { font-size: 1.6rem; line-height: 1.15; font-weight: 400; }
.admin-shell .tb-top h2 strong { font-weight: 700; }
.admin-shell .tb-dlg p { margin: 0; }
.admin-shell .tb-contact { display: flex; flex-wrap: wrap; gap: 4px 16px; }
.admin-shell .tb-contact a { display: inline-flex; gap: 6px; align-items: center; color: var(--adm-accent); padding: 8px 0; }
.admin-shell .tb-cam { position: absolute; left: 8px; bottom: 8px; display: inline-flex; gap: 6px; align-items: center; min-height: 36px; padding: 0 12px; border-radius: 999px; background: rgba(20, 10, 32, 0.78); color: #ffffff; font-size: 0.82rem; cursor: pointer; }
.admin-shell .tb-cam input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.admin-shell .tb-cam:focus-within { outline: 2px solid var(--adm-accent); }
.admin-shell .tb-warn { color: var(--adm-warn); }
.admin-shell .tb-ok { color: var(--adm-good); }
.admin-shell .tb-dlg h3 { margin: 0; font-size: 1.02rem; font-weight: 600; }
.admin-shell .tb-steps { display: flex; flex-wrap: wrap; gap: 6px; }
.admin-shell .tb-steps button { min-height: 40px; padding: 0 14px; border: 1px solid var(--adm-border); border-radius: 999px; background: transparent; color: var(--adm-text-2); font-size: 0.88rem; cursor: pointer; }
.admin-shell .tb-steps button[aria-pressed="true"] { background: var(--adm-accent-soft); border-color: var(--adm-accent); color: var(--adm-accent); font-weight: 600; }
.admin-shell .tb-follow, .admin-shell .tb-edit { display: grid; gap: 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: end; }
.admin-shell .tb-follow { grid-template-columns: minmax(0, 1fr) 170px auto; }
.admin-shell .tb-dlg [data-wide], .admin-shell .tb-edit h2 { grid-column: 1 / -1; }
.admin-shell .tb-dlg label:not(.tb-cam) { display: grid; gap: 5px; font-size: 0.86rem; color: var(--adm-text-2); }
.admin-shell .tb-dlg fieldset { border: 0; padding: 0; margin: 0; }
.admin-shell .tb-dlg legend { padding: 0; margin-bottom: 6px; font-size: 0.86rem; color: var(--adm-text-2); }
.admin-shell .tb-dlg .admin-input { width: 100%; min-height: 44px; font-size: 1rem; }
.admin-shell .tb-log { list-style: none; margin: 0; padding: 0; }
.admin-shell .tb-log li { display: grid; gap: 2px; padding: 10px 0; border-top: 1px solid var(--adm-line); overflow-wrap: anywhere; }
.admin-shell .tb-log small { color: var(--adm-text-3); }
.admin-shell .tb-dlg dl { margin: 0; }
.admin-shell .tb-dlg dl div { display: grid; grid-template-columns: 170px minmax(0, 1fr); gap: 14px; padding: 10px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .tb-dlg dt { color: var(--adm-text-3); font-size: 0.9rem; }
.admin-shell .tb-dlg dd { margin: 0; line-height: 1.5; overflow-wrap: anywhere; white-space: pre-line; }
.admin-shell .tb-acts { display: flex; flex-wrap: wrap; gap: 10px; }
@media (max-width: 1100px) { .admin-shell .tb-stages { grid-template-columns: repeat(4, minmax(0, 1fr)); } .admin-shell .tb-stages button { border-bottom: 1px solid var(--adm-line); } }
@media (max-width: 640px) {
  .admin-shell .tb-seg { width: 100%; } .admin-shell .tb-seg button { flex: 1; padding: 0 8px; }
  .admin-shell .tb-q { max-width: none; flex-basis: 100%; } .admin-shell .tb-add { margin: 0; width: 100%; justify-content: center; }
  .admin-shell .tb-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .admin-shell .tb-body { padding: 10px; }
  .admin-shell .tb-stages { grid-template-columns: repeat(2, minmax(0, 1fr)); } .admin-shell .tb-stages button { grid-template-columns: 32px 1fr; align-items: center; }
  .admin-shell .tb-dlg { padding: 18px 16px; }
  .admin-shell .tb-top { grid-template-columns: 110px minmax(0, 1fr); gap: 14px; } .admin-shell .tb-top > div { padding-right: 20px; } .admin-shell .tb-top h2 { font-size: 1.3rem; }
  .admin-shell .tb-follow, .admin-shell .tb-edit { grid-template-columns: minmax(0, 1fr); }
  .admin-shell .tb-dlg dl div { grid-template-columns: minmax(0, 1fr); gap: 2px; }
}
`;
