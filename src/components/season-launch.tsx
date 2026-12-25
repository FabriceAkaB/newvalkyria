"use client";

import { Archive, ArrowLeft, Check, ChevronDown, CircleAlert, ExternalLink, Plus, Rocket, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { JerseyPreview } from "@/components/jersey-preview";
import { SeasonCatchUp } from "@/components/season-catch-up";
import { INVEST_CHARGE_ID, withoutInvest } from "@/lib/ceo-invest";
import { dollars, STRIPE_PERCENT, VERDICT_LABEL, VERDICT_TONE } from "@/lib/launch-calculator";
import { activeDiscounts, CHARGE_EVERY, chargeForSeason, isPercent, practicesOf, DELIVERY_MODES, goalHead, productRow, launchMoney, MEDIA_DAY_MODES, mediaDaySplit, PRODUCT_FOR, SAMPLE_STATES, seatBar, SECTIONS, SPONSOR_PLACES, type ChargeLine, type ExperienceLine, type JerseyDesign, type LaunchData, type LaunchProduct, type MediaDay, type MoneyLine, type SectionKey } from "@/lib/season-launch";
import { BudgetChapter, BUDGET_CSS, ConceptsChapter, FinalPrograms, MarketingPlan, OfficerBar, PayTruthCard, PracticesToBuild, ProgramFacts } from "@/components/launch-budget";
import { ClientFamilies, ClientStatus, ClientVoices, CLIENTS_CSS } from "@/components/launch-clients";
import { FamilyPayments, GroupBoard, KeyDates, PayrollAccount, SalaryChapter, SALARY_CSS } from "@/components/launch-salary";
import { AdminAttentions, type AttentionsView } from "@/components/admin-attentions";
import { ChannelBoard, CHANNELS_CSS, EmployeeReferrals } from "@/components/launch-channels";
import { DASHBOARD_CSS, LaunchDashboard } from "@/components/launch-dashboard";
import { ExperienceChapter } from "@/components/launch-experience";
import { channelRows, programMargin } from "@/lib/launch-channels";
import type { Satisfaction } from "@/lib/launch-glance";
import { SponsorCare } from "@/components/sponsor-care";
import type { SponsorCareView } from "@/lib/sponsor-care-repo";
import { TeamChapter, TEAM_CSS } from "@/components/launch-team";
import { nextMoney, officerNote, practiceCount, salaryView } from "@/lib/launch-pilot";
import { splitPay } from "@/lib/season-cash";
import { SEASON_FILLS, type SeasonFill } from "@/lib/season-budget";
import { chapterOf, CHAPTER_GROUPS, chapterState, CHAPTERS, payTruth, type ChapterKey } from "@/lib/launch-budget";
import { LaunchOverview } from "@/components/launch-overview";
import { chooseBox, currentBox, launchOverview, simulateBoxes } from "@/lib/launch-overview";
import { LoyaltyBoxCard } from "@/components/loyalty-box-card";
import { SeasonCash } from "@/components/season-cash";
import { SeasonBets } from "@/components/season-bets";
import type { QuizFacts } from "@/lib/season-bets";
import { BoxSimulationTable, KitCost, SupplierChoices } from "@/components/season-launch-suppliers";
import { voiceProgress } from "@/lib/parent-irritants";
import { chooseSupplier, landed, optionById } from "@/lib/supplier-options";
import type { BoxConceptView } from "@/lib/sponsor-uniforms";
import type { LaunchView } from "@/lib/season-launch-repo";

/** Lancement de la prochaine saison : on construit section par section, chaque chiffre se recalcule tout de suite et
 *  s'enregistre tout seul ; JP valide, puis crée la saison en brouillon. Les programmes se changent dans leur fiche. */

const toCents = (s: string): number | null => {
  const t = s.replace(/[\s $]/g, "").replace(",", ".");
  return t === "" || !Number.isFinite(Number(t)) || Number(t) < 0 ? null : Math.round(Number(t) * 100);
};
const show = (c: number | null) => (c === null ? "" : String(c / 100).replace(".", ","));
const uid = () => Math.random().toString(36).slice(2, 10);
const dash = (c: number | null) => (c === null ? "—" : dollars(c));

function Money({ value, onChange, label, estimate }: { value: number | null; onChange: (c: number | null) => void; label: string; estimate?: boolean }) {
  const [text, setText] = useState(show(value));
  return (
    <label className="sl-f">
      <span>
        {label}
        {estimate && value !== null ? <em className="sl-est">estimation</em> : null}
      </span>
      <span className="sl-unit">
        <input className="admin-input" inputMode="decimal" value={text} placeholder="—" onChange={(e) => (setText(e.target.value), onChange(toCents(e.target.value)))} />$
      </span>
    </label>
  );
}
function Num({ value, onChange, label, suffix, placeholder }: { value: number | null; onChange: (n: number | null) => void; label: string; suffix?: string; placeholder?: string }) {
  const [text, setText] = useState(value === null ? "" : String(value).replace(".", ","));
  return (
    <label className="sl-f">
      <span>{label}</span>
      <span className="sl-unit">
        <input
          className="admin-input"
          inputMode="decimal"
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value.replace(",", "."));
            onChange(e.target.value.trim() === "" || !Number.isFinite(n) || n < 0 ? null : n);
          }}
        />
        {suffix}
      </span>
    </label>
  );
}
function Text({ value, onChange, label, type = "text", max = 120 }: { value: string; onChange: (s: string) => void; label: string; type?: string; max?: number }) {
  return (
    <label className="sl-f">
      <span>{label}</span>
      <input className="admin-input" type={type} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
function Pick<T extends string>({ value, options, onChange, label }: { value: T; options: { key: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <label className="sl-f">
      <span>{label}</span>
      <select className="admin-input" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Lines<T extends MoneyLine>({ lines, onChange, blank, extra, add, percent }: { percent?: (l: T) => boolean; lines: T[]; onChange: (l: T[]) => void; blank: () => T; extra?: (l: T, set: (p: Partial<T>) => void) => React.ReactNode; add: string }) {
  return (
    <div className="sl-lines">
      {lines.map((l) => {
        const set = (p: Partial<T>) => onChange(lines.map((x) => (x.id === l.id ? { ...x, ...p } : x)));
        return (
          <div key={l.id} className="sl-line">
            <Text label="Quoi" value={l.label} onChange={(label) => set({ label } as Partial<T>)} />
            {percent?.(l) ? (
              <Num key="pct" label="Pourcentage" suffix="%" value={l.cents === null ? null : l.cents / 100} onChange={(n) => set({ cents: n === null ? null : Math.round(n * 100), estimate: false } as Partial<T>)} />
            ) : (
              <Money key="cents" label="Montant" value={l.cents} estimate={l.estimate} onChange={(cents) => set({ cents, estimate: false } as Partial<T>)} />
            )}
            {extra?.(l, set)}
            <button type="button" className="sl-x" aria-label={`Retirer ${l.label}`} onClick={() => onChange(lines.filter((x) => x.id !== l.id))}>
              <Trash2 size={16} aria-hidden />
            </button>
            {l.note || l.url ? (
              <p className="sl-note">
                {l.note}{" "}
                {l.url ? (
                  <a href={l.url} target="_blank" rel="noreferrer">
                    Voir la page <ExternalLink size={12} aria-hidden />
                  </a>
                ) : null}
              </p>
            ) : null}
          </div>
        );
      })}
      <button type="button" className="admin-btn-ghost sl-add" onClick={() => onChange([...lines, blank()])}>
        <Plus size={16} aria-hidden /> {add}
      </button>
    </div>
  );
}

function Product({ p, order, cost, people, set, remove, choose }: { choose: (optionId: string) => void; p: LaunchProduct; order: number; cost: number | null; people: number; set: (x: Partial<LaunchProduct>) => void; remove: () => void }) {
  return (
    <details className="sl-prod">
      <summary>
        <span style={{ minWidth: 0 }}>
          <strong>{p.name || "Sans nom"}</strong>
          <small>
            {PRODUCT_FOR.find((f) => f.key === p.for)?.label} · {order} à commander{p.for === "vente" ? "" : ` pour ${people}`}
            {p.sample !== "aucun" ? ` · ${SAMPLE_STATES.find((s) => s.key === p.sample)?.label.toLowerCase()}` : ""}
          </small>
        </span>
        <span className="sl-amt">
          {p.unitCents === null ? <em>prix à trouver</em> : <>{dollars(p.unitCents)} <small>× {order}</small></>}
          <b>{dash(cost)}</b>
          {p.estimate && p.unitCents !== null ? <em className="sl-est">estimation</em> : null}
        </span>
        <ChevronDown size={16} aria-hidden />
      </summary>
      <div className="sl-grid">
        <Text label="Article" value={p.name} onChange={(name) => set({ name })} />
        <Pick label="Pour qui" value={p.for} options={PRODUCT_FOR} onChange={(v) => set({ for: v })} />
        {p.buy ? (
          <>
            <Money key={`a${p.buy.optionId}`} label="Prix d'achat d'un" value={p.buy.priceCents} estimate={p.estimate} onChange={(c) => p.buy && set({ buy: { ...p.buy, priceCents: c ?? 0 }, unitCents: landed({ ...p.buy, priceCents: c ?? 0 }).totalCents, estimate: false })} />
            <Money key={`t${p.buy.optionId}`} label="Transport d'un" value={p.buy.shipCents} onChange={(c) => p.buy && set({ buy: { ...p.buy, shipCents: c ?? 0 }, unitCents: landed({ ...p.buy, shipCents: c ?? 0 }).totalCents })} />
          </>
        ) : (
          <Money key={`u${p.supplier}`} label="Coût d'un, tout compris" value={p.unitCents} estimate={p.estimate} onChange={(unitCents) => set({ unitCents, estimate: false })} />
        )}
        <Num label="Quantité" value={p.qty} placeholder={`${order} (calculé)`} onChange={(n) => set({ qty: n === null ? null : Math.round(n) })} />
        {p.for === "vente" ? (
          <>
            <Money label="Prix de vente" value={p.sellCents} onChange={(sellCents) => set({ sellCents })} />
            <Num label="Joueuses qui en prendraient" suffix="%" value={Math.round(p.take * 100)} onChange={(n) => set({ take: Math.min(1, (n ?? 0) / 100) })} />
          </>
        ) : null}
        <Text label="Qualité, tissu" value={p.quality} onChange={(quality) => set({ quality })} />
        <Text label="Fournisseur" value={p.supplier} onChange={(supplier) => set({ supplier })} />
        <Text label="Lien (Alibaba…)" type="url" max={500} value={p.url} onChange={(url) => set({ url })} />
        <Pick label="Échantillon" value={p.sample} options={SAMPLE_STATES} onChange={(sample) => set({ sample })} />
        <Text label="Note" max={400} value={p.note} onChange={(note) => set({ note })} />
      </div>
      <SupplierChoices product={p} order={order} choose={choose} />
      <div className="sl-foot">
        {/^https?:\/\//i.test(p.url) ? (
          <a className="admin-btn-ghost sl-add" href={p.url} target="_blank" rel="noreferrer">
            Ouvrir la fiche du fournisseur <ExternalLink size={14} aria-hidden />
          </a>
        ) : null}
        <button type="button" className="admin-btn-ghost sl-add" onClick={remove}>
          <Trash2 size={16} aria-hidden /> Retirer
        </button>
      </div>
    </details>
  );
}

export function SeasonLaunch({ view, blocker, boxConcepts = [], christmasBoxUrl = null, quizFacts = null, files = null, voyage = null, bonus = null, attentions = null, satisfaction = null, sponsors = null }: { sponsors?: SponsorCareView | null; satisfaction?: Satisfaction | null; attentions?: AttentionsView | null; files?: React.ReactNode; voyage?: React.ReactNode; bonus?: React.ReactNode; christmasBoxUrl?: string | null; quizFacts?: QuizFacts | null; view: LaunchView; blocker: string | null; boxConcepts?: BoxConceptView[] }) {
  const router = useRouter();
  const [d, setD] = useState<LaunchData>(view.data);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<SectionKey | null>(null);
  const [glance, setGlance] = useState(true);
  const [part, setPart] = useState<"voix" | "statut" | "groupes" | "carte">("voix");
  const [chapter, setChapter] = useState<ChapterKey>("clients");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const version = useRef(view.updatedAt);
  const dirty = useRef(false);
  const saving = useRef(false);
  const latest = useRef(view.data);

  useEffect(() => {
    // Une lecture partie avant notre dernier enregistrement arrive en retard : elle ne ramène jamais l'ancien choix.
    if (saving.current || (version.current && view.updatedAt && Date.parse(view.updatedAt) < Date.parse(version.current))) return;
    version.current = view.updatedAt;
    // Une validation se fait au serveur : on la reprend sans écraser une saisie en cours.
    if (!dirty.current) setD(view.data);
  }, [view]);

  // Un lien « #rattrapage » ouvre sa section, « #rapport » son chapitre.
  useEffect(() => {
    const key = window.location.hash.slice(1);
    const c = CHAPTERS.find((x) => x.key === key);
    if (!c && !SECTIONS.some((s) => s.key === key)) return;
    const t = setTimeout(() => (setGlance(false), setChapter(c?.key ?? chapterOf(key as SectionKey)), setOpen((c?.sections[0] ?? key) as SectionKey)), 0);
    if (c) return () => clearTimeout(t);
    const s = setTimeout(() => document.getElementById(key)?.scrollIntoView(), 300);
    return () => (clearTimeout(t), clearTimeout(s));
  }, []);

  const post = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/admin/lancement-saison", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ season: view.season, ...body }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error ?? "Pas enregistré : réessaie dans un moment.");
    return json;
  };

  const save = async (data: LaunchData) => {
    if (saving.current) return false;
    saving.current = true;
    dirty.current = false;
    let ok = false;
    setState("saving");
    setErr(null);
    try {
      const saved = await post({ action: "save", data, expectedUpdatedAt: version.current });
      version.current = typeof saved.updatedAt === "string" ? saved.updatedAt : null;
      ok = true;
      setState("saved");
      router.refresh();
      return true;
    } catch (e) {
      dirty.current = true;
      setState("error");
      setErr(e instanceof Error ? e.message : "Erreur");
      return false;
    } finally {
      saving.current = false;
      // Un changement fait pendant l'enregistrement part à son tour.
      if (ok && dirty.current) setTimeout(() => void save(latest.current), 0);
    }
  };

  useEffect(() => {
    latest.current = d;
    if (!dirty.current) return;
    const t = setTimeout(() => void save(d), 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);

  const media = (p: Partial<MediaDay>) => up({ mediaDay: { ...d.mediaDay, ...p } });
  const up = (p: Partial<LaunchData>) => {
    dirty.current = true;
    setState("idle");
    setD((x) => ({ ...x, ...p }));
  };
  const jersey = (p: Partial<JerseyDesign>) => up({ jersey: { ...d.jersey, ...p } });

  // Changer de remplissage se voit tout de suite ; l'enregistrement suit derrière.
  const [picked, setPicked] = useState<SeasonFill | null>(null);
  const fill = picked ?? view.fill;
  const { totals, totalsDev } = view.fills[fill];
  const m = useMemo(() => launchMoney(totals, d, view.weeks, view.catchUp), [totals, view.weeks, view.catchUp, d]);
  const mDev = useMemo(() => (totalsDev ? launchMoney(totalsDev, d, view.weeks, view.catchUp) : null), [totalsDev, view.weeks, view.catchUp, d]);
  const done = view.gates.filter((g) => g.ok).length;
  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    setErr(null);
    try {
      if (dirty.current && !(await save(d))) return;
      await post(body);
      setConfirm("");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  };

  const live0 = view.projects.filter((p) => p.live);
  const go = (key: SectionKey) => {
    setGlance(false);
    setChapter(chapterOf(key));
    setOpen(key);
    setTimeout(() => document.getElementById(key)?.scrollIntoView({ behavior: "smooth" }), 60);
  };
  const toChapter = (key: ChapterKey) => {
    setGlance(false);
    setChapter(key);
    setOpen(CHAPTERS.find((c) => c.key === key)!.sections[0]);
    window.history.replaceState(null, "", `#${key}`);
    setTimeout(() => document.getElementById("chapitres")?.scrollIntoView({ behavior: "smooth" }), 60);
  };
  const points = useMemo(() => view.byFill.map((f) => ({ signups: f.signups, leftCents: f.leftCents })), [view.byFill]);
  const truth = useMemo(
    () => payTruth({ points, wantCents: view.money.jpSalaryCents, reserveCents: d.reserveCents, capacity: totals.lines.filter((l) => l.included).reduce((s, l) => s + l.capacity, 0), ...view.surveyed, missing: m.missing.length, unconfirmed: [...m.posts].sort((a, b) => b.cents - a.cents).slice(0, 3).filter((p) => p.cents > 0 && !d.deals[p.key]?.confirmedOn).length }),
    [points, totals, view, d, m]
  );
  const voices = view.clients ? voiceProgress(view.clients.voices.state, view.clients.voices.comments) : null;

  const auto = nextMoney(view.season, view.duo);
  const salary = salaryView(d, m, totals, view.season, view.next, view.today, view.catchUp, auto);
  const cash = (p: Partial<LaunchData["cash"]>) => up({ cash: { ...d.cash, ...p } });
  const fillPct = Math.round(SEASON_FILLS.find((f) => f.key === fill)!.rate * 100);
  const priced = live0.filter((p) => p.included && p.format === "program" && p.priceCents > 0);
  const usualPrice = priced.length ? Math.round(priced.reduce((x, p) => x + p.priceCents, 0) / priced.length) : 0;

  const margin = usualPrice ? programMargin(usualPrice, m.kitCents, STRIPE_PERCENT) : null;
  const channelInput = { priceCents: usualPrice, perSignupCents: margin, adsCents: (d.ads.adsCents ?? 0) + (d.ads.retargetCents ?? 0), contentCents: d.marketing.reduce((x, y) => x + (y.cents ?? 0), 0), referralCents: m.discountCents + (m.posts.find((p) => p.key === "fidelite")?.cents ?? 0), facts: view.channelFacts, ended: Boolean(d.endsOn && view.today > d.endsOn) };

  const goal = goalHead(m.head, d);
  const kitRows = d.products.map((p) => productRow(p, goal));
  const live = live0;
  const seats = live.filter((p) => (p.included || p.developing) && p.format !== "camp").reduce((s, p) => s + p.capacity, 0);
  const jerseys = m.products.find((r) => r.product.id === "chandail")?.order ?? 0;
  const sized = d.sizes.reduce((s, x) => s + x.qty, 0);
  const amount: Partial<Record<SectionKey, string>> = {
    clients: voices ? `${voices.settled} sur ${voices.problems} réglés` : undefined,
    coachs: dollars((m.posts.find((p) => p.key === "coachs")?.cents ?? 0) + (m.posts.find((p) => p.key === "equipe")?.cents ?? 0)),
    budget: dollars(m.costCents),
    salaire: salary ? `${dollars(salary.plan.safeMonthlyCents)} / mois` : undefined,
    projets: `${live.filter((p) => p.included).length} programmes`,
    trousse: `${m.kitMissing.length ? "dès " : ""}${dollars(m.kitCents)} par fille`,
    chandail: `${sized} sur ${jerseys} répartis`,
    livraison: DELIVERY_MODES.find((x) => x.key === d.delivery.mode)?.label,
    experience: dollars(m.posts.find((p) => p.key === "experience")?.cents ?? 0),
    acquisition: dollars((m.posts.find((p) => p.key === "pub")?.cents ?? 0) + m.discountCents),
    materiel: dollars(m.posts.find((p) => p.key === "materiel")?.cents ?? 0),
    charges: dollars(m.posts.find((p) => p.key === "charges")?.cents ?? 0),
    rattrapage: d.catchUp.count ? `−${dollars(m.catchUp.totalCents)}` : "pas compté",
    argent: dollars(m.leftCents)
  };

  const body: Record<SectionKey, React.ReactNode> = {
    clients: view.clients ? (
      <>
        <div className="lc-seg" role="group" aria-label="Partie du chapitre">
          {(
            [
              ["voix", "Ce qui les dérange"],
              ["statut", "Qui sera là"],
              ["groupes", "Les groupes"],
              ["carte", "Nos familles et la carte"]
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={part === k} onClick={() => setPart(k)}>
              {label}
            </button>
          ))}
        </div>
        {part === "voix" ? <ClientVoices clients={view.clients} onChange={() => router.refresh()} /> : null}
        {part === "statut" ? <ClientStatus status={view.clients.status} busy={busy} onNote={(project, g, bucket) => act({ action: "girl", project, girl: { key: g.key, name: `${g.first} ${g.last}`.trim(), familyKey: g.familyKey }, bucket })} /> : null}
        {part === "groupes" && view.clients.status[0] ? <GroupBoard girls={view.clients.status[0].girls} plan={d.groups} onChange={(groups) => up({ groups })} Num={Num} /> : null}
        {part === "carte" ? <ClientFamilies families={view.clients.families} /> : null}
      </>
    ) : (
      <p className="sl-warn">Les clients ne se lisent pas pour l&apos;instant. Recharge la page.</p>
    ),
    coachs: (
      <TeamChapter plan={d.team} coaches={m.head.coaches} hourlyCents={totals.coachHourlyCents ?? 0} projects={live} onChange={(team) => up({ team })} practices={practicesOf(totals)} account={<PayrollAccount v={salary} cash={d.cash} onCash={cash} Money={Money} Num={Num} />} bonus={bonus} extra={
        <>
          <h3 className="sl-h3">Commission quand un employé amène une fille</h3>
          <EmployeeReferrals plan={d.channels} names={[...new Set(live.flatMap((p) => p.coaches))]} priceCents={usualPrice} perSignupCents={margin} onChange={(channels) => up({ channels })} Money={Money} Num={Num} Text={Text} />
          {attentions ? (
            <>
              <h3 className="sl-h3" id="attentions">Petites attentions : le budget des responsables de terrain</h3>
              <AdminAttentions view={attentions} season={view.season} />
            </>
          ) : null}
        </>
      } Money={Money} Num={Num} Text={Text} />
    ),
    vecu: view.experience ? <ExperienceChapter list={view.experience} season={view.season} /> : <p className="sl-warn">L&apos;expérience client ne se lit pas pour l&apos;instant. Recharge la page.</p>,
    salaire: (
      <SalaryChapter
        v={salary}
        cash={d.cash}
        yearCents={d.yearSalaryCents}
        reserveCents={d.reserveCents}
        periods={view.periods}
        next={view.next}
        auto={auto ? view.duo!.season : null}
        bank={view.catchUp?.bank ?? null}
        fillPct={fillPct}
        onCash={cash}
        onYear={(yearSalaryCents) => up({ yearSalaryCents })}
        onReserve={(reserveCents) => up({ reserveCents })}
        onCatchUp={() => go("rattrapage")}
        Money={Money}
        Num={Num}
      />
    ),
    voyage: (
      <>
        <h3 className="sl-h3">Prendre soin de nos commanditaires</h3>
        {sponsors ? <SponsorCare view={sponsors} /> : <p className="sl-warn">Les commanditaires ne se lisent pas pour l&apos;instant. Recharge la page.</p>}
        <h3 className="sl-h3">Voyage et financement</h3>
        {voyage ?? <p className="mda-muted">Aucun voyage prévu pour cette saison.</p>}
      </>
    ),
    budget: (
      <BudgetChapter
        m={m}
        d={d}
        projects={live}
        today={view.today}
        busy={busy}
        onDeal={(key, p) => up({ deals: { ...d.deals, [key]: { ...(d.deals[key] ?? { capCents: null, confirmedOn: null, note: "" }), ...p } } })}
        onField={(id, cents) => act({ action: "field", id, cents })}
        go={go}
        Money={Money}
      />
    ),
    projets: (
      <>
        <div className="sl-grid">
          <Text label="Ouverture des inscriptions" type="date" value={d.opensOn ?? ""} onChange={(v) => up({ opensOn: v || null })} />
          <Text label="Début de la saison" type="date" value={d.startsOn ?? ""} onChange={(v) => up({ startsOn: v || null })} />
          <Text label="Fin de la saison" type="date" value={d.endsOn ?? ""} onChange={(v) => up({ endsOn: v || null })} />
          <Num label="Coachs dans la saison" value={d.coaches} onChange={(n) => up({ coaches: Math.round(n ?? 0) })} />
          <Num label="Part de nouvelles joueuses" suffix="%" value={Math.round(d.newShare * 100)} onChange={(n) => up({ newShare: Math.min(1, (n ?? 0) / 100) })} />
        </div>
        <PracticesToBuild
          c={practiceCount(live.filter((p) => p.included).map((p) => ({ id: p.id, name: p.name, camp: p.format === "camp", sessions: p.sessions, dated: p.dated })), { shared: d.sharedPractices, ready: view.practicesReady, today: view.today, startsOn: d.startsOn })}
          shared={d.sharedPractices}
          onShared={(sharedPractices) => up({ sharedPractices })}
        />
        <p className="sl-legend">
          <i data-k="sure" /> déjà sûres (sondages) <i data-k="probable" /> peut-être <i data-k="free" /> places libres
        </p>
        <ul className="sl-projects">
          {[...view.projects].sort((a, b) => Number(b.included) - Number(a.included) || Number(b.live) - Number(a.live)).map((p) => {
            const b = seatBar(p.capacity, p.sure, p.probable);
            const pct = (n: number) => `${p.capacity ? (n / p.capacity) * 100 : 0}%`;
            return (
              <li key={p.id} data-off={(!p.included && !p.developing) || undefined}>
                <div className="sl-ph">
                  <div style={{ minWidth: 0 }}>
                    <Link href={`/admin/lancement/projet?scenario=${p.id}`}>{p.name}</Link>
                    <small>{[p.location || "Lieu à choisir", p.when, p.coaches.length ? p.coaches.join(", ") : "Coachs à choisir"].filter(Boolean).join(" · ")}</small>
                  </div>
                  <div className="sl-amt">
                    <b>{p.priceCents ? `${dollars(p.priceCents)}${p.format === "camp" ? " / sem." : ""}` : "Prix à fixer"}</b>
                    {p.developing ? <span className="mda-pill">En développement</span> : null}
                    <span className="mda-pill" data-tone={VERDICT_TONE[p.verdict]}>{VERDICT_LABEL[p.verdict]}</span>
                  </div>
                </div>
                {p.capacity > 0 ? (
                  <>
                    <div className="sl-bar" role="img" aria-label={`${b.sure} sûres, ${b.probable} peut-être, ${b.free} libres sur ${p.capacity}`}>
                      <span data-k="sure" style={{ width: pct(b.sure) }} />
                      <span data-k="probable" style={{ width: pct(b.probable) }} />
                    </div>
                    <small>
                      {b.sure} sûres, {b.probable} peut-être, {b.free} places libres sur {p.capacity}
                      {b.over ? `, et ${b.over} de trop` : ""}
                    </small>
                  </>
                ) : null}
                <ProgramFacts p={p} />
                <div className="sl-ph" style={{ marginTop: 8 }}>
                  <select className="admin-input sl-dem" aria-label={`Demande des sondages pour ${p.name}`} value={d.demand[p.id] ?? p.demandKey ?? ""} onChange={(e) => up({ demand: { ...d.demand, [p.id]: e.target.value } })}>
                    <option value="">Sondage : pas relié</option>
                    {view.demandOptions.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  {p.live ? (
                    <button type="button" className="admin-btn-ghost sl-add" disabled={busy} onClick={() => act({ action: "developing", id: p.id, on: !p.developing })}>
                      {p.developing ? "C'est sûr : compter dans la saison" : "Pas encore sûr : en développement"}
                    </button>
                  ) : null}
                  {!p.live ? <small>Mis de côté</small> : p.gaps.length ? <small className="sl-warn">Manque : {p.gaps.join(", ")}</small> : <small className="sl-ok">Complet</small>}
                </div>
              </li>
            );
          })}
        </ul>
        <h3 className="sl-h3">Comment les familles paient</h3>
        <FamilyPayments cash={d.cash} opensOn={d.opensOn} startsOn={d.startsOn} priceCents={usualPrice} feesCents={m.planFeeCents} payments={m.planPayments} actualShare={view.planShare} onCash={cash} Money={Money} Num={Num} />
        <h3 className="sl-h3">Dates clés et rencontres</h3>
        <KeyDates list={d.milestones} today={view.today} onChange={(milestones) => up({ milestones })} Text={Text} />
        <div className="sl-foot">
          <Link className="admin-btn-ghost sl-add" href={`/admin/lancement/simulation?saison=${encodeURIComponent(view.season)}`}>
            <Plus size={16} aria-hidden /> Ajouter un programme
          </Link>
          <Link className="admin-btn-ghost sl-add" href={`/admin/lancement/saisons?saison=${encodeURIComponent(view.season)}#sp-settings`}>
            Remplissage, salaire, programmes comptés
          </Link>
        </div>
      </>
    ),
    trousse: (
      <>
        <div className="sl-grid">
          <Num label="Objectif de joueuses" value={d.goalPlayers} placeholder={`${m.head.players} (inscriptions prévues)`} onChange={(n) => up({ goalPlayers: n ? Math.round(n) : null })} />
        </div>
        {goal.players > seats ? (
          <p className="sl-warn">
            Tes programmes ont {seats} places : il en manque {goal.players - seats} pour {goal.players} joueuses. Le résultat de la saison compte {m.head.players} inscriptions.
          </p>
        ) : null}
        <KitCost products={d.products} deliveryCents={d.delivery.mode === "pratique" ? 0 : d.delivery.perBoxCents} girls={goal.players} rows={kitRows} />
        {kitRows.map((r) => (
          <Product key={r.product.id} p={r.product} order={r.order} cost={r.costCents} people={r.people} set={(x) => up({ products: d.products.map((y) => (y.id === r.product.id ? { ...y, ...x } : y)) })} remove={() => up({ products: d.products.filter((y) => y.id !== r.product.id) })} choose={(id) => { const x = optionById(id); if (x) up({ products: chooseSupplier(d.products, r.product.id, x, r.order), ...(x.postCents && d.delivery.mode === "postes" ? { delivery: { ...d.delivery, perBoxCents: x.postCents, estimate: true } } : {}) }); }} />
        ))}
        <button type="button" className="admin-btn-ghost sl-add" onClick={() => up({ products: [...d.products, { id: uid(), name: "", for: "joueuse", unitCents: null, estimate: false, qty: null, sellCents: null, take: 0, quality: "", supplier: "", url: "", sample: "aucun", note: "" }] })}>
          <Plus size={16} aria-hidden /> Ajouter un article
        </button>
      </>
    ),
    chandail: (
      <>
        <JerseyPreview design={d.jersey} />
        <div className="sl-grid">
          {(
            [
              ["body", "Tissu"],
              ["accent", "Accent"],
              ["ink", "Nom et numéro"],
              ["shorts", "Short"],
              ["socks", "Bas"]
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="sl-f">
              <span>{label}</span>
              <input type="color" className="sl-color" value={d.jersey[k]} onChange={(e) => jersey({ [k]: e.target.value })} />
            </label>
          ))}
          <Pick label="Motif" value={d.jersey.pattern} options={[{ key: "uni", label: "Uni" }, { key: "cotes", label: "Bandes de côté" }, { key: "pointes", label: "Pointes" }]} onChange={(pattern) => jersey({ pattern })} />
          <Pick label="Police du nom et du numéro" value={d.jersey.font} options={[{ key: "oswald", label: "Oswald (celle du site)" }, { key: "rune", label: "Valkyria Rune" }, { key: "inter", label: "Inter, simple" }, { key: "bloc", label: "Bloc, très gras" }]} onChange={(font) => jersey({ font })} />
          <Text label="Nom (essai)" max={16} value={d.jersey.name} onChange={(name) => jersey({ name })} />
          <Text label="Numéro (essai)" max={2} value={d.jersey.number} onChange={(number) => jersey({ number: number.replace(/\D/g, "") })} />
          {SPONSOR_PLACES.map(({ slot, label }, i) => (
            <Text key={slot} label={label} max={30} value={d.jersey.sponsors[i] ?? ""} onChange={(v) => jersey({ sponsors: SPONSOR_PLACES.map((_, k) => (k === i ? v : (d.jersey.sponsors[k] ?? ""))) })} />
          ))}
        </div>
        <h3 className="sl-h3">Combien de chaque taille</h3>
        <div className="sl-grid sl-sizes">
          {d.sizes.map((s, i) => (
            <Num key={s.size} label={s.size} value={s.qty || null} placeholder="0" onChange={(n) => up({ sizes: d.sizes.map((x, k) => (k === i ? { ...x, qty: Math.round(n ?? 0) } : x)) })} />
          ))}
        </div>
        <p className={sized >= jerseys && jerseys > 0 ? "sl-ok" : "sl-warn"}>
          {sized} répartis sur {jerseys} à commander (10 % de plus que les joueuses).
        </p>
        <h3 className="sl-h3">Impression et montage chez nous</h3>
        <div className="sl-grid">
          <Num label="Minutes par boîte" value={d.workshop.minutes} onChange={(n) => up({ workshop: { ...d.workshop, minutes: n ?? 0 } })} />
          <Num label="Personnes en même temps" value={d.workshop.people} onChange={(n) => up({ workshop: { ...d.workshop, people: Math.max(1, Math.round(n ?? 1)) } })} />
          <Money label="Payé à l'heure, par personne" value={d.workshop.hourlyCents} onChange={(c) => up({ workshop: { ...d.workshop, hourlyCents: c ?? 0 } })} />
        </div>
        <p className="mda-muted" style={{ margin: 0 }}>
          {m.head.players} boîtes : {(m.workshopHours / Math.max(1, d.workshop.people)).toFixed(1).replace(".", ",")} h de travail à {d.workshop.people}, soit {m.workshopDays} journée{m.workshopDays > 1 ? "s" : ""} de 6 h.
        </p>
      </>
    ),
    livraison: (
      <>
        <BoxSimulationTable rows={simulateBoxes(totals, d, view.weeks, view.catchUp)} girls={m.head.players} current={currentBox(d)} choose={(id) => up(chooseBox(d, id, goal.players))} />
        {boxConcepts.map((c) => (
          <figure key={c.title} style={{ margin: 0 }}>
            <figcaption style={{ marginBottom: 8 }}>
              <strong>{c.title}</strong>
              <span className="mda-muted" style={{ display: "block" }}>{c.text}</span>
            </figcaption>
            <div style={{ display: "grid", gap: 10 }}>
              {c.images.map((src) => (
                <a key={src} href={src} target="_blank" rel="noreferrer" title="Ouvrir en grand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={c.title} loading="lazy" style={{ display: "block", width: "100%", height: "auto", borderRadius: 10, border: "1px solid var(--adm-line)" }} />
                </a>
              ))}
            </div>
          </figure>
        ))}
        <div className="sl-choice" role="radiogroup" aria-label="Façon de livrer">
          {DELIVERY_MODES.map((x) => (
            <button key={x.key} type="button" role="radio" aria-checked={d.delivery.mode === x.key} onClick={() => up({ delivery: x.key === "postes" && d.delivery.perBoxCents === null ? { mode: x.key, perBoxCents: 1706, estimate: true } : { ...d.delivery, mode: x.key } })}>
              <strong>{x.label}</strong>
              <small>{x.hint}</small>
            </button>
          ))}
        </div>
        {d.delivery.mode !== "pratique" ? (
          <div className="sl-grid">
            <Money key={d.delivery.mode} label="Coût d'une livraison" value={d.delivery.perBoxCents} estimate={d.delivery.estimate} onChange={(perBoxCents) => up({ delivery: { ...d.delivery, perBoxCents, estimate: false } })} />
          </div>
        ) : null}
        {d.delivery.mode === "postes" && d.delivery.estimate ? <p className="sl-note">17,06 $ : tarif d&apos;affaires de Postes Canada pour un colis régional jusqu&apos;à 1,36 kg (grille de juin 2025, à revérifier avant de décider).</p> : null}
        <p className="mda-muted" style={{ margin: 0 }}>
          Chaque boîte se suit ensuite dans <Link href="/admin/uniformes/boites">Boîtes à livrer</Link> ; la famille voit l&apos;étape et le numéro de suivi dans son espace.
        </p>
      </>
    ),
    experience: (
      <>
        <Lines<ExperienceLine>
          lines={d.experience}
          onChange={(experience) => up({ experience })}
          add="Ajouter une attention"
          blank={() => ({ id: uid(), label: "", cents: null, estimate: false, url: "", note: "", per: "joueuse" })}
          extra={(l, set) => <Pick label="Compté" value={l.per} options={[{ key: "saison", label: "Une fois" }, { key: "joueuse", label: "Par joueuse" }, { key: "coach", label: "Par coach" }]} onChange={(per) => set({ per })} />}
        />
        <h3 className="sl-h3">Média day</h3>
        <p className="mda-muted" style={{ margin: 0 }}>Une journée photo et vidéo pour les filles des groupes de l&apos;académie.</p>
        <div className="sl-choice" role="radiogroup" aria-label="Média day">
          {MEDIA_DAY_MODES.map((x) => (
            <button key={x.key} type="button" role="radio" aria-checked={d.mediaDay.mode === x.key} onClick={() => media({ mode: x.key })}>
              <strong>{x.label}</strong>
              <small>{x.hint}</small>
            </button>
          ))}
        </div>
        {d.mediaDay.mode !== "non" ? (
          <>
            <div className="sl-grid">
              <Text label="Date" type="date" value={d.mediaDay.on ?? ""} onChange={(on) => media({ on: on || null })} />
              <Text label="Lieu" value={d.mediaDay.place} onChange={(place) => media({ place })} />
              <Money label="Photographe et vidéaste" value={d.mediaDay.photographerCents} onChange={(photographerCents) => media({ photographerCents })} />
              <Money label="Location du lieu" value={d.mediaDay.placeCents} onChange={(placeCents) => media({ placeCents })} />
              <Money label="Retouche et impression, par fille" value={d.mediaDay.perGirlCents} onChange={(perGirlCents) => media({ perGirlCents })} />
              {d.mediaDay.mode === "groupe" ? (
                <>
                  <Num label="Filles invitées" value={d.mediaDay.chosen} onChange={(n) => media({ chosen: n === null ? null : Math.max(0, Math.round(n)) })} />
                  <Num label="Part des groupes élite" suffix="%" value={Math.round(d.mediaDay.eliteShare * 100)} onChange={(n) => media({ eliteShare: Math.min(1, Math.max(0, n ?? 0) / 100) })} />
                </>
              ) : null}
              {d.mediaDay.mode === "option" ? (
                <>
                  <Money label="Prix pour la famille" value={d.mediaDay.sellCents} onChange={(sellCents) => media({ sellCents })} />
                  <Num label="Filles qui le prendraient" suffix="%" value={Math.round(d.mediaDay.take * 100)} onChange={(n) => media({ take: Math.min(1, Math.max(0, n ?? 0) / 100) })} />
                </>
              ) : null}
            </div>
            {d.mediaDay.mode === "groupe" ? <Text label="Comment on choisit les filles" max={300} value={d.mediaDay.pick} onChange={(pick) => media({ pick })} /> : null}
            <Text label="Ce que chaque fille reçoit" max={300} value={d.mediaDay.gets} onChange={(gets) => media({ gets })} />
            <p className="mda-muted" style={{ margin: 0 }}>
              {m.media.girls} fille{m.media.girls > 1 ? "s" : ""}{d.mediaDay.mode === "groupe" && d.mediaDay.chosen ? ` : ${mediaDaySplit(d.mediaDay).elite} des groupes élite, ${mediaDaySplit(d.mediaDay).others} des autres groupes` : ""}.{" "}
              {m.media.missing.length
                ? "Mets les montants pour voir si ça se paie."
                : d.mediaDay.mode !== "option"
                  ? `Coût : ${dollars(m.media.costCents)}.`
                  : `Ventes ${dollars(m.media.salesCents)}, coût ${dollars(m.media.costCents)}. ${m.media.breakEven === null ? "À ce prix, il ne se paie jamais." : `Se paie dès ${m.media.breakEven} fille${m.media.breakEven > 1 ? "s" : ""}.`}`}{" "}
              Seulement les filles dont la famille a donné l&apos;autorisation photo.
            </p>
          </>
        ) : null}
        <div className="sl-foot">
          <Link className="admin-btn-ghost sl-add" href="/admin/parcours-client">Paliers d&apos;expérience, saison par saison</Link>
          <Link className="admin-btn-ghost sl-add" href="/admin/entraineurs/argent">Bonus des coachs</Link>
          <Link className="admin-btn-ghost sl-add" href="/admin/photos/galerie">Galerie photo des joueuses</Link>
        </div>
      </>
    ),
    acquisition: (
      <>
        <h3 className="sl-h3">D&apos;où viendront les filles</h3>
        <ChannelBoard
          plan={d.channels}
          input={channelInput}
          needed={m.head.players}
          onChange={(channels) => up({ channels })}
          Num={Num}
        />
        <h3 className="sl-h3">Pub et contenu, étape par étape</h3>
        <MarketingPlan d={d} points={points} t={truth} />
        <div className="sl-grid">
          <Money label="Budget de pub" value={d.ads.adsCents} onChange={(adsCents) => up({ ads: { ...d.ads, adsCents } })} />
          <Money label="Reciblage (gens déjà venus)" value={d.ads.retargetCents} onChange={(retargetCents) => up({ ads: { ...d.ads, retargetCents } })} />
        </div>
        <h3 className="sl-h3">Contenu et outils</h3>
        <Lines<MoneyLine> lines={d.marketing} onChange={(marketing) => up({ marketing })} add="Ajouter une dépense de marketing" blank={() => ({ id: uid(), label: "", cents: null, estimate: false, url: "", note: "" })} />
        <div className="sl-foot">
          <Link className="admin-btn-ghost sl-add" href="/admin/contenu/calendrier">Calendrier de contenu</Link>
          <Link className="admin-btn-ghost sl-add" href="/admin/contenu/agents/pubs">Pubs</Link>
          <Link className="admin-btn-ghost sl-add" href="/admin/acquisition/avatar">À qui on parle</Link>
        </div>
        <h3 className="sl-h3">Tes concepts à essayer</h3>
        <ConceptsChapter list={d.concepts} onChange={(concepts) => up({ concepts })} Money={Money} Num={Num} Text={Text} Pick={Pick} />
        <LoyaltyBoxCard imageUrl={christmasBoxUrl} value={d.loyalty} onChange={(p) => up({ loyalty: { ...d.loyalty, ...p } })} Num={Num} Money={Money} />
        <h3 className="sl-h3">Autres rabais</h3>
        <div className="sl-lines">
          {activeDiscounts(d).map((x) => {
            const set = (p: Partial<typeof x>) => up({ discounts: d.discounts.map((y) => (y.id === x.id ? { ...y, ...p } : y)) });
            return (
              <div key={x.id} className="sl-line">
                <Text label="Rabais" value={x.label} onChange={(label) => set({ label })} />
                <Money label="Par famille" value={x.cents} onChange={(cents) => set({ cents })} />
                <Num label="Familles" value={x.families || null} placeholder="0" onChange={(n) => set({ families: Math.round(n ?? 0) })} />
                <button type="button" className="sl-x" aria-label={`Retirer ${x.label}`} onClick={() => up({ discounts: d.discounts.filter((y) => y.id !== x.id) })}>
                  <Trash2 size={16} aria-hidden />
                </button>
                {x.note ? <p className="sl-note">{x.note}</p> : null}
              </div>
            );
          })}
          <button type="button" className="admin-btn-ghost sl-add" onClick={() => up({ discounts: [...d.discounts, { id: uid(), label: "", cents: null, families: 0, note: "" }] })}>
            <Plus size={16} aria-hidden /> Ajouter un rabais
          </button>
        </div>
        <p className="mda-muted" style={{ margin: 0 }}>Total des rabais : {dollars(m.discountCents)}. Un rabais qu&apos;on n&apos;offre pas : écrire 0.</p>
      </>
    ),
    materiel: (
      <>
        <Lines<MoneyLine> lines={d.equipment} onChange={(equipment) => up({ equipment })} add="Ajouter un achat" blank={() => ({ id: uid(), label: "", cents: null, estimate: false, url: "", note: "" })} />
        <Link href="/admin/inventaire">Voir ce qu&apos;on a déjà dans l&apos;inventaire</Link>
      </>
    ),
    charges: (
      <>
        <div className="sl-grid">
          <Num label="Mois couverts par la saison" value={d.months} onChange={(n) => up({ months: Math.min(12, Math.max(1, Math.round(n ?? 1))) })} />
          <Money label="Minimum à garder dans la compagnie" value={d.reserveCents} onChange={(reserveCents) => up({ reserveCents })} />
        </div>
        <Link href="/admin/investissement">Tes formations et tes professionnels : voir Investir sur moi</Link>
        <Lines<ChargeLine>
          lines={withoutInvest(d.charges)}
          onChange={(charges) => up({ charges: [...charges, ...d.charges.filter((c) => c.id === INVEST_CHARGE_ID)] })}
          add="Ajouter une charge"
          percent={(l) => isPercent(l.every)}
          blank={() => ({ id: uid(), label: "", cents: null, estimate: false, url: "", note: "", every: "mois" })}
          extra={(l, set) => (
            <>
              <Pick label="Payé" value={l.every} options={CHARGE_EVERY} onChange={(every) => set(isPercent(every) === isPercent(l.every) ? { every } : { every, cents: null })} />
              <span className="sl-part">{dash(chargeForSeason(l, d.months, m.chargeBase))} pour la saison</span>
            </>
          )}
        />
      </>
    ),
    rattrapage: <SeasonCatchUp facts={view.catchUp} choice={d.catchUp} money={m.catchUp} season={view.season} onChange={(catchUp) => up({ catchUp })} />,
    argent: (
      <>
        <p style={{ margin: 0 }}>
          Entrées {dollars(m.revenueCents)}, sorties {dollars(m.costCents + m.jpSalaryCents + m.catchUp.totalCents)}. Il reste <strong>{dollars(m.leftCents)}</strong> avant impôts. Le détail par catégorie est dans Budget à négocier.
        </p>
        <div className="sl-fills">
          {view.byFill.map((f) => (
            <div key={f.key} data-now={f.key === fill || undefined}>
              <small>{f.label}</small>
              <strong style={{ color: f.leftCents >= 0 ? "var(--adm-good)" : "var(--adm-bad)" }}>{dollars(f.leftCents)}</strong>
            </div>
          ))}
        </div>
        <h3 className="sl-h3">Comment en faire plus</h3>
        <ul className="sl-levers">
          {view.levers.map((l) => (
            <li key={l.title}>
              <span>
                <strong>{l.title}</strong>
                <small>{l.detail}</small>
              </span>
              <b>{l.gainCents ? `+${dollars(l.gainCents)}` : ""}</b>
            </li>
          ))}
        </ul>
      </>
    )
  };

  const ready = view.gates.every((g) => g.ok);
  const overview = launchOverview(totals, d, m);
  const at = CHAPTERS.findIndex((c) => c.key === chapter);
  const current = CHAPTERS[at];
  const stateOf = (c: (typeof CHAPTERS)[number]) => {
    const left = c.sections.filter((k) => !d.validated[k]).length;
    const cost = officerNote(c.key, overview).costCents;
    if (left && cost !== null && c.key !== "programmes") return dollars(cost);
    return left ? (amount[c.sections[0]] ?? `${left} à valider`) : "Validé";
  };
  const paid = splitPay(m.leftCents, m.jpSalaryCents);
  const states = Object.fromEntries(CHAPTERS.map((c) => [c.key, chapterState(c.sections, d.validated, view.gates)])) as Record<ChapterKey, ReturnType<typeof chapterState>>;
  const nextGate = view.gates.find((g) => !g.ok && states[chapterOf(g.section)] !== "complete") ?? null;
  // À côté du remplissage choisi : 70 % (prudent), ou 100 % quand c'est déjà 70.
  const otherFill = SEASON_FILLS.find((f) => f.key === (fill === "pessimistic" ? "full" : "pessimistic"))!;
  const otherTotals = view.fills[otherFill.key].totals;
  const otherSalary = salaryView(d, launchMoney(otherTotals, d, view.weeks, view.catchUp), otherTotals, view.season, view.next, view.today, view.catchUp, auto);
  const compare = otherSalary ? { label: `À ${Math.round(otherFill.rate * 100)} %`, salary: otherSalary } : null;
  const toDashboard = () => {
    setGlance(true);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    window.scrollTo({ top: 0 });
  };
  const officer = (
    <OfficerBar
      t={truth}
      payCents={paid.payCents}
      rate={fillPct}
      yearCents={d.yearSalaryCents}
      onYear={(yearSalaryCents) => up({ yearSalaryCents })}
      Money={Money}
      title={current.title}
      note={officerNote(chapter, overview)}
      next={view.gates.find((g) => current.sections.includes(g.section) && !g.ok)?.label ?? null}
      go={() => toChapter("rapport")}
    />
  );
  return (
    <div className="sl">
      <style>{CSS + DASHBOARD_CSS + CHANNELS_CSS + SALARY_CSS + CLIENTS_CSS + TEAM_CSS + BUDGET_CSS}</style>
      {glance ? null : officer}
      <div id="chapitres" style={{ scrollMarginTop: 80 }} />
      {glance ? null : (
        <nav className="lb-crumb" aria-label="Sections du lancement">
          <button type="button" className="admin-btn-ghost" onClick={toDashboard}>
            <ArrowLeft size={16} aria-hidden /> Aperçu
          </button>
          <select className="admin-input" aria-label="Aller à une section" value={chapter} onChange={(e) => toChapter(e.target.value as ChapterKey)}>
            {CHAPTER_GROUPS.map((g) => (
              <optgroup key={g} label={g}>
                {CHAPTERS.filter((c) => c.group === g).map((c) => (
                  <option key={c.key} value={c.key}>
                    {states[c.key] === "complete" ? "✓ " : ""}
                    {c.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <span>
            Section {at + 1} sur {CHAPTERS.length}
          </span>
        </nav>
      )}
      {glance ? (
        <LaunchDashboard
          season={view.season}
          fill={fill}
          onFill={(f) => (setPicked(f), void act({ action: "settings", fill: f }))}
          revenueCents={m.revenueCents}
          signups={totals.signups}
          payCents={paid.payCents}
          wantCents={m.jpSalaryCents}
          leftCents={paid.leftCents}
          truth={truth}
          note={officerNote("rapport", overview)}
          next={nextGate ? { label: nextGate.label, chapter: chapterOf(nextGate.section) } : null}
          states={states}
          income={overview.filter((c) => c.side === "in")}
          out={overview.filter((c) => c.side === "out")}
          salary={salary}
          compare={compare}
          projects={live.filter((p) => p.included)}
          offers={live}
          lines={totals.lines}
          busy={busy}
          error={err}
          onCount={(id, on) => void act({ action: "developing", id, on: !on })}
          sure={view.surveyed.sure}
          probable={view.surveyed.probable}
          satisfaction={satisfaction}
          channels={channelRows(d.channels, channelInput).rows}
          experience={view.experience}
          sponsors={sponsors}
          self={{ season: view.season, empty: !totals.included, revenueCents: m.revenueCents, costCents: m.costCents + m.taxOutCents, debtCents: m.catchUp.totalCents, payCents: paid.payCents, wantCents: m.jpSalaryCents, leftCents: paid.leftCents, signups: totals.signups, places: totals.lines.filter((l) => l.included).reduce((x, l) => x + l.capacity, 0), programs: totals.included, ready: done, gates: view.gates.length }}
          duo={view.duo}
          go={toChapter}
        />
      ) : (
        <>
      <header>
        <h2 className="mda-h2" style={{ margin: "8px 0 2px" }}>
          {at + 1}. {current.title}
        </h2>
        <p className="mda-muted" style={{ margin: 0 }}>{current.question}</p>
      </header>

      {chapter === "programmes" ? (
        <>
          {totals.signups > view.surveyed.sure + view.surveyed.probable ? (
            <p className="sl-banner">
              <CircleAlert size={18} aria-hidden />
              <span>
                Le calcul mise sur {totals.signups} inscriptions. Les sondages en montrent {view.surveyed.sure} sûres et {view.surveyed.probable} peut-être.{view.lastSeason ? ` Cette saison, tu en as eu ${view.lastSeason}.` : ""}
              </span>
            </p>
          ) : null}
        </>
      ) : null}
      {chapter === "rapport" ? (
        <>
          <PayTruthCard t={truth} camps={live.some((p) => p.included && p.format === "camp")} />
          <SeasonCash
            key={`${m.jpSalaryCents}`}
            base={m}
            dev={mDev}
            devNames={live.filter((p) => p.developing).map((p) => p.name)}
            fill={fill}
            byFill={view.byFill}
            signups={totals.signups}
            devSignups={totalsDev?.signups ?? null}
            taxes={d.taxes}
            onTaxes={(taxes) => up({ taxes })}
            busy={busy}
            onSettings={(x) => (x.fill ? setPicked(x.fill) : undefined, act({ action: "settings", ...x }))}
          />
          {m.missing.length || m.estimates ? (
            <details className="mda-card" style={{ margin: 0 }}>
              <summary style={{ minHeight: 48, display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
                <CircleAlert size={18} aria-hidden style={{ color: "var(--adm-warn)", flexShrink: 0 }} />
                <span>
                  <strong>{m.missing.length} montants à trouver</strong>
                  <small style={{ display: "block" }}>Tant qu&apos;ils manquent, il restera moins que ce qui est affiché.{m.estimates ? ` ${m.estimates} autres sont des estimations.` : ""}</small>
                </span>
              </summary>
              <ul style={{ margin: "8px 0 0", paddingLeft: 20, columnWidth: 260 }}>
                {m.missing.map((x) => (
                  <li key={x} style={{ padding: "4px 0", breakInside: "avoid" }}>{x}</li>
                ))}
              </ul>
            </details>
          ) : null}
          <section className="mda-card" style={{ margin: 0 }}>
            <h2 className="mda-h2">Les programmes tels qu&apos;ils partiront</h2>
            <FinalPrograms projects={live.filter((p) => p.included)} />
          </section>
        </>
      ) : null}

      {SECTIONS.filter((s) => current.sections.includes(s.key)).map((s, i) => {
        const gates = view.gates.filter((g) => g.section === s.key && !(s.key === "argent" && g.label.startsWith("Chaque section")));
        const bad = gates.filter((g) => !g.ok);
        const at = d.validated[s.key];
        const alone = current.sections.length === 1;
        const isOpen = alone || open === s.key;
        return (
          <section key={s.key} id={s.key} className="mda-card sl-sec">
            {alone ? null : <button type="button" className="sl-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.key)}>
              <span className="sl-dot" data-s={at ? "ok" : bad.length ? "todo" : "ready"}>{at ? <Check size={16} aria-hidden /> : i + 1}</span>
              <span className="sl-t">
                <strong>{s.title}</strong>
                <small>{at ? "Complétée" : bad.length ? bad[0].detail : "Prête à compléter"}</small>
              </span>
              <span className="sl-a">{amount[s.key]}</span>
              <ChevronDown size={18} aria-hidden style={{ transform: isOpen ? "rotate(180deg)" : undefined }} />
            </button>}
            {isOpen ? (
              <div className="sl-body" data-alone={alone || undefined}>
                {alone ? null : <p className="mda-muted" style={{ margin: 0 }}>{s.question}</p>}
                {body[s.key]}
                <div className="sl-validate">
                  <ul>
                    {gates.map((g) => (
                      <li key={g.label} className={g.ok ? "sl-ok" : "sl-warn"}>
                        {g.ok ? <Check size={14} aria-hidden /> : <CircleAlert size={14} aria-hidden />} {g.label}
                      </li>
                    ))}
                  </ul>
                  <button type="button" className={at ? "admin-btn-ghost" : "admin-btn-primary"} disabled={busy} onClick={() => act({ action: "validate", section: s.key, on: !at })}>
                    {at ? "Rouvrir" : "Marquer complétée"}
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        );
      })}

      {chapter === "budget" ? <LaunchOverview list={overview} leftCents={m.leftCents} go={go} /> : null}
      {chapter === "marketing" ? <SeasonBets quiz={quizFacts} box={d.loyalty} kitCents={m.kitCents} onActual={(actual) => up({ loyalty: { ...d.loyalty, actual } })} Num={Num} Money={Money} /> : null}
      {chapter === "rapport" ? (
        <>
          {files}
          <section className="mda-card sl-launch" id="lancer">
            <h2 className="mda-h2">
              <Rocket size={18} aria-hidden /> Lancer {view.season}
            </h2>
            <ol>
              <li data-done={Boolean(view.createdAt) || undefined}>
                <strong>Créer la saison</strong>
                <p>
                  {view.createdAt
                    ? "La saison est dans l'admin. Chaque programme est en brouillon : relis sa page, puis publie-la pour ouvrir ses inscriptions."
                    : "Ajoute la saison et ses programmes dans l'admin, en brouillon, avec les dates, les lieux et les prix. Rien n'est en vente et aucun courriel ne part."}
                </p>
                {view.createdAt ? (
                  <ul>
                    {view.createdPrograms.map((p) => (
                      <li key={p.slug}>
                        <Link href={`/admin/programme/${p.slug}`}>{p.name}</Link>
                      </li>
                    ))}
                  </ul>
                ) : ready ? (
                  <div className="sl-confirm">
                    <Text label={`Écris « ${view.season} » pour confirmer`} value={confirm} onChange={setConfirm} />
                    <button type="button" className="admin-btn-primary" disabled={busy || !confirm} onClick={() => act({ action: "create", confirm })}>
                      Créer la saison
                    </button>
                  </div>
                ) : (
                  <p className="sl-warn">Encore {view.gates.length - done} point{view.gates.length - done > 1 ? "s" : ""} à régler dans les chapitres.</p>
                )}
              </li>
              <li data-done={Boolean(view.switchedAt) || undefined}>
                <strong>
                  <Archive size={15} aria-hidden /> Passer à la nouvelle saison
                </strong>
                <p>Tout l&apos;admin suit {view.season}. {view.active ? `« ${view.active.label} » va aux archives, toujours consultable.` : ""}</p>
                {view.createdAt && !blocker ? (
                  <div className="sl-confirm">
                    <Text label={`Écris « ${view.season} » pour confirmer`} value={confirm} onChange={setConfirm} />
                    <button type="button" className="admin-btn-primary" disabled={busy || !confirm} onClick={() => act({ action: "switch", confirm })}>
                      Passer à {view.season}
                    </button>
                  </div>
                ) : (
                  <p className="mda-muted">{blocker}</p>
                )}
              </li>
            </ol>
          </section>
        </>
      ) : null}

      <div className="lb-next">
        {at > 0 ? (
          <button type="button" className="admin-btn-ghost" onClick={() => toChapter(CHAPTERS[at - 1].key)}>
            {CHAPTERS[at - 1].title}
          </button>
        ) : <span />}
        {at < CHAPTERS.length - 1 ? (
          <button type="button" className="admin-btn-ghost" onClick={() => toChapter(CHAPTERS[at + 1].key)}>
            Section suivante : {CHAPTERS[at + 1].title}
          </button>
        ) : null}
      </div>
        </>
      )}
      <p className="sl-state" role="status" data-err={err ? true : undefined} hidden={glance && !err && state !== "saving"}>
        {err ?? (state === "saving" ? "Enregistrement…" : state === "saved" ? "Enregistré." : "Tout s'enregistre tout seul.")}
      </p>
    </div>
  );
}

const CSS = `
.admin-shell .sl { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .sl small { font-size: 0.8rem; color: var(--adm-text-3); }
.admin-shell .sl-kpis { display: grid; gap: 12px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.admin-shell .sl-kpis .mda-num { font-variant-numeric: tabular-nums; }
.admin-shell .sl-banner { display: flex; gap: 10px; align-items: flex-start; margin: 0; padding: 12px 14px; border-radius: 10px; background: var(--adm-surface-2); border: 1px solid var(--adm-line); color: var(--adm-text); font-size: 0.9rem; }
.admin-shell .sl-banner svg { color: var(--adm-warn); flex-shrink: 0; margin-top: 1px; }
.admin-shell .sl-sec { padding: 0; overflow: hidden; }
.admin-shell .sl-head { width: 100%; min-height: 64px; display: flex; align-items: center; gap: 12px; padding: 12px 16px; border: 0; background: transparent; color: var(--adm-text); font: inherit; text-align: left; cursor: pointer; }
.admin-shell .sl-head:hover { background: var(--adm-surface-2); }
.admin-shell .sl-dot { width: 28px; height: 28px; border-radius: 999px; display: grid; place-items: center; flex-shrink: 0; font-size: 0.8rem; font-weight: 600; border: 1px solid var(--adm-border); color: var(--adm-text-2); }
.admin-shell .sl-dot[data-s="ok"] { background: var(--adm-good); border-color: transparent; color: var(--adm-surface); }
.admin-shell .sl-dot[data-s="ready"] { border-color: var(--adm-accent); color: var(--adm-accent); }
.admin-shell .sl-t { flex: 1; min-width: 0; display: grid; gap: 1px; }
.admin-shell .sl-t small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.admin-shell .sl-a { font-size: 0.9rem; font-variant-numeric: tabular-nums; color: var(--adm-text-2); text-align: right; }
.admin-shell .sl-body { display: grid; gap: 16px; padding: 4px 16px 16px; grid-template-columns: minmax(0, 1fr); }
.admin-shell .sl-body[data-alone] { padding: 16px; }
.admin-shell .sl-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 190px), 1fr)); }
.admin-shell .sl-sizes { grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); }
.admin-shell .sl-f { display: grid; gap: 4px; min-width: 0; font-size: 0.82rem; color: var(--adm-text-2); align-content: end; }
.admin-shell .sl-f .admin-input { width: 100%; min-height: 44px; box-sizing: border-box; font-size: 1rem; }
.admin-shell .sl-unit { display: flex; align-items: center; gap: 6px; }
.admin-shell .sl-color { width: 100%; height: 44px; padding: 4px; border: 1px solid var(--adm-border); border-radius: 8px; background: var(--adm-surface); cursor: pointer; }
.admin-shell .sl-est { margin-left: 6px; font-style: normal; font-size: 0.72rem; color: var(--adm-warn); }
.admin-shell .sl-lines { display: grid; gap: 10px; }
.admin-shell .sl-line { display: grid; gap: 10px; align-items: end; grid-template-columns: minmax(0, 2fr) minmax(110px, 1fr) minmax(110px, 1fr) 44px; padding-bottom: 10px; border-bottom: 1px solid var(--adm-line); }
.admin-shell .sl-line .sl-x { grid-column: -2; }
.admin-shell .sl-x { width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 8px; background: transparent; color: var(--adm-text-3); cursor: pointer; }
.admin-shell .sl-x:hover { color: var(--adm-bad); background: var(--adm-surface-2); }
.admin-shell .sl-note, .admin-shell .sl-part { grid-column: 1 / -1; margin: 0; font-size: 0.8rem; color: var(--adm-text-3); }
.admin-shell .sl-add { min-height: 44px; display: inline-flex; align-items: center; gap: 6px; justify-self: start; }
.admin-shell .sl-check { display: flex; gap: 10px; align-items: flex-start; flex: 1; min-width: 0; color: var(--adm-text); }
.admin-shell .sl-check > span { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.admin-shell .sl-check input { width: 20px; height: 20px; margin: 1px 0 0; flex-shrink: 0; accent-color: var(--adm-accent); }
.admin-shell .sl-owed { list-style: none; margin: 0; padding: 0; }
.admin-shell .sl-owed > li { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; padding: 12px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .sl-owed > li > .sl-check { flex: 1 1 260px; }
.admin-shell .sl-owed > li[data-off] .sl-amt b { text-decoration: line-through; color: var(--adm-text-3); }
.admin-shell .sl-owed button, .admin-shell .sl-owed a { min-height: 44px; display: inline-flex; align-items: center; }
.admin-shell .sl-bank { display: flex; gap: 8px; }
.admin-shell .sl-bank .admin-input { width: 120px; min-height: 44px; font-size: 1rem; }
.admin-shell .sl-foot { display: flex; gap: 8px; flex-wrap: wrap; }
.admin-shell .sl-prod { border: 1px solid var(--adm-line); border-radius: 10px; }
.admin-shell .sl-prod summary { display: flex; gap: 12px; align-items: center; min-height: 56px; padding: 8px 12px; cursor: pointer; list-style: none; }
.admin-shell .sl-prod summary::-webkit-details-marker { display: none; }
.admin-shell .sl-prod summary > span:first-child { flex: 1; display: grid; }
.admin-shell .sl-prod[open] > .sl-grid, .admin-shell .sl-prod[open] > .sl-foot { padding: 4px 12px 12px; }
.admin-shell .sl-sup { display: grid; gap: 8px; padding: 0 12px 12px; margin: 0; list-style: none; }
.admin-shell .sl-sup > li { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; justify-content: space-between; padding: 10px 12px; border: 1px solid var(--adm-line); border-radius: 10px; }
.admin-shell .sl-sup > li[data-on] { border-color: var(--adm-accent); box-shadow: 0 0 0 1px var(--adm-accent); }
.admin-shell .sl-sup > li > div:first-child { flex: 1 1 260px; min-width: 0; display: grid; gap: 2px; font-size: 0.85rem; }
.admin-shell .sl-sup small { color: var(--adm-text-3); }
.admin-shell .sl-kit { width: 100%; border-collapse: collapse; font-size: 0.88rem; font-variant-numeric: tabular-nums; }
.admin-shell .sl-kit th, .admin-shell .sl-kit td { padding: 8px 6px; border-bottom: 1px solid var(--adm-line); text-align: right; white-space: nowrap; }
.admin-shell .sl-kit th:first-child, .admin-shell .sl-kit td:first-child { text-align: left; white-space: normal; }
.admin-shell .sl-kit th { font-weight: 500; color: var(--adm-text-3); font-size: 0.78rem; }
.admin-shell .sl-kit tfoot td { font-weight: 600; color: var(--adm-text); border-bottom: 0; }
@media (max-width: 640px) { .admin-shell .sl-kit [data-wide] { display: none; } .admin-shell .sl-prod summary { flex-wrap: wrap; } .admin-shell .sl-prod summary > span:first-child { flex: 1 1 100%; } .admin-shell .sl-prod summary > .sl-amt { flex: 1; justify-content: flex-start; } }
.admin-shell .sl-amt { display: flex; gap: 10px; align-items: baseline; justify-content: flex-end; flex-wrap: wrap; font-size: 0.88rem; font-variant-numeric: tabular-nums; text-align: right; }
.admin-shell .sl-amt em { font-style: normal; color: var(--adm-warn); }
.admin-shell .sl-legend { display: flex; gap: 8px 6px; flex-wrap: wrap; align-items: center; margin: 0; font-size: 0.82rem; color: var(--adm-text-2); }
.admin-shell .sl-legend i { width: 12px; height: 12px; border-radius: 3px; margin-left: 8px; }
.admin-shell .sl-legend i:first-child { margin-left: 0; }
.admin-shell .sl [data-k="sure"] { background: #2563eb; }
.admin-shell .sl [data-k="probable"] { background: #93b8f8; }
.admin-shell .sl [data-k="free"] { background: var(--adm-surface-3); }
.admin-shell .sl-projects { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.admin-shell .sl-projects > li { border: 1px solid var(--adm-line); border-radius: 10px; padding: 12px; }
.admin-shell .sl-projects > li[data-off] { opacity: 0.6; }
.admin-shell .sl-ph { display: flex; justify-content: space-between; gap: 12px; align-items: center; flex-wrap: wrap; }
.admin-shell .sl-ph a { color: var(--adm-text); font-weight: 600; }
.admin-shell .sl-ph small { display: block; }
.admin-shell .sl-bar { display: flex; height: 10px; margin: 10px 0 4px; border-radius: 999px; overflow: hidden; background: var(--adm-surface-3); }
.admin-shell .sl-dem { min-height: 44px; flex: 1 1 240px; max-width: 420px; }
.admin-shell .sl .sl-warn { color: var(--adm-warn); }
.admin-shell .sl .sl-ok { color: var(--adm-good); }
.admin-shell .sl-h3 { margin: 4px 0 -4px; font-size: 0.95rem; font-weight: 600; color: var(--adm-text); }
.admin-shell .sl-choice { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); }
.admin-shell .sl-choice button { display: grid; gap: 4px; padding: 14px; text-align: left; border: 1px solid var(--adm-border); border-radius: 10px; background: var(--adm-surface); color: var(--adm-text); font: inherit; cursor: pointer; }
.admin-shell .sl-choice button[aria-checked="true"] { border-color: var(--adm-accent); box-shadow: 0 0 0 1px var(--adm-accent); }
.admin-shell .sl-validate { display: flex; justify-content: space-between; align-items: end; gap: 16px; flex-wrap: wrap; border-top: 1px solid var(--adm-line); padding-top: 14px; }
.admin-shell .sl-validate ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; font-size: 0.86rem; }
.admin-shell .sl-validate li { display: flex; gap: 6px; align-items: center; }
.admin-shell .sl-validate button { min-height: 44px; }
.admin-shell .sl-fills { display: grid; gap: 10px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.admin-shell .sl-fills > div { display: grid; gap: 2px; padding: 12px; border: 1px solid var(--adm-line); border-radius: 10px; }
.admin-shell .sl-fills > div[data-now] { border-color: var(--adm-accent); }
.admin-shell .sl-fills strong { font-variant-numeric: tabular-nums; }
.admin-shell .sl-levers { list-style: none; margin: 0; padding: 0; }
.admin-shell .sl-levers li { display: flex; justify-content: space-between; gap: 16px; padding: 10px 0; border-top: 1px solid var(--adm-line); }
.admin-shell .sl-levers span { display: grid; gap: 2px; }
.admin-shell .sl-levers b { color: var(--adm-good); font-variant-numeric: tabular-nums; white-space: nowrap; }
.admin-shell .sl .mda-table td.r { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.admin-shell .sl-launch ol { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 16px; }
.admin-shell .sl-launch ol > li { padding-left: 14px; border-left: 3px solid var(--adm-border); }
.admin-shell .sl-launch ol > li[data-done] { border-left-color: var(--adm-good); }
.admin-shell .sl-launch p { margin: 4px 0; font-size: 0.9rem; }
.admin-shell .sl-launch h2, .admin-shell .sl-launch strong { display: inline-flex; gap: 6px; align-items: center; }
.admin-shell .sl-confirm { display: flex; gap: 10px; align-items: end; flex-wrap: wrap; margin-top: 8px; }
.admin-shell .sl-confirm button { min-height: 44px; }
.admin-shell .sl-state { position: sticky; bottom: 0; margin: 0; padding: 10px 0; font-size: 0.82rem; color: var(--adm-text-3); background: var(--adm-bg); }
.admin-shell .sl-state[data-err] { color: var(--adm-bad); font-weight: 600; }
@media (max-width: 820px) {
  .admin-shell .sl-kpis { grid-template-columns: 1fr 1fr; }
  .admin-shell .sl-line { grid-template-columns: 1fr 1fr; }
  .admin-shell .sl-line > :first-child { grid-column: 1 / -1; }
  .admin-shell .sl-a { display: none; }
}
`;
