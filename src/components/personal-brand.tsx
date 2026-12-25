"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";

import { BrandCopy } from "@/components/brand-copy";
import { Msg, useBoardAction } from "@/components/social-board";
import { fmtInt, networkLabel, type FollowerNetwork } from "@/lib/marketing-posts-core";
import { BIO_LIMIT, BRAND_NETWORKS, linesOf, type BrandSection, type BrandState } from "@/lib/personal-brand";

/** Gestes de Ma marque (Espace JP) : abonnés et vidéos à la main, comptes et objectifs, cahier de marque.
 *  Tout passe par /api/admin/reseaux/tableau avec le compte « perso » (ScopeProvider). */

/** « 16 000 » → 16000 ; vide → null ; autre chose → NaN (refusé). */
const toCount = (v: string): number | null => {
  const t = v.replace(/[\s\u00a0\u202f,]/g, "");
  return t === "" ? null : /^\d+$/.test(t) ? Number(t) : NaN;
};
const BAD = "Écris seulement des chiffres (ex. 16 000).";

export function FollowersForm({ today, current, hint }: { today: string; current: Partial<Record<FollowerNetwork, number | null>>; hint?: string }) {
  const { busy, msg, run } = useBoardAction();
  const [v, setV] = useState<Record<string, string>>({});
  const [day, setDay] = useState(today);
  const [bad, setBad] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const all = BRAND_NETWORKS.map((network) => ({ network, followers: toCount(v[network] ?? "") }));
        const wrong = all.some((x) => Number.isNaN(x.followers));
        setBad(wrong);
        const entries = all.filter((x) => x.followers !== null);
        if (wrong || !entries.length) return;
        if (await run({ action: "followers", day, entries }, () => "Abonnés notés.")) setV({});
      }}
    >
      <div className="pb-fields">
        {BRAND_NETWORKS.map((n) => (
          <label key={n}>
            {networkLabel(n)}
            <input className="sb-input" inputMode="numeric" value={v[n] ?? ""} placeholder={current[n] === null || current[n] === undefined ? "—" : fmtInt(current[n])} onChange={(e) => setV({ ...v, [n]: e.target.value })} />
          </label>
        ))}
        <label>
          Relevé du
          <input className="sb-input" type="date" max={today} value={day} required onChange={(e) => setDay(e.target.value)} />
        </label>
      </div>
      <div className="sb-row" style={{ marginTop: 10 }}>
        <button type="submit" className="sb-btn" disabled={busy || !BRAND_NETWORKS.some((n) => (v[n] ?? "").trim())}>
          Noter mes abonnés
        </button>
        {hint ? <span className="sb-muted">{hint}</span> : null}
      </div>
      {bad ? <Msg msg={{ tone: "bad", text: BAD }} /> : <Msg msg={msg} />}
    </form>
  );
}

const STATS = [
  ["views", "Vues"],
  ["likes", "J'aime"],
  ["comments", "Commentaires"],
  ["shares", "Partages"],
  ["saves", "Enregistrements"]
] as const;
type StatKey = (typeof STATS)[number][0] | "followers_gained";

