"use client";

import { CalendarClock, ClipboardList, FlaskConical, Globe, Handshake, LifeBuoy, Settings, MessageSquareQuote, House,
  Images, LogOut, Menu, MessageSquareHeart, Receipt, Star, TrendingUp, Trophy, Users, Video, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { openFamilyPage } from "@/lib/open-family-page";

/** Navigation de l'app famille (JP, 17 nov. 2026) : comme une application, une barre d'onglets en bas sur
 *  téléphone (Accueil, Horaire, Progression, Matchs, Plus) et les mêmes onglets en haut sur ordinateur, « Plus » rangé par groupes. Mêmes adresses
 *  /compte/… qu'avant : les liens déjà envoyés par courriel continuent de marcher. */

export type FamilyTab = { href: string; label: string; icon: LucideIcon; main: boolean; group: FamilyGroup };
export type FamilyGroup = "Ma fille" | "À la maison et récompenses" | "Parrainage et avis" | "Ma famille et mon compte" | "Aide";

/** Regroupé par thème (JP, 16 déc. 2026 : « mets ensemble ce qui va ensemble, digeste et facile à naviguer »).
 *  En bas sur téléphone : Accueil, Horaire, Progression, Matchs, puis « Plus » rangé par groupes. Mêmes adresses. */
export const FAMILY_TABS: FamilyTab[] = [
  { href: "/compte/espace", label: "Accueil", icon: House, main: true, group: "Ma fille" },
  { href: "/compte/horaire", label: "Horaire", icon: CalendarClock, main: true, group: "Ma fille" },
  { href: "/compte/progression", label: "Progression", icon: TrendingUp, main: true, group: "Ma fille" },
  { href: "/compte/matchs", label: "Matchs", icon: Video, main: true, group: "Ma fille" },
  { href: "/compte/tournois", label: "Tournois", icon: Trophy, main: false, group: "Ma fille" },
  { href: "/compte/galerie", label: "Galerie photo", icon: Images, main: false, group: "Ma fille" },
  { href: "/compte/fiche", label: "Fiche joueuse", icon: ClipboardList, main: false, group: "Ma fille" },
  { href: "/compte/lab", label: "Valkyria Lab", icon: FlaskConical, main: false, group: "À la maison et récompenses" },
  { href: "/compte/points", label: "Points et championnes", icon: Star, main: false, group: "À la maison et récompenses" },
  { href: "/compte/recommandations", label: "Parrainer une amie", icon: Handshake, main: false, group: "Parrainage et avis" },
  { href: "/compte/avis", label: "Donner votre avis", icon: MessageSquareQuote, main: false, group: "Parrainage et avis" },
  { href: "/compte/idees", label: "Boîte à suggestions", icon: MessageSquareHeart, main: false, group: "Parrainage et avis" },
  { href: "/compte/enfants", label: "Mes enfants", icon: Users, main: false, group: "Ma famille et mon compte" },
  { href: "/compte/factures", label: "Programmes et factures", icon: Receipt, main: false, group: "Ma famille et mon compte" },
  { href: "/compte/reglages", label: "Mon compte", icon: Settings, main: false, group: "Ma famille et mon compte" },
  { href: "/compte/aide", label: "Nous joindre", icon: LifeBuoy, main: false, group: "Aide" }
];

const GROUPS: FamilyGroup[] = ["Ma fille", "À la maison et récompenses", "Parrainage et avis", "Ma famille et mon compte", "Aide"];

function isActive(path: string, href: string) {
  return path === href || path.startsWith(`${href}/`) || (href === "/compte/progression" && path.startsWith("/compte/bulletin")) || (href === "/compte/points" && path.startsWith("/compte/championne"));
}

/** Les onglets ne se préchargent pas (JP, 16 déc. 2026 : chaque page de l'espace famille interroge la base ; précharger
 *  10 onglets à chaque visite multipliait la charge et a ralenti Supabase quand 80 familles sont arrivées en même temps). */
export function FamilyAppNav() {
  const path = usePathname() ?? "";
  // Le menu « Plus » se referme tout seul quand on change de page.
  const [moreAt, setMoreAt] = useState<string | null>(null);
  const more = moreAt === path;
  const setMore = (v: boolean | ((b: boolean) => boolean)) => setMoreAt((typeof v === "function" ? v(more) : v) ? path : null);
  const moreActive = FAMILY_TABS.some((t) => !t.main && isActive(path, t.href));

  const logout = async () => {
    await fetch("/api/compte/connexion", { method: "DELETE" }).catch(() => null);
    openFamilyPage("/compte");
  };

  return (
    <>
      <nav aria-label="Espace famille" className="fam-tabs">
        {FAMILY_TABS.filter((t) => t.main).map((t) => (
          <Link key={t.href} href={t.href} prefetch={false} className="fam-tab" data-active={isActive(path, t.href) || undefined} aria-current={isActive(path, t.href) ? "page" : undefined}>
            <t.icon strokeWidth={1.75} aria-hidden />
            {t.label}
          </Link>
        ))}
        <button type="button" className="fam-tab" data-active={moreActive || more || undefined} aria-expanded={more} onClick={() => setMore((v) => !v)}>
          <Menu strokeWidth={1.75} aria-hidden />
          Plus
        </button>
      </nav>

      <nav aria-label="Espace famille" className="fam-bottom">
        {FAMILY_TABS.filter((t) => t.main).map((t) => (
          <Link key={t.href} href={t.href} prefetch={false} data-active={isActive(path, t.href) || undefined} aria-current={isActive(path, t.href) ? "page" : undefined}>
            <t.icon strokeWidth={1.75} aria-hidden />
            {t.label}
          </Link>
        ))}
        <button type="button" data-active={moreActive || more || undefined} aria-expanded={more} onClick={() => setMore((v) => !v)}>
          <Menu strokeWidth={1.75} aria-hidden />
          Plus
        </button>
      </nav>

      {more ? (
        <div className="fam-sheet" role="dialog" aria-label="Plus" onClick={() => setMore(false)}>
          <div className="fam-sheet__panel" onClick={(e) => e.stopPropagation()}>
            {GROUPS.map((g) => {
              const items = FAMILY_TABS.filter((t) => !t.main && t.group === g);
              return (
                <div key={g} className="fam-sheet__group">
                  <p className="fam-sheet__title">{g}</p>
                  {items.map((t) => (
                    <Link key={t.href} href={t.href} prefetch={false} data-active={isActive(path, t.href) || undefined}>
                      <t.icon strokeWidth={1.75} aria-hidden />
                      {t.label}
                    </Link>
                  ))}
                  {g === "Aide" ? (
                    <>
                      <Link href="/">
                        <Globe strokeWidth={1.75} aria-hidden />
                        Site de l&apos;académie
                      </Link>
                      <button type="button" onClick={logout}>
                        <LogOut strokeWidth={1.75} aria-hidden />
                        Se déconnecter
                      </button>
                    </>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </>
  );
}
