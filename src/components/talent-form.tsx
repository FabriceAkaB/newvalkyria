"use client";

import { useState } from "react";

import { shrinkImage } from "@/lib/shrink-image";
import { EMPTY_PROFILE, LICENCES, PLAYED, SEASONS_FREE, WANTED_ROLES, type TalentProfile } from "@/lib/talents-core";

/** Le formulaire que JP envoie : ses formations, son parcours, ce qu'elle aimerait faire. Cinq minutes au téléphone. */
export function TalentForm({ token, name: known, member }: { token: string; name: string; member: boolean }) {
  const [p, setP] = useState<TalentProfile>(EMPTY_PROFILE);
  const [me, setMe] = useState({ name: known, email: "", phone: "" });
  const [photo, setPhoto] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [site, setSite] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [err, setErr] = useState<string | null>(null);
  const set = (x: Partial<TalentProfile>) => setP((v) => ({ ...v, ...x }));
  const toggle = (k: "roles" | "free", v: string) => set({ [k]: p[k].includes(v) ? p[k].filter((x) => x !== v) : [...p[k], v] });

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p.licence || !p.played) return setErr("Choisis ta licence et ton parcours de joueuse ou joueur : ce sont les deux questions avec une liste.");
    setState("sending");
    setErr(null);
    try {
      const res = await fetch(`/api/talent/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...me, profile: p, photo, consent, site }) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Ta fiche n'est pas partie : réessaie dans un moment.");
      setState("done");
      window.scrollTo({ top: 0 });
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Ta fiche n'est pas partie : réessaie dans un moment.");
      setState("idle");
    }
  };

  if (state === "done")
    return (
      <div className="tf">
        <style>{CSS}</style>
        <h1>Merci {me.name.split(" ")[0]} !</h1>
        <p>{member ? "Ta fiche est à jour." : "On a bien reçu ta fiche. JP la lit et te revient bientôt."}</p>
      </div>
    );
  const area = (k: "clubs" | "expertise" | "strengths", label: string, hint: string) => (
    <label>
      {label}
      <small>{hint}</small>
      <textarea rows={3} maxLength={600} value={p[k]} onChange={(e) => set({ [k]: e.target.value })} />
    </label>
  );
  const line = (k: "licenceDetail" | "studies" | "ages" | "city" | "languages" | "instagram" | "link", label: string, placeholder = "", type = "text") => (
    <label>
      {label}
      <input type={type} maxLength={k === "link" ? 500 : 160} placeholder={placeholder} value={p[k]} onChange={(e) => set({ [k]: e.target.value })} />
    </label>
  );
  const yesNo = (k: "travels" | "checkOk", label: string) => (
    <fieldset>
      <legend>{label}</legend>
      <div className="tf-chips">
        {[true, false].map((v) => (
          <button key={String(v)} type="button" aria-pressed={p[k] === v} onClick={() => set({ [k]: v })}>
            {v ? "Oui" : "Non"}
          </button>
        ))}
      </div>
    </fieldset>
  );
  const chips = (k: "roles" | "free", label: string, options: string[]) => (
    <fieldset>
      <legend>
        {label} <small>Tu peux en choisir plusieurs.</small>
      </legend>
      <div className="tf-chips">
        {options.map((v) => (
          <button key={v} type="button" aria-pressed={p[k].includes(v)} onClick={() => toggle(k, v)}>
            {v}
          </button>
        ))}
      </div>
    </fieldset>
  );
  return (
    <form className="tf" onSubmit={send}>
      <style>{CSS}</style>
      <h1>{member ? `Ta fiche, ${known.split(" ")[0]}` : "Travailler avec nos joueuses"}</h1>
      <p>
        New Valkyria est une école de soccer pour filles dans les Laurentides. {member ? "Dis-nous d'où tu viens et ce que tu aimes faire" : "Dis-nous qui tu es"} : ça prend 5 minutes.
      </p>

      <h2>Toi</h2>
      <div className="tf-two">
        <label>
          Prénom et nom
          <input required maxLength={120} autoComplete="name" value={me.name} onChange={(e) => setMe({ ...me, name: e.target.value })} />
        </label>
        <label>
          Téléphone
          <input required type="tel" maxLength={40} autoComplete="tel" value={me.phone} onChange={(e) => setMe({ ...me, phone: e.target.value })} />
        </label>
        <label>
          Courriel
          <input required type="email" maxLength={160} autoComplete="email" value={me.email} onChange={(e) => setMe({ ...me, email: e.target.value })} />
        </label>
        {line("city", "Ta ville")}
      </div>
      <label className="tf-photo">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="Ta photo" />
        ) : null}
        <span>{photo ? "Changer ma photo" : "Ajouter une photo de toi (facultatif)"}</span>
        <input
          type="file"
          accept="image/*"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setErr(null);
            await shrinkImage(f).then(setPhoto, (x: Error) => setErr(x.message));
          }}
        />
      </label>

      <h2>Tes formations</h2>
      <div className="tf-two">
        <label>
          Ta plus haute licence d&apos;entraîneur
          <select required value={p.licence ?? ""} onChange={(e) => set({ licence: (e.target.value || null) as TalentProfile["licence"] })}>
            <option value="">Choisis</option>
            {LICENCES.map((l) => (
              <option key={l.key} value={l.key}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        {line("licenceDetail", "Autres diplômes de sport", "Premiers soins, sport sécuritaire…")}
      </div>
      {line("studies", "Tes études", "Ex. : bac en éducation physique")}

      <h2>Ton parcours</h2>
      <div className="tf-two">
        <label>
          Ton plus haut niveau comme joueuse ou joueur
          <select required value={p.played ?? ""} onChange={(e) => set({ played: (e.target.value || null) as TalentProfile["played"] })}>
            <option value="">Choisis</option>
            {PLAYED.map((l) => (
              <option key={l.key} value={l.key}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Années d&apos;expérience avec des jeunes
          <input type="number" inputMode="numeric" min={0} max={60} value={p.years ?? ""} onChange={(e) => set({ years: e.target.value === "" ? null : Number(e.target.value) })} />
        </label>
      </div>
      {area("clubs", "Tes clubs", "Où tu as joué, où tu as coaché.")}
      {line("ages", "Les âges que tu connais le mieux", "Ex. : 6 à 10 ans")}
      {area("expertise", "As-tu une grande expérience dans un domaine précis ?", "Gardiennes, préparation physique, tout-petits, gestion d'un programme, vidéo… Laisse vide sinon.")}
      {area("strengths", "Qu'est-ce qui fait que les filles se souviennent de toi ?", "Tes points forts, dans tes mots.")}

      <h2>Avec nous</h2>
      {chips("roles", "Ce que tu aimerais faire", WANTED_ROLES)}
      {chips("free", "Quand tu es libre", SEASONS_FREE)}
      <div className="tf-two">
        {yesNo("travels", "Peux-tu te déplacer d'une ville à l'autre ?")}
        {yesNo("checkOk", "Acceptes-tu une vérification d'antécédents ?")}
        {line("languages", "Langues parlées")}
        {line("instagram", "Instagram", "@toi")}
      </div>
      {line("link", "Un lien vers ton CV ou une vidéo", "https://", "url")}

      <input className="tf-hide" tabIndex={-1} autoComplete="off" aria-hidden value={site} onChange={(e) => setSite(e.target.value)} />
      <label className="tf-ok">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>J&apos;accepte que New Valkyria garde ma fiche pour l&apos;embauche. Seule la direction la lit. Pour la faire effacer : info@newvalkyria.com.</span>
      </label>
      {err ? (
        <p role="alert" className="tf-err">
          {err}
        </p>
      ) : null}
      <button type="submit" className="tf-send" disabled={state === "sending" || !consent}>
        {state === "sending" ? "Envoi…" : "Envoyer ma fiche"}
      </button>
    </form>
  );
}

const CSS = `
.tf { background: #ffffff; border: 1px solid #e6e0ee; border-radius: 14px; padding: 28px 24px; display: grid; gap: 16px; color: #1d1730; }
.tf h1 { margin: 0; font-size: 1.6rem; line-height: 1.2; font-weight: 700; text-wrap: balance; }
.tf h2 { margin: 14px 0 0; font-size: 1.1rem; font-weight: 700; color: #5b2a86; }
.tf p { margin: 0; line-height: 1.55; color: #4a4359; }
.tf label, .tf legend { font-size: 0.95rem; font-weight: 600; }
.tf label { display: grid; gap: 6px; align-content: end; }
.tf small { font-weight: 400; color: #6b6478; }
.tf input:not([type="checkbox"], [type="file"]), .tf select, .tf textarea { width: 100%; min-height: 48px; padding: 11px 12px; border: 1px solid #b9b0c8; border-radius: 10px; background: #ffffff; color: #1d1730; font: inherit; font-size: 1rem; font-weight: 400; }
.tf :is(input, select, textarea, button):focus-visible { outline: 3px solid #b090c8; outline-offset: 1px; }
.tf-two { display: grid; gap: 16px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.tf fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
.tf legend { padding: 0; margin-bottom: 8px; }
.tf-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.tf-chips button { min-height: 44px; padding: 0 16px; border: 1px solid #b9b0c8; border-radius: 999px; background: #ffffff; color: #1d1730; font: inherit; font-size: 0.95rem; cursor: pointer; }
.tf-chips button[aria-pressed="true"] { background: #5b2a86; border-color: #5b2a86; color: #ffffff; }
.tf .tf-photo { position: relative; display: flex; align-items: center; gap: 14px; min-height: 56px; padding: 10px 14px; border: 1px dashed #b9b0c8; border-radius: 10px; color: #5b2a86; cursor: pointer; }
.tf-photo:focus-within { outline: 3px solid #b090c8; }
.tf-photo img { width: 64px; height: 80px; object-fit: cover; border-radius: 8px; }
.tf-photo input { position: absolute; opacity: 0; inset: 0; cursor: pointer; }
.tf .tf-ok { grid-template-columns: 24px 1fr; gap: 12px; align-items: start; font-weight: 400; line-height: 1.5; }
.tf-ok input { width: 22px; height: 22px; accent-color: #5b2a86; }
.tf .tf-hide { position: absolute; left: -9999px; }
.tf .tf-err { color: #a3123a; font-weight: 600; }
.tf-send { min-height: 52px; border: 0; border-radius: 12px; background: #5b2a86; color: #ffffff; font: inherit; font-size: 1.05rem; font-weight: 700; cursor: pointer; }
.tf-send:disabled { background: #cfc7da; color: #4a4359; cursor: default; }
@media (max-width: 560px) { .tf { padding: 22px 16px; } .tf-two { grid-template-columns: minmax(0, 1fr); } }
`;
