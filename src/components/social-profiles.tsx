"use client";

import { Check, ExternalLink, Pencil, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { BrandCopy } from "@/components/brand-copy";
import { ChannelIcon } from "@/components/channel-icon";
import { Msg, ScopeProvider, useBoardAction } from "@/components/social-board";
import { NETWORKS } from "@/lib/marketing-posts-core";
import { approvalKey, PROFILE_BIO_LIMIT, profileGaps, STATE_LABEL, type LiveProfile, type PlannedProfile, type ProfileCard, type ProfileProposal } from "@/lib/social-profiles";
import { scopeHome } from "@/lib/social-scope";

const nf = new Intl.NumberFormat("fr-CA");
const labelOf = (n: string) => NETWORKS.find((x) => x.id === n)?.label ?? n;
const showLink = (l: string) => l.replace(/^https?:\/\/(www\.)?/, "").replace(/\?.*$/, "");

/** La page telle qu'on la voit sur le réseau : bannière, photo ronde, nom, chiffres, texte, lien, dernières vidéos. */
function Preview({ card, look, planned }: { card: ProfileCard; look: LiveProfile | PlannedProfile; planned: boolean }) {
  const wide = card.network === "youtube" || card.network === "facebook";
  return (
    <div className="sp-phone" data-wide={wide}>
      {wide ? (
        // eslint-disable-next-line @next/next/no-img-element
        <div className="sp-banner" data-net={card.network} data-full={planned && card.network === "youtube"}>{look.banner ? <img src={look.banner} alt="" referrerPolicy="no-referrer" /> : <span>Aucune bannière</span>}</div>
      ) : null}
      <div className="sp-id">
        {look.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="sp-photo" src={look.photo} alt="" referrerPolicy="no-referrer" />
        ) : (
          <span className="sp-photo sp-photo-none"><UserRound size={28} strokeWidth={1.5} aria-hidden /></span>
        )}
        <div>
          <strong>{look.name || "Sans nom"}</strong>
          {look.handle ? <span>@{look.handle}</span> : null}
          <span className="sp-count">{card.followers === null ? "— abonnés" : `${nf.format(card.followers)} abonné${card.followers > 1 ? "s" : ""}`}</span>
        </div>
      </div>
      {look.bio ? <p className="sp-bio">{look.bio}</p> : <p className="sp-bio sp-none">{look.bio === null ? `${labelOf(card.network)} ne nous donne pas le texte de présentation.` : "Aucun texte de présentation."}</p>}
      {look.link ? <p className="sp-link">{showLink(look.link)}</p> : null}
      {card.thumbs.length ? (
        <div className="sp-thumbs">
          {card.thumbs.map((t) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={t.image} src={t.image} alt="" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
          ))}
        </div>
      ) : (
        <p className="sp-novideo">Aucune vidéo récente</p>
      )}
    </div>
  );
}

function BioEditor({ card, done }: { card: ProfileCard; done: () => void }) {
  const { busy, msg, run } = useBoardAction();
  const [text, setText] = useState(card.planned?.bio ?? "");
  const limit = PROFILE_BIO_LIMIT[card.network];
  const size = [...text.trim()].length;
  return (
    <form
      className="sp-edit"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run({ action: "profile-text", network: card.network, text }, () => "Enregistré.")) done();
      }}
    >
      <label htmlFor={`bio-${card.network}`}>Texte de présentation</label>
      <textarea id={`bio-${card.network}`} className="sb-input" rows={card.network === "youtube" ? 8 : 4} value={text} onChange={(e) => setText(e.target.value)} />
      <small data-over={size > limit}>{size} / {limit} caractères</small>
      <div className="sp-actions">
        <button type="submit" className="sb-btn sb-btn-primary" disabled={busy || size < 2 || size > limit}>{busy ? "Un instant…" : "Enregistrer"}</button>
        <button type="button" className="sb-btn" onClick={done}>Annuler</button>
      </div>
      <Msg msg={msg} />
    </form>
  );
}

