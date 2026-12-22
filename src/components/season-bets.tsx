"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";

import { dollars, shortDate } from "@/lib/launch-calculator";
import type { LoyaltyBox } from "@/lib/loyalty-box";
import { BOX_DECIDE_ON, boxVerdict, EMPTY_ACTUAL, QUIZ_DECIDE_ON, quizVerdict, VERDICTS, type BetResult, type LoyaltyActual, type QuizFacts } from "@/lib/season-bets";

/** Les paris de la saison : chaque stratégie, ses vrais chiffres et son verdict. */

type NumField = (p: { value: number | null; onChange: (n: number | null) => void; label: string; placeholder?: string }) => React.ReactNode;
type MoneyField = (p: { value: number | null; onChange: (c: number | null) => void; label: string }) => React.ReactNode;

const TONE = { good: "var(--adm-good)", warn: "var(--adm-warn)", bad: "var(--adm-bad)", muted: "var(--adm-text-3)" } as const;

function Bet({ title, result, on, rule, children }: { title: string; result: BetResult; on: string; rule: string; children: React.ReactNode }) {
  const v = VERDICTS[result.verdict];
  return (
    <details className="sl-prod">
      <summary>
        <span style={{ minWidth: 0 }}>
          <strong>{title}</strong>
          <small style={{ color: "var(--adm-text-3)" }}>{result.why}</small>
        </span>
        <span className="sl-amt">
          <b style={{ color: TONE[v.tone] }}>{v.label}</b>
        </span>
        <ChevronDown size={16} aria-hidden />
      </summary>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12, padding: "4px 12px 14px" }}>
        {children}
        <p className="sl-note">La règle : {rule} On tranche le {shortDate(on)}.</p>
      </div>
    </details>
  );
}

export function SeasonBets({ quiz, box, kitCents, onActual, Num, Money }: { quiz: QuizFacts | null; box: LoyaltyBox; kitCents: number; onActual: (a: LoyaltyActual) => void; Num: NumField; Money: MoneyField }) {
  const a = box.actual ?? EMPTY_ACTUAL;
  const r = boxVerdict(box, kitCents);
  const set = (p: Partial<LoyaltyActual>) => onActual({ ...a, ...p });
  const int = (k: "friends" | "annual" | "thanks" | "boxes" | "posts", label: string) => <Num label={label} value={a[k]} placeholder="—" onChange={(n) => set({ [k]: n === null ? null : Math.round(n) })} />;
  return (
    <section id="paris" className="mda-card" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10 }}>
      <h2 className="mda-h2" style={{ margin: 0 }}>Les paris de la saison</h2>
      <Bet title="Le quiz « Trouver son groupe »" result={quizVerdict(quiz)} on={QUIZ_DECIDE_ON} rule="le quiz doit amener autant d'inscriptions par demande que l'ancien formulaire, ou une sur quatre s'il y a trop peu à comparer.">
        {quiz ? (
          <table className="sl-kit">
            <thead>
              <tr><th /><th>Demandes</th><th>Essais faits</th><th>Inscrites</th></tr>
            </thead>
            <tbody>
              {([["Quiz", quiz.quiz], ["Ancien formulaire", quiz.form]] as const).map(([label, c]) => (
                <tr key={label}><td>{label}</td><td>{c.requests}</td><td>{c.trials}</td><td>{c.signed}</td></tr>
              ))}
            </tbody>
          </table>
        ) : null}
        <Link href="/admin/relances/lettres" className="admin-btn-ghost sl-add" style={{ justifySelf: "start" }}>Voir les réponses des familles</Link>
      </Bet>
      <Bet title="Rabais ou box de Noël" result={r} on={BOX_DECIDE_ON} rule="chaque dollar donné doit en ramener au moins 1,50 $, en comptant seulement les filles venues ou restées grâce à l'offre.">
        <p className="mda-muted" style={{ margin: 0 }}>Note les vrais chiffres au fil de la saison. Pour savoir qui l&apos;offre a décidé, demande-le à l&apos;inscription : « Auriez-vous pris l&apos;hiver sans la box ? »</p>
        <div className="sl-grid">
          {int("friends", "Amies inscrites grâce à l'offre")}
          {int("annual", "Filles inscrites été + hiver")}
          {int("thanks", "Décidées par l'offre")}
          {int("boxes", "Box remises")}
          <Money label="Rabais donnés, en tout" value={a.rebateCents} onChange={(rebateCents) => set({ rebateCents })} />
          <Money label="Vrai coût d'une box" value={a.boxCents} onChange={(boxCents) => set({ boxCents })} />
          {int("posts", "Vidéos publiées par les familles")}
        </div>
        {r.netCents !== null ? (
          <p style={{ margin: 0 }}>
            Les filles de plus laissent {dollars(r.gainCents!)}, l&apos;offre a coûté {dollars(r.costCents!)} : <strong style={{ color: r.netCents > 0 ? "var(--adm-good)" : "var(--adm-bad)" }}>{dollars(r.netCents)}</strong>.
          </p>
        ) : null}
      </Bet>
    </section>
  );
}
