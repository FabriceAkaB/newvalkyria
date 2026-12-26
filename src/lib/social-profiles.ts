import { FOLLOWER_NETWORKS, type FollowerNetwork } from "@/lib/marketing-posts-core";
import type { SocialScope } from "@/lib/social-scope";

/** Nos pages (JP, 25 déc. 2026 : « un endroit où je vois à quoi ressemble chacune de mes pages, l'académie et la perso »,
 *  puis « fais-moi approuver les profils avant de les mettre »). Deux choses à ne jamais confondre : ce que le réseau
 *  montre vraiment (lu chez lui) et ce qui est prévu (la charte, ou la proposition de JP Coach). Fichier pur. */

/** Ce que le réseau montre en ce moment. Un champ qu'il ne donne pas reste vide, jamais deviné. */
export interface LiveProfile {
  name: string | null;
  handle: string | null;
  bio: string | null;
  link: string | null;
  photo: string | null;
  banner: string | null;
}

/** Ce qu'on veut y mettre. */
export interface PlannedProfile {
  name: string;
  handle: string | null;
  bio: string;
  link: string | null;
  photo: string | null;
  banner: string | null;
}

export type ProfileState = "a-approuver" | "approuve" | "en-place" | "charte";

export interface ProfileCard {
  scope: SocialScope;
  network: FollowerNetwork;
  /** Adresse de la vraie page, si elle existe. */
  url: string | null;
  connected: boolean;
  followers: number | null;
  live: LiveProfile | null;
  /** Le réseau est branché, mais n'a pas répondu cette fois-ci. */
  liveFailed: boolean;
  planned: PlannedProfile | null;
  thumbs: { url: string | null; image: string }[];
  state: ProfileState;
}

/** La proposition de JP Coach, gardée en base (dépôt public) : app_settings « mes_pages ». */
export interface ProfileProposal {
  name: string;
  handle: string;
  bios: Partial<Record<FollowerNetwork, string>>;
  photo: string | null;
  banners: Partial<Record<FollowerNetwork, string>>;
  approved: Partial<Record<FollowerNetwork, { at: string; key: string }>>;
}

const str = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\r/g, "").trim().slice(0, max) : "");

export function normalizeProposal(raw: unknown): ProfileProposal | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const name = str(r.name, 60);
  if (!name) return null;
  const out: ProfileProposal = { name, handle: str(r.handle, 60).replace(/^@/, ""), bios: {}, photo: str(r.photo, 300) || null, banners: {}, approved: {} };
  for (const n of FOLLOWER_NETWORKS) {
    const bio = str(r.bios?.[n], 1000);
    if (bio) out.bios[n] = bio;
    const banner = str(r.banners?.[n], 300);
    if (banner) out.banners[n] = banner;
    const a = r.approved?.[n];
    if (a && typeof a.at === "string" && typeof a.key === "string") out.approved[n] = { at: a.at, key: a.key };
  }
  return out;
}

/** Ce que JP a sous les yeux quand il approuve : un mot ou une image changés après, et il faut approuver de nouveau. */
export const approvalKey = (p: ProfileProposal, n: FollowerNetwork) => [p.name, p.handle, p.bios[n] ?? "", p.photo ?? "", p.banners[n] ?? ""].join("|");
export const isApproved = (p: ProfileProposal, n: FollowerNetwork) => p.approved[n]?.key === approvalKey(p, n);

const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").replace(/\s+/g, " ").trim().toLowerCase() === (b ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** Les écarts entre la vraie page et ce qui est prévu, seulement sur ce que le réseau nous dit. */
export function profileGaps(card: Pick<ProfileCard, "live" | "planned">): string[] {
  const { live, planned } = card;
  if (!live || !planned) return [];
  const gaps: string[] = [];
  if (live.name && !same(live.name, planned.name)) gaps.push(`Le nom affiché est « ${live.name} », prévu « ${planned.name} ».`);
  if (live.handle && planned.handle && !same(live.handle, planned.handle)) gaps.push(`L'identifiant est @${live.handle}, prévu @${planned.handle}.`);
  if (live.bio !== null && !same(live.bio, planned.bio)) gaps.push(live.bio.trim() ? "Le texte de présentation n'est pas celui qui est prévu." : "Le texte de présentation est vide.");
  return gaps;
}

export function stateOf(scope: SocialScope, approved: boolean, card: Pick<ProfileCard, "live" | "planned">): ProfileState {
  if (scope === "academie") return "charte";
  if (!approved) return "a-approuver";
  return card.live && card.live.bio !== null && !profileGaps(card).length ? "en-place" : "approuve";
}

export const STATE_LABEL: Record<ProfileState, string> = {
  "a-approuver": "À approuver",
  approuve: "Approuvé, à mettre en place",
  "en-place": "En place",
  charte: "Charte de l'académie"
};

/** Longueur maximale du texte de présentation, réseau par réseau. */
export const PROFILE_BIO_LIMIT: Record<FollowerNetwork, number> = { instagram: 150, facebook: 101, youtube: 1000, tiktok: 80 };
