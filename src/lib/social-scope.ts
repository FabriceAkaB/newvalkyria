import { CLUB_ID } from "@/lib/club";

/** À qui appartiennent les réseaux qu'on regarde (JP, 25 déc. 2026 : « le même système pour mon compte personnel ») :
 *  l'académie, ou la marque personnelle de JP (JP Coach). Chaque tiroir a son identifiant dans marketing_posts,
 *  marketing_channel_stats et app_settings : les deux ne se mélangent jamais, ni dans les chiffres ni dans les clés.
 *  Les vidéos à tourner restent dans jp_video_shoots, séparées par la colonne `account`. Fichier pur. */
export type SocialScope = "academie" | "perso";

export const PERSO_ID = "jp-coach";
export const scopeId = (s: SocialScope) => (s === "perso" ? PERSO_ID : CLUB_ID);
export const scopeAccount = (s: SocialScope): "newvalkyria" | "jpcoach" => (s === "perso" ? "jpcoach" : "newvalkyria");
/** L'adresse du tableau de bord ; ses pages « publications » et « branchements » sont dessous. */
export const scopeHome = (s: SocialScope) => (s === "perso" ? "/admin/moi/marque" : "/admin/contenu/tableau");
export const isScope = (x: unknown): x is SocialScope => x === "academie" || x === "perso";