export function PostAddForm({ today, videos }: { today: string; videos: { id: string; label: string; title: string }[] }) {
  const { busy, msg, run } = useBoardAction();
  const empty = { title: "", url: "", day: today, video: "" };
  const [f, setF] = useState(empty);
  const [nets, setNets] = useState<FollowerNetwork[]>(["tiktok"]);
  const [stats, setStats] = useState<Record<string, string>>({});
  const [bad, setBad] = useState<string | null>(null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const st = Object.fromEntries(STATS.map(([k]) => [k, toCount(stats[k] ?? "")]));
        if (nets.length === 1 && Object.values(st).some((x) => Number.isNaN(x))) return setBad(BAD);
        if (f.url.trim() && !/^https?:\/\/\S+$/i.test(f.url.trim())) return setBad("Le lien doit commencer par https://");
        if (!nets.length) return setBad("Choisis au moins un réseau.");
        setBad(null);
        const ok = await run(
          { action: "post-add", networks: nets, postedOn: f.day, title: f.title, url: f.url.trim() || null, planRowId: f.video || null, stats: nets.length === 1 ? st : null },
          () => "Vidéo ajoutée. Ses chiffres se changent dans Mes publications."
        );
        if (ok) {
          setF(empty);
          setStats({});
        }
      }}
    >
      <div className="sb-chips" role="group" aria-label="Réseaux" style={{ marginBottom: 10 }}>
        {BRAND_NETWORKS.map((n) => (
          <button key={n} type="button" className="sb-chip" aria-pressed={nets.includes(n)} aria-current={nets.includes(n) ? "true" : undefined} onClick={() => setNets(nets.includes(n) ? nets.filter((x) => x !== n) : [...nets, n])}>
            {networkLabel(n)}
          </button>
        ))}
      </div>
      <div className="pb-fields">
        {videos.length ? (
          <label className="pb-wide">
            Quelle vidéo ?
            <select className="sb-input" value={f.video} onChange={(e) => setF({ ...f, video: e.target.value, title: videos.find((x) => x.id === e.target.value)?.title ?? f.title })}>
              <option value="">Une autre vidéo</option>
              {videos.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="pb-wide">
          Titre
          <input className="sb-input" value={f.title} required minLength={2} maxLength={300} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </label>
        <label>
          Publiée le
          <input className="sb-input" type="date" max={today} value={f.day} required onChange={(e) => setF({ ...f, day: e.target.value })} />
        </label>
        <label>
          Lien (facultatif)
          <input className="sb-input" inputMode="url" value={f.url} placeholder="https://" onChange={(e) => setF({ ...f, url: e.target.value })} />
        </label>
        {nets.length === 1
          ? STATS.map(([k, l]) => (
              <label key={k}>
                {l}
                <input className="sb-input" inputMode="numeric" value={stats[k] ?? ""} placeholder="—" onChange={(e) => setStats({ ...stats, [k]: e.target.value })} />
              </label>
            ))
          : null}
      </div>
      <div className="sb-row" style={{ marginTop: 10 }}>
        <button type="submit" className="sb-btn" disabled={busy}>
          Ajouter la vidéo
        </button>
        {nets.length > 1 ? <span className="sb-muted">Sur plusieurs réseaux : les chiffres s&apos;entrent ensuite, réseau par réseau.</span> : null}
      </div>
      {bad ? <Msg msg={{ tone: "bad", text: bad }} /> : <Msg msg={msg} />}
    </form>
  );
}

/** Les chiffres d'une vidéo entrée à la main, réseau par réseau (page Mes publications). */
export function ManualStatsForm({ post }: { post: { id: number; network: string } & Record<StatKey, number | null> }) {
  const { busy, msg, run } = useBoardAction();
  const keys = [...STATS, ["followers_gained", "Abonnés gagnés"]] as [StatKey, string][];
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(keys.map(([k]) => [k, post[k] === null ? "" : String(post[k])])));
  const [bad, setBad] = useState(false);
  return (
    <form
      className="pb-manual"
      onSubmit={(e) => {
        e.preventDefault();
        const stats = Object.fromEntries(keys.map(([k]) => [k, toCount(v[k])]));
        const wrong = Object.values(stats).some((x) => Number.isNaN(x));
        setBad(wrong);
        if (!wrong) run({ action: "post-stats", postId: post.id, stats }, () => "Chiffres enregistrés.");
      }}
    >
      <p className="sb-day">Mettre à jour {networkLabel(post.network)}</p>
      <div className="pb-fields">
        {keys.map(([k, l]) => (
          <label key={k}>
            {l}
            <input className="sb-input" inputMode="numeric" value={v[k]} placeholder="—" onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </label>
        ))}
      </div>
      <div className="sb-row" style={{ marginTop: 10 }}>
        <button type="submit" className="sb-btn" disabled={busy}>
          Enregistrer
        </button>
        <button type="button" className="sb-btn" disabled={busy} onClick={() => window.confirm("Effacer cette publication de tes chiffres ? La vidéo reste sur le réseau.") && run({ action: "post-delete", postId: post.id }, () => "Effacée.")}>
          Effacer
        </button>
      </div>
      {bad ? <Msg msg={{ tone: "bad", text: BAD }} /> : <Msg msg={msg} />}
    </form>
  );
}

