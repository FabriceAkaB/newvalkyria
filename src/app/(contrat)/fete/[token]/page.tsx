import type { Metadata } from "next";

import { PartyChoiceForm } from "@/components/party-choice-form";
import { torontoDay } from "@/lib/birthday-messages-repo";
import { aroundLabel, longDay } from "@/lib/birthday-party";
import { getPartyByToken } from "@/lib/birthday-party-repo";
import { deFr } from "@/lib/trial-schedule";

export const metadata: Metadata = { title: "Son anniversaire à la pratique | New Valkyria", robots: "noindex" };
export const dynamic = "force-dynamic";

const box: React.CSSProperties = { background: "#fff", borderRadius: 14, padding: "24px 22px", display: "grid", gap: 16 };
const hour = (t: string) => `${Number(t.slice(0, 2))} h ${t.slice(3, 5)}`;

/** Lien personnel du courriel : le parent choisit à quelle pratique on fête sa fille, avant, le jour même ou après. */
export default async function PartyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const today = torontoDay();
  const p = await getPartyByToken(token, today);
  if (!p || p.celebrated || (p.party && p.party.date <= today)) {
    return (
      <section style={box}>
        <h1 style={{ fontSize: "1.4rem", margin: 0 }}>{p?.party?.date === today ? `On fête ${p.firstName} aujourd'hui !` : "Il n'y a plus rien à choisir ici"}</h1>
        <p style={{ margin: 0 }}>Une question ? Écrivez-nous à info@newvalkyria.com.</p>
      </section>
    );
  }
  // La pratique déjà retenue reste toujours affichée, même si elle est trop proche pour être choisie de nouveau.
  const all = p.party && !p.options.some((o) => o.id === p.party!.id) ? [p.party, ...p.options] : p.options;
  const options = [...all].sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`)).map((o) => ({ id: o.id, day: longDay(o.date), hour: hour(o.start), around: aroundLabel(p.birthday, o.date) }));
  return (
    <section style={box}>
      <div>
        <p style={{ margin: 0, color: "#6b6478", fontSize: "0.9rem" }}>Sa fête : {longDay(p.birthday)}</p>
        <h1 style={{ fontSize: "1.5rem", margin: "4px 0 0" }}>Quand fête-t-on l&apos;anniversaire {deFr(p.firstName)} ?</h1>
      </div>
      <p style={{ margin: 0, lineHeight: 1.55 }}>Toute l&apos;équipe va le souligner avec elle pendant la pratique. Choisissez le jour qui vous convient : avant, le jour même ou après.</p>
      <PartyChoiceForm token={token} firstName={p.firstName} options={options} current={p.choice?.answer === "aucune" ? "aucune" : (p.party?.id ?? null)} note={p.choice?.note ?? ""} answered={Boolean(p.choice)} />
    </section>
  );
}
