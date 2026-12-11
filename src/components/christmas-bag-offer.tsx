"use client";

import Image from "next/image";
import { useState } from "react";

import { Container } from "@/components/container";
import { CHRISTMAS_BAG_TIERS, christmasBagUnitPrices, type ChristmasBagStatus } from "@/lib/christmas-bag-offer";

function money(cents: number): string {
  const dollars = cents / 100;
  return `${Number.isInteger(dollars) ? dollars : dollars.toFixed(2).replace(".", ",")} $`;
}

/** Page du lien privé de l'offre de Noël du sac à dos : le prix affiché vient du serveur,
 *  et le serveur le recalcule de toute façon au moment de payer. */
export function ChristmasBagOffer({
  productId,
  inStock,
  status,
  maxQuantity,
  cancelled
}: {
  productId: string | null;
  inStock: number;
  status: ChristmasBagStatus | null;
  maxQuantity: number;
  cancelled: boolean;
}) {
  const [quantity, setQuantity] = useState(1);
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const available = Boolean(productId && status?.open && inStock > 0);
  const tiersTotal = CHRISTMAS_BAG_TIERS.reduce((sum, t) => sum + t.size, 0);
  const reserved = status ? tiersTotal - status.leftAtChristmasPrice : 0;
  const maxQty = Math.max(1, Math.min(maxQuantity, inStock));
  const prices = status ? christmasBagUnitPrices(reserved, quantity, status.regularPriceCents) : [];
  const totalCents = prices.reduce((sum, p) => sum + p, 0);

  const pay = async () => {
    if (!productId) return;
    if (form.name.trim().length < 2 || !form.email.trim()) {
      setError("Votre nom et votre courriel sont requis.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/boutique/commande", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: form.name.trim(),
          customerEmail: form.email.trim(),
          customerPhone: form.phone.trim() || undefined,
          items: [{ productId, variantId: null, quantity }],
          offer: "sac-noel"
        })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "Une erreur est survenue.");
      window.location.href = data.checkoutUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur est survenue.");
      setSubmitting(false);
    }
  };

  return (
    <section style={{ padding: "0.5rem 0 2rem" }}>
      <Container>
        <div style={{ maxWidth: 560, margin: "0 auto", display: "grid", gap: "1.25rem" }}>
          <Image
            src="/offres/sac-noel.jpg"
            alt="Le sac à dos New Valkyria sous le sapin"
            width={1080}
            height={1080}
            priority
            style={{ width: "100%", height: "auto", borderRadius: 18 }}
          />

          <div style={{ textAlign: "center" }}>
            <p className="text-xs uppercase tracking-[0.2em] text-accent-soft">Offre réservée aux familles New Valkyria</p>
            <h1 className="font-display" style={{ fontSize: "1.9rem", lineHeight: 1.15, margin: "0.4rem 0", color: "#fff" }}>
              Le sac à dos officiel à prix de Noël
            </h1>
            <p style={{ color: "rgba(255,255,255,0.75)", margin: 0 }}>Seulement 20 sacs au prix de Noël, jusqu&apos;au dimanche 13 décembre.</p>
          </div>

          {cancelled && available && (
            <p className="nv27-pay-error">Le paiement n&apos;a pas été fait. Votre sac n&apos;est pas réservé : vous pouvez recommencer ci-dessous.</p>
          )}

          {!productId || !status ? (
            <p style={{ textAlign: "center", color: "#fff" }}>Le sac à dos n&apos;est pas disponible pour le moment. Écrivez-nous à info@newvalkyria.com.</p>
          ) : !status.open ? (
            <p style={{ textAlign: "center", color: "#fff" }}>
              L&apos;offre de Noël est terminée. Le sac reste offert au prix régulier dans la <a href="/boutique" style={{ textDecoration: "underline" }}>boutique</a>.
            </p>
          ) : inStock <= 0 ? (
            <p style={{ textAlign: "center", color: "#fff" }}>Tous les sacs sont partis. Merci ! Écrivez-nous à info@newvalkyria.com pour la prochaine commande.</p>
          ) : (
            <>
              <div className="nv27-pay-summary" style={{ display: "grid", gap: "0.35rem" }}>
                {CHRISTMAS_BAG_TIERS.map((tier, i) => {
                  const start = CHRISTMAS_BAG_TIERS.slice(0, i).reduce((sum, t) => sum + t.size, 0);
                  const done = reserved >= start + tier.size;
                  const current = !done && reserved >= start;
                  return (
                    <div key={i} className="nv27-pay-row" style={{ opacity: done ? 0.45 : 1, fontWeight: current ? 700 : 400 }}>
                      <span style={{ textDecoration: done ? "line-through" : "none" }}>{i === 0 ? "Les 10 premiers sacs" : "Les 10 suivants"}</span>
                      <span>{money(tier.priceCents)}</span>
                    </div>
                  );
                })}
                <div className="nv27-pay-row" style={{ fontWeight: status.leftAtChristmasPrice === 0 ? 700 : 400 }}>
                  <span>Ensuite, prix régulier</span>
                  <span>{money(status.regularPriceCents)}</span>
                </div>
                {status.leftAtCurrentPrice > 0 && (
                  <p style={{ margin: "0.4rem 0 0", color: "#f5c96b", fontWeight: 600 }}>
                    Il reste {status.leftAtCurrentPrice} sac{status.leftAtCurrentPrice > 1 ? "s" : ""} à {money(status.currentPriceCents)}.
                  </p>
                )}
              </div>

              <p style={{ color: "rgba(255,255,255,0.8)", margin: 0 }}>
                🎁 C&apos;est un cadeau surprise ? Après le paiement, vous choisissez la pratique où récupérer le sac et vous cochez « C&apos;est un
                cadeau » : l&apos;éducateur vous le remet discrètement, pas devant votre enfant.
              </p>

              <div className="nv27-form-fields" style={{ display: "grid", gap: "0.75rem" }}>
                {error && <p className="nv27-pay-error">{error}</p>}
                <label className="insc-field">
                  <span>Nombre de sacs</span>
                  <select className="insc-input" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
                    {Array.from({ length: maxQty }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <div className="nv27-grid2">
                  <label className="insc-field">
                    <span>Nom du parent</span>
                    <input className="insc-input" autoComplete="name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
                  </label>
                  <label className="insc-field">
                    <span>Courriel</span>
                    <input type="email" className="insc-input" autoComplete="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
                  </label>
                </div>
                <label className="insc-field">
                  <span>Téléphone (facultatif)</span>
                  <input className="insc-input" autoComplete="tel" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
                </label>
                <button type="button" className="nv27-btn-primary nv27-btn-pay" disabled={!available || submitting} onClick={pay}>
                  {submitting ? "Redirection vers le paiement…" : `Je réserve mon sac : ${money(totalCents)} →`}
                </button>
                <p style={{ fontSize: "0.78rem", color: "rgba(255,255,255,0.55)", margin: 0, textAlign: "center" }}>
                  Paiement sécurisé par Stripe. Le prix est gardé 30 minutes pendant le paiement.
                </p>
              </div>
            </>
          )}
        </div>
      </Container>
    </section>
  );
}