/** Mes comptes, mes objectifs et mon rythme. */
export function BrandSettings({ brand }: { brand: BrandState }) {
  const { busy, msg, run } = useBoardAction();
  const [handles, setHandles] = useState<Record<string, string>>(Object.fromEntries(BRAND_NETWORKS.map((n) => [n, brand.handles[n] ? `@${brand.handles[n]}` : ""])));
  const [goals, setGoals] = useState<Record<string, string>>(Object.fromEntries(BRAND_NETWORKS.map((n) => [n, brand.goals[n] ? fmtInt(brand.goals[n]) : ""])));
  const [goalDate, setGoalDate] = useState(brand.goalDate ?? "");
  const [perDay, setPerDay] = useState(brand.perDay);
  const [startOn, setStartOn] = useState(brand.startOn);
  const [bad, setBad] = useState(false);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const g = BRAND_NETWORKS.map((n) => [n, toCount(goals[n])] as const);
        const wrong = g.some(([, x]) => Number.isNaN(x));
        setBad(wrong);
        if (!wrong) run({ action: "brand", patch: { handles, goals: Object.fromEntries(g.filter(([, x]) => x)), goalDate: goalDate || null, perDay, startOn } }, () => "Enregistré.");
      }}
    >
      <div className="pb-accounts">
        {BRAND_NETWORKS.map((n) => (
          <div key={n} className="pb-account">
            <strong>{networkLabel(n)}</strong>
            <input className="sb-input" aria-label={`Nom du compte ${networkLabel(n)}`} value={handles[n]} placeholder="@ton_compte" autoCapitalize="none" spellCheck={false} onChange={(e) => setHandles({ ...handles, [n]: e.target.value })} />
            <input className="sb-input" aria-label={`Objectif d'abonnés ${networkLabel(n)}`} inputMode="numeric" value={goals[n]} placeholder="Objectif d'abonnés" onChange={(e) => setGoals({ ...goals, [n]: e.target.value })} />
          </div>
        ))}
      </div>
      <div className="pb-fields" style={{ marginTop: 12 }}>
        <label>
          Objectifs atteints d&apos;ici le
          <input className="sb-input" type="date" value={goalDate} onChange={(e) => setGoalDate(e.target.value)} />
        </label>
        <label>
          Vidéos par jour en ce moment
          <select className="sb-input" value={perDay} onChange={(e) => setPerDay(Number(e.target.value))}>
            {[1, 2, 3, 4].map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <label>
          À ce rythme depuis le
          <input className="sb-input" type="date" value={startOn} required onChange={(e) => setStartOn(e.target.value)} />
        </label>
      </div>
      <div className="sb-row" style={{ marginTop: 12 }}>
        <button type="submit" className="sb-btn" disabled={busy}>
          Enregistrer
        </button>
      </div>
      {bad ? <Msg msg={{ tone: "bad", text: BAD }} /> : <Msg msg={msg} />}
    </form>
  );
}