function Card({ card, proposal }: { card: ProfileCard; proposal: ProfileProposal | null }) {
  const perso = card.scope === "perso";
  const [view, setView] = useState<"live" | "planned">(perso || !card.live ? "planned" : "live");
  const [editing, setEditing] = useState(false);
  const { busy, msg, run } = useBoardAction();
  const look = view === "live" ? card.live : card.planned;
  const gaps = profileGaps(card);
  const approved = card.state === "approuve" || card.state === "en-place";
  const name = labelOf(card.network);
  return (
    <article className="sb-card sp-card">
      <header className="sp-top">
        <ChannelIcon id={card.network} size={30} />
        <h3>{name}</h3>
        {perso ? <span className="sp-state" data-state={card.state}>{STATE_LABEL[card.state]}</span> : null}
      </header>
      {card.live && card.planned ? (
        <div className="sp-switch" role="group" aria-label={`Version de la page ${name}`}>
          <button type="button" aria-pressed={view === "live"} onClick={() => setView("live")}>En ce moment</button>
          <button type="button" aria-pressed={view === "planned"} onClick={() => setView("planned")}>{perso ? "Proposé" : "Prévu"}</button>
        </div>
      ) : (
        <p className="sb-muted">
          {card.liveFailed ? `${name} n'a pas répondu : voici ce qui est prévu.` : card.connected ? "Voici ce qui est prévu." : "Pas encore branché : voici ce qui est prévu, pas la vraie page."}
        </p>
      )}
      {look ? <Preview card={card} look={look} planned={view === "planned"} /> : <p className="sb-empty">Rien à montrer pour l&apos;instant.</p>}
      {gaps.length ? (
        <ul className="sp-gaps">
          {gaps.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      ) : null}
      {editing ? <BioEditor card={card} done={() => setEditing(false)} /> : null}
      <div className="sp-actions">
        {perso && proposal && !editing ? (
          <>
            <button
              type="button"
              className={approved ? "sb-btn" : "sb-btn sb-btn-primary"}
              disabled={busy || (!approved && view !== "planned")}
              onClick={() => run({ action: "profile-approve", network: card.network, key: approvalKey(proposal, card.network), approved: !approved }, () => (approved ? "Accord retiré." : "Approuvé."))}
            >
              {approved ? null : <Check size={15} strokeWidth={2} aria-hidden />}
              {approved ? "Retirer mon accord" : "J'approuve"}
            </button>
            <button type="button" className="sb-btn" onClick={() => setEditing(true)}><Pencil size={14} strokeWidth={1.75} aria-hidden />Changer le texte</button>
          </>
        ) : null}
        {look?.bio ? <BrandCopy text={look.bio} /> : null}
        {card.url ? (
          <a className="sb-btn" href={card.url} target="_blank" rel="noreferrer"><ExternalLink size={14} strokeWidth={1.75} aria-hidden />Voir la vraie page</a>
        ) : null}
      </div>
      <Msg msg={msg} />
    </article>
  );
}

/** Le nom affiché, le même sur les quatre réseaux. Le changer redemande l'accord partout. */
function NameForm({ name }: { name: string }) {
  const { busy, msg, run } = useBoardAction();
  const [text, setText] = useState(name);
  const size = [...text.trim()].length;
  return (
    <div>
      <form
        className="sp-name"
        onSubmit={(e) => {
          e.preventDefault();
          void run({ action: "profile-text", network: null, text }, () => "Nom changé partout.");
        }}
      >
        <label>
          Nom affiché partout
          <input className="sb-input" value={text} maxLength={30} onChange={(e) => setText(e.target.value)} />
        </label>
        <button type="submit" className="sb-btn" disabled={busy || size < 2 || text.trim() === name}>{busy ? "Un instant…" : "Enregistrer le nom"}</button>
      </form>
      <Msg msg={msg} />
    </div>
  );
}

function Group({ id, title, note, cards, proposal, connect }: { id: string; title: string; note: string; cards: ProfileCard[]; proposal: ProfileProposal | null; connect: string | null }) {
  return (
    <section id={id} className="sp-group">
      <header>
        <h2>{title}</h2>
        <p className="sb-muted">
          {note} {connect ? <Link className="sb-link" href={connect}>Brancher un réseau</Link> : null}
        </p>
      </header>
      {proposal ? <NameForm key={proposal.name} name={proposal.name} /> : null}
      <div className="sp-grid">
        {cards.map((c) => (
          <Card key={`${c.scope}-${c.network}-${c.planned?.bio ?? ""}`} card={c} proposal={proposal} />
        ))}
      </div>
    </section>
  );
}

/** Nos pages : l'académie, puis JP Coach (JP seulement), avec l'accord de JP réseau par réseau. */
export function SocialProfiles({ academy, perso, proposal }: { academy: ProfileCard[]; perso: ProfileCard[] | null; proposal: ProfileProposal | null }) {
  const waiting = perso?.filter((c) => c.state === "a-approuver").length ?? 0;
  const mine = perso ? (
    <ScopeProvider scope="perso">
      <Group id="jp-coach" title="Tes pages à toi" note={waiting ? `${waiting} à approuver.` : "Tout est approuvé."} cards={perso} proposal={proposal} connect={`${scopeHome("perso")}/branchements`} />
    </ScopeProvider>
  ) : null;
  return (
    <>
      {waiting ? mine : null}
      <Group id="academie" title="Les pages de l'académie" note="« En ce moment » est lu chez le réseau ; « Prévu » vient de la charte." cards={academy} proposal={null} connect={perso ? `${scopeHome("academie")}/branchements` : null} />
      {waiting ? null : mine}
    </>
  );
}
