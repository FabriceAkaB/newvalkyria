"use client";

import { ExternalLink } from "lucide-react";
import { useState } from "react";

import { dollars } from "@/lib/launch-calculator";
import type { BoxSimulation } from "@/lib/launch-overview";
import type { LaunchProduct, ProductRow } from "@/lib/season-launch";
import { INCLUDED, landed, minOrder, optionsFor, priceAt, yearsPlan } from "@/lib/supplier-options";

/** Coût réel d'une trousse et choix du fournisseur (JP, 22 déc. 2026 : « d'après ce qu'on met, le prix final »). */

const cash = (c: number | null) => (c === null ? "—" : (c / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD" }));
/** Les articles de l'uniforme, comparés sur plusieurs saisons sans la boîte ni les cadeaux. */
const UNIFORM = ["chandail", "impression", "short", "bas"];

export function SupplierChoices({ product, order, choose }: { product: LaunchProduct; order: number; choose: (optionId: string) => void }) {
  const options = optionsFor(product.id);
  if (!options.length) return null;
  return (
    <ul className="sl-sup" aria-label={`Fournisseurs trouvés pour ${product.name}`}>
      {options.map((x) => {
        const price = priceAt(x, order);
        const on = product.supplier === x.supplier && product.url === x.url;
        return (
          <li key={x.id} data-on={on || undefined}>
            <div>
              <strong>{x.supplier}</strong>
              <span>{x.what}</span>
              <small>{x.trust}</small>
              <small>{x.watch}</small>
              {x.postCents ? <small>Envoi à la famille par Postes Canada : environ {cash(x.postCents)}.</small> : null}
              {order > 0 && order < minOrder(x) ? <small className="sl-warn">Minimum {minOrder(x)}, tu en commandes {order}.</small> : null}
              <a href={x.url} target="_blank" rel="noreferrer">
                Voir la fiche <ExternalLink size={12} aria-hidden />
              </a>
            </div>
            <div className="sl-amt">
              {price === null ? (
                <em>prix à demander</em>
              ) : (
                <>
                  <small>{cash(price)} à l&apos;achat</small>
                  <b>{cash(landed({ priceCents: price, shipCents: x.shipCents, duty: x.duty }).totalCents)} rendu ici</b>
                </>
              )}
              <button type="button" className="admin-btn-ghost" disabled={on} onClick={() => choose(x.id)}>
                {on ? "Choisi" : "Choisir"}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function BoxSimulationTable({ rows, girls, current, choose }: { rows: BoxSimulation[]; girls: number; current: string | null; choose: (id: string) => void }) {
  if (!rows.length) return null;
  return (
    <>
      <h3 className="sl-h3">La boîte de cette saison, pour {girls} joueuses</h3>
      <ul className="sl-sup" style={{ padding: 0 }}>
        {rows.map((r) => {
          const on = r.id === current;
          return (
            <li key={r.id} data-on={on || undefined}>
              <div>
                <strong>{r.label}</strong>
                <span>
                  {cash(r.girlCents)} par fille, dont {cash(r.boxCents)} la boîte{r.postCents ? ` et ${cash(r.postCents)} l'envoi` : ""}
                </span>
                <small>
                  {r.ordered} à commander, {dollars(r.totalCents)} en tout{r.estimate ? ". Estimation, pas un prix de fournisseur" : ""}
                </small>
              </div>
              <div className="sl-amt">
                <span>
                  Il reste <b>{dollars(r.leftCents)}</b>
                </span>
                <button type="button" className="admin-btn-ghost" style={{ minHeight: 44 }} aria-pressed={on} disabled={on} onClick={() => choose(r.id)}>
                  {on ? "Choisie" : "Choisir"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="sl-note">Transport, douane, taxes et Postes Canada compris. Prix publics pour une boîte à notre taille à confirmer. En choisir une change tout le budget ; tu peux revenir en arrière quand tu veux.</p>
    </>
  );
}

export function KitCost({ products, deliveryCents, girls, rows }: { rows: ProductRow[]; products: LaunchProduct[]; deliveryCents: number | null; girls: number }) {
  const [perSeason, setPerSeason] = useState(String(girls));
  const [seasons, setSeasons] = useState("6");
  const items = products.filter((p) => p.for === "joueuse");
  const total = items.reduce((s, p) => s + (p.unitCents ?? 0), 0) + (deliveryCents ?? 0);
  const missing = [...items.filter((p) => p.unitCents === null).map((p) => p.name), ...(deliveryCents === null ? ["Livraison"] : [])];
  const ordered = rows.filter((r) => r.product.for === "joueuse").reduce((s, r) => s + (r.costCents ?? 0), 0);
  const n = (s: string, max: number) => Math.min(max, Math.max(0, Math.round(Number(s) || 0)));
  const plan = yearsPlan(products, UNIFORM, n(perSeason, 5000), n(seasons, 20));
  return (
    <>
      <h3 className="sl-h3">Ce que reçoit une joueuse, et ce que ça nous coûte vraiment</h3>
      <table className="sl-kit">
        <thead>
          <tr>
            <th>Article</th>
            <th data-wide>Achat</th>
            <th data-wide>Transport</th>
            <th data-wide>Douane</th>
            <th data-wide>Taxes</th>
            <th>Coût final</th>
          </tr>
        </thead>
        <tbody>
          {items.map((p) => {
            const l = p.buy ? landed(p.buy) : null;
            return (
              <tr key={p.id}>
                <td>
                  {p.name}
                  {p.estimate && p.unitCents !== null ? <em className="sl-est">estimation</em> : null}
                </td>
                <td data-wide>{l ? cash(l.priceCents) : ""}</td>
                <td data-wide>{l ? cash(l.shipCents) : ""}</td>
                <td data-wide>{l ? cash(l.dutyCents) : ""}</td>
                <td data-wide>{l ? cash(l.taxCents) : ""}</td>
                <td>{p.unitCents === 0 && p.note === INCLUDED ? "compris" : cash(p.unitCents)}</td>
              </tr>
            );
          })}
          <tr>
            <td>Livraison</td>
            <td data-wide /><td data-wide /><td data-wide /><td data-wide />
            <td>{cash(deliveryCents)}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td>{missing.length ? "Au moins, par joueuse" : "Par joueuse"}</td>
            <td data-wide /><td data-wide /><td data-wide /><td data-wide />
            <td>{cash(total)}</td>
          </tr>
          <tr>
            <td>Pour {girls} joueuses</td>
            <td data-wide /><td data-wide /><td data-wide /><td data-wide />
            <td>{dollars(total * girls)}</td>
          </tr>
          <tr>
            <td>À payer aux fournisseurs, avec 10 % de réserve</td>
            <td data-wide /><td data-wide /><td data-wide /><td data-wide />
            <td>{dollars(ordered)}</td>
          </tr>
        </tfoot>
      </table>
      {missing.length ? <p className="sl-warn">Prix encore inconnu : {missing.join(", ")}.</p> : null}
      <p className="sl-note">Prix publics, pas des soumissions. Le transport est une hypothèse, à remplacer par le vrai montant.</p>

      <h3 className="sl-h3">L&apos;uniforme sur plusieurs saisons</h3>
      <div className="sl-grid">
        <label className="sl-f">
          <span>Joueuses par saison</span>
          <input className="admin-input" inputMode="numeric" value={perSeason} onChange={(e) => setPerSeason(e.target.value)} />
        </label>
        <label className="sl-f">
          <span>Nombre de saisons</span>
          <input className="admin-input" inputMode="numeric" value={seasons} onChange={(e) => setSeasons(e.target.value)} />
        </label>
      </div>
      <p>
        <strong>{dollars(plan.totalCents)}</strong> pour {plan.bought} uniformes, soit {cash(plan.perGirlCents)} chacun{plan.missing.length ? `, sans compter : ${plan.missing.join(", ")}` : ""}.
      </p>
      <p className="sl-note">Chandail, prénom et numéro, short, bas. La réserve de 10 % est achetée une fois par couleur, puis reprise l&apos;année d&apos;après.</p>
    </>
  );
}