/** Une section du cahier : lisible, puis « Modifier ». */
export function BrandSectionCard({ section, value }: { section: BrandSection; value: string }) {
  const { busy, msg, run } = useBoardAction();
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(value);
  const lines = linesOf(value);
  return (
    <section className="sb-card" id={section.id}>
      <div className="sb-card-head">
        <h2>{section.label}</h2>
        {!edit ? (
          <button
            type="button"
            className="sb-btn"
            onClick={() => {
              setV(value);
              setEdit(true);
            }}
          >
            <Pencil size={14} strokeWidth={1.75} aria-hidden /> {value.trim() ? "Modifier" : "Écrire"}
          </button>
        ) : null}
      </div>
      {edit ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run({ action: "brand", patch: { sections: { [section.id]: v } } }, () => "Enregistré.")) setEdit(false);
          }}
        >
          <textarea className="sb-input pb-text" rows={Math.min(16, Math.max(4, v.split("\n").length + 2))} value={v} maxLength={6000} autoFocus aria-label={section.label} onChange={(e) => setV(e.target.value)} />
          <p className="sb-muted">{section.help}</p>
          <div className="sb-row" style={{ marginTop: 10 }}>
            <button type="submit" className="sb-btn sb-btn-primary" disabled={busy}>
              Enregistrer
            </button>
            <button type="button" className="sb-btn" disabled={busy} onClick={() => setEdit(false)}>
              Annuler
            </button>
          </div>
        </form>
      ) : !lines.length ? (
        <p className="sb-empty">{section.help}</p>
      ) : section.kind === "liste" ? (
        <ul className="pb-lines">
          {lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      ) : (
        <p className="pb-para">{value.trim()}</p>
      )}
      <Msg msg={msg} />
    </section>
  );
}

/** Ma bio : celle que je garde, sa longueur réseau par réseau, et les versions possibles. */
export function BioCard({ brand }: { brand: BrandState }) {
  const { busy, msg, run } = useBoardAction();
  const [bio, setBio] = useState(brand.bio);
  const [bios, setBios] = useState(brand.bios);
  const [edit, setEdit] = useState(false);
  const len = [...bio.trim()].length;
  const choose = (text: string) => run({ action: "brand", patch: { bio: text } }, () => (text ? "C'est ta bio." : "Bio enlevée.")).then((ok) => ok && setBio(text));
  return (
    <section className="sb-card sb-tone-accent" id="bio">
      <div className="sb-card-head">
        <h2>Ma bio</h2>
        {brand.bio ? <BrandCopy text={brand.bio} /> : <span className="sb-muted">Pas encore choisie</span>}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          choose(bio.trim());
        }}
      >
        <textarea className="sb-input pb-text" rows={3} value={bio} maxLength={400} aria-label="Ma bio" placeholder="Choisis une version plus bas, ou écris la tienne." onChange={(e) => setBio(e.target.value)} />
        <div className="sb-row" style={{ justifyContent: "space-between" }}>
          <span className="pb-limits">
            {(Object.entries(BIO_LIMIT) as [FollowerNetwork, number][]).map(([n, max]) => (
              <span key={n} data-over={len > max}>
                {networkLabel(n)} : {len} sur {max}
                {len > max ? " (trop long)" : ""}
              </span>
            ))}
          </span>
          <button type="submit" className="sb-btn sb-btn-primary" disabled={busy || bio.trim() === brand.bio}>
            Garder cette bio
          </button>
        </div>
      </form>
      <Msg msg={msg} />
      {edit ? (
        <form
          style={{ marginTop: 14 }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run({ action: "brand", patch: { bios } }, () => "Versions enregistrées.")) setEdit(false);
          }}
        >
          <textarea className="sb-input pb-text" rows={8} value={bios} maxLength={3000} aria-label="Versions de ma bio, une par ligne" onChange={(e) => setBios(e.target.value)} />
          <div className="sb-row">
            <button type="submit" className="sb-btn" disabled={busy}>
              Enregistrer les versions
            </button>
            <button type="button" className="sb-btn" onClick={() => setEdit(false)}>
              Annuler
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className="sb-day" style={{ marginTop: 14 }}>
            Versions possibles
          </p>
          <ul className="pb-bios">
            {linesOf(brand.bios).map((b) => (
              <li key={b}>
                <span>
                  {b}
                  <small>{[...b].length} caractères</small>
                </span>
                {b === brand.bio ? (
                  <span className="sb-status" data-tone="good">
                    Choisie
                  </span>
                ) : (
                  <button type="button" className="sb-btn" disabled={busy} onClick={() => choose(b)}>
                    Choisir
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button type="button" className="sb-btn" style={{ marginTop: 10 }} onClick={() => setEdit(true)}>
            Modifier les versions
          </button>
        </>
      )}
    </section>
  );
}
