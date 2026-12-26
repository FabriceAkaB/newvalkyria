import { ACCOUNT_KITS } from "@/lib/brand-identity";
import { FOLLOWER_NETWORKS, type FollowerNetwork } from "@/lib/marketing-posts-core";
import { listChannelStats } from "@/lib/marketing-posts";
import { bioLink, profileUrl } from "@/lib/personal-brand";
import { getBrand } from "@/lib/personal-brand-repo";
import { listBoardPosts } from "@/lib/social-board-repo";
import { connectionStatuses, readLiveProfiles, type ConnectionStatus } from "@/lib/social-connect";
import { approvalKey, isApproved, normalizeProposal, PROFILE_BIO_LIMIT, stateOf, type LiveProfile, type PlannedProfile, type ProfileCard, type ProfileProposal } from "@/lib/social-profiles";
import { PERSO_ID, type SocialScope } from "@/lib/social-scope";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

/** Nos pages : à quoi ressemble chaque profil, et l'accord de JP avant de mettre le sien en place. Règles : social-profiles.ts. */
const KEY = "mes_pages";
const BUCKET = "documents";
const db = () => getSupabaseAdminClient() as any;
const idOf = (n: FollowerNetwork) => (n === "instagram" || n === "facebook" ? "meta" : n);

export async function getProposal(): Promise<ProfileProposal | null> {
  const { data, error } = await db().from("app_settings").select("value").eq("club_id", PERSO_ID).eq("key", KEY).maybeSingle();
  if (error) throw new Error("Lecture de tes profils impossible pour l'instant : réessaie.");
  return data?.value ? normalizeProposal(JSON.parse(data.value)) : null;
}

export async function saveProposal(p: ProfileProposal): Promise<void> {
  const { error } = await db().from("app_settings").upsert({ club_id: PERSO_ID, key: KEY, value: JSON.stringify(p), updated_at: new Date().toISOString() }, { onConflict: "club_id,key" });
  if (error) throw new Error(error.message);
}

async function mustGet(): Promise<ProfileProposal> {
  const p = await getProposal();
  if (!p) throw new Error("Aucun profil à approuver.");
  return p;
}

/** L'accord vaut pour ce que JP avait à l'écran : si ça a changé entre-temps, il regarde d'abord la nouvelle version. */
export async function approveProfile(network: FollowerNetwork, key: string, approved: boolean): Promise<void> {
  const p = await mustGet();
  if (approved) {
    if (approvalKey(p, network) !== key) throw new Error("Ce profil a changé depuis l'ouverture de la page : recharge-la et regarde-le de nouveau.");
    p.approved[network] = { at: new Date().toISOString(), key };
  } else delete p.approved[network];
  await saveProposal(p);
}

/** `network` vide = le nom affiché, le même partout. */
export async function saveProfileText(network: FollowerNetwork | null, text: string): Promise<void> {
  const p = await mustGet();
  if (network) {
    if ([...text].length > PROFILE_BIO_LIMIT[network]) throw new Error(`Trop long : ${PROFILE_BIO_LIMIT[network]} caractères au maximum.`);
    p.bios[network] = text;
  } else p.name = text.slice(0, 30); // 30 : la limite de TikTok, la plus courte
  await saveProposal(p);
}

async function signed(paths: string[]): Promise<Map<string, string>> {
  if (!paths.length) return new Map();
  const { data } = await db().storage.from(BUCKET).createSignedUrls(paths, 3600);
  return new Map((data ?? []).filter((d: any) => d.signedUrl).map((d: any) => [d.path, d.signedUrl]));
}

function academyPlan(n: FollowerNetwork): { url: string; planned: PlannedProfile } | null {
  const k = ACCOUNT_KITS.find((x) => x.id === n);
  if (!k) return null;
  const field = (re: RegExp) => k.fields.find((f) => re.test(f.label))?.value ?? "";
  const handle = n === "facebook" ? null : (k.url.split("/").pop() ?? "").replace(/^@/, "");
  const banner = n === "youtube" ? "/brand/reseaux/youtube-banniere.jpg" : n === "facebook" ? "/brand/reseaux/facebook-couverture.jpg" : null;
  return { url: k.url, planned: { name: field(/^Nom/), handle, bio: field(/^(Bio|Intro|Description)/), link: k.link, photo: "/brand/reseaux/photo-profil.png", banner } };
}

async function liveOf(scope: SocialScope, statuses: ConnectionStatus[]) {
  const live: Partial<Record<FollowerNetwork, LiveProfile>> = {};
  const failed = new Set<string>();
  await Promise.all(
    statuses.filter((s) => s.connected).map(async (s) => {
      try {
        Object.assign(live, await Promise.race([readLiveProfiles(s.id, scope), new Promise<never>((_, no) => setTimeout(() => no(new Error("trop long")), 8_000))]));
      } catch {
        failed.add(s.id);
      }
    })
  );
  return { live, failed };
}

export async function getProfileCards(scope: SocialScope): Promise<{ cards: ProfileCard[]; proposal: ProfileProposal | null }> {
  const statuses = await connectionStatuses(scope);
  const [{ live, failed }, stats, posts, proposal, brand] = await Promise.all([
    liveOf(scope, statuses),
    listChannelStats(scope),
    listBoardPosts(scope),
    scope === "perso" ? getProposal() : null,
    scope === "perso" ? getBrand() : null
  ]);
  const since = new Date(Date.now() - 365 * 86_400_000).toISOString();
  const files = proposal ? await signed([proposal.photo, ...Object.values(proposal.banners)].filter((x): x is string => !!x)) : new Map<string, string>();
  const cards = FOLLOWER_NETWORKS.map((network): ProfileCard => {
    const connected = !!statuses.find((s) => s.id === idOf(network))?.connected;
    const academy = scope === "academie" ? academyPlan(network) : null;
    const handle = brand?.handles[network] ?? null;
    const planned: PlannedProfile | null = proposal
      ? {
          name: proposal.name,
          handle: proposal.handle,
          bio: proposal.bios[network] ?? "",
          link: bioLink(network),
          photo: files.get(proposal.photo ?? "") ?? null,
          banner: files.get(proposal.banners[network] ?? "") ?? null
        }
      : (academy?.planned ?? null);
    const seen = live[network] ?? null;
    // TikTok ne donne pas l'identifiant avec nos permissions : on prend celui noté dans Ma marque ou la charte.
    const liveCard = seen ? { ...seen, handle: seen.handle ?? handle ?? academy?.planned.handle ?? null } : null;
    const readings = stats.filter((s) => s.channel === network && s.followers !== null);
    const card = {
      scope,
      network,
      url: scope === "academie" ? (academy?.url ?? null) : handle ? profileUrl(network, handle) : null,
      connected,
      followers: readings.at(-1)?.followers ?? null,
      live: liveCard,
      liveFailed: failed.has(idOf(network)),
      planned,
      thumbs: posts
        // Seulement l'année qui vient de passer : les vieilles vidéos mises en privé ne sont plus sur la page.
        .filter((p) => p.network === network && p.thumbnail_url && String(p.posted_at ?? p.posted_on) >= since)
        .sort((a, b) => String(b.posted_at ?? b.posted_on).localeCompare(String(a.posted_at ?? a.posted_on)))
        .slice(0, 6)
        .map((p) => ({ url: p.url ?? null, image: p.thumbnail_url as string }))
    };
    return { ...card, state: stateOf(scope, !!proposal && isApproved(proposal, network), card) };
  });
  return { cards, proposal };
}
