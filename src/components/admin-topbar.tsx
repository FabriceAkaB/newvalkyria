"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Apple, Archive, Check, ChevronsUpDown, BookOpen, Brain, BriefcaseBusiness, CalendarCheck, CalendarDays, Camera, ChartColumn, ChartLine, ChevronRight, Clapperboard,
  ClipboardCheck, School, Tent, Download, Dumbbell, Eye, FlaskConical, GraduationCap, Handshake, History, House, LayoutGrid, ListChecks, LogOut, Mail, MapPin, MapPinned,
  Medal, Megaphone, MessageSquareHeart, Mic, Gauge, RefreshCw, Repeat, Rocket, Route, Search, Shirt, ShieldCheck, ShoppingBag, Sun, Tag, Target, Ticket, TrendingUp, Trophy,
  UserRound, Users, UsersRound, Wallet, PiggyBank, type LucideIcon
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { AdminPageHeader, AdminTabs, AdminViews } from "@/components/admin-page-header";
import { AdminThemeToggle } from "@/components/admin-theme-toggle";
import { ADMIN_NAV, SPACE_HINT, SPACE_HOME, SPACE_LABEL, TODAY_HUB, findActive, resolveHref, searchPages, seasonFromPath, spaceOfHub, visibleTabs, type AdminHub, type AdminNavIcon, type AdminSpace } from "@/lib/admin-nav";

/* Icônes Lucide (charte docs/DESIGN_ADMIN.md) : une icône propre à chaque hub, sinon celle de son type. */
const BY_TYPE: Record<AdminNavIcon, LucideIcon> = {
  home: House, list: ListChecks, users: Users, gauge: Gauge, grid: LayoutGrid, flask: FlaskConical, shield: ShieldCheck, tag: Tag,
  bag: ShoppingBag, calendar: CalendarDays, chart: ChartColumn, user: UserRound, sun: Sun, chevron: ChevronRight, mail: Mail, archive: Archive
};
const BY_HUB: Record<string, LucideIcon> = {
  aujourdhui: Sun, mandalart: Target, saison: Users, essais: ClipboardCheck, "parcours-client": Route, uniformes: Shirt, garcons: UsersRound,
  lieux: MapPin, camps: Tent, parascolaire: School, tournois: Medal, monclubsportif: RefreshCw, communications: Mail, voix: MessageSquareHeart, marketing: Megaphone, revenus: Wallet, "ma-paie": PiggyBank, "dossier-financier": ShieldCheck, lancement: Rocket, "calendrier-preliminaire": CalendarDays,
  equipe: BriefcaseBusiness, partenaires: Handshake, matchs: Ticket, coaching: CalendarCheck, pratiques: CalendarDays, "nos-matchs": Trophy,
  methode: BookOpen, exercices: Dumbbell, progression: TrendingUp, "valkyria-lab": FlaskConical, "suivi-educateurs": GraduationCap,
  contenu: Clapperboard, "contenu-captation": Camera, "contenu-entrevues": Mic, "contenu-portee": ChartLine, "ma-journee": Sun,
  "mon-calendrier": CalendarDays, "mes-habitudes": Repeat, "ma-nutrition": Apple, "mes-connaissances": Brain, historique: History,
  "methode-lieux": MapPinned, apercu: Eye, audit: ShieldCheck, exports: Download, "ete-2026": Archive
};

const SPACES: AdminSpace[] = ["academie", "coaching", "contenu", "jp"];
const SPACE_ICON: Record<AdminSpace, LucideIcon> = { academie: House, coaching: Trophy, contenu: Megaphone, jp: UserRound };

function Icon({ name, hub, size = 16 }: { name: AdminNavIcon; hub?: string; size?: number }) {
  const C = (hub && BY_HUB[hub]) || BY_TYPE[name] || ListChecks;
  return <C size={size} strokeWidth={1.75} aria-hidden />;
}

interface SearchPlayer {
  playerId: string;
  firstName: string;
  lastName: string;
  registrations: { id: string; seasonId: string; status: string }[];
  leadCount: number;
}
interface SearchCoach { id: string; firstName: string; lastName: string; status: string }

const REG_STATUS: Record<string, string> = { paid: "payée", pending: "à l'essai ou pas payée", cancelled: "annulée", waitlist: "liste d'attente", unavailable: "indisponible", confirmed: "confirmée" };

type SearchResults = {
  players: SearchPlayer[];
  coaches: SearchCoach[];
  families: { parentName: string; parentEmail: string; players: string[]; seasonId: string }[];
  clubs: { orgKey: string; orgName: string; teams: string[] }[];
  exercises: { id: string; title: string; category: string | null }[];
  prospects: { id: string; name: string; detail: string }[];
  tournaments: { slug: string; name: string }[];
  sponsors: { id: string; name: string; status: string | null }[];
};

/** L'espace recherche (JP, 8 déc. 2026) : les pages de l'admin, les joueuses, les familles, les éducateurs, les clubs
 *  adverses et les exercices, d'un seul champ. ⌘K (Ctrl+K) l'ouvre de partout, Entrée ouvre le premier résultat. */
function GlobalSearchBox({ role }: { role: string | null }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<(SearchResults & { q: string }) | null>(null);

  const q = query.trim();
  const hasQuery = q.length >= 2;
  const pages = hasQuery ? searchPages(q, role, 6) : [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!hasQuery) return;
    let live = true;
    const handle = setTimeout(() => {
      fetch(`/api/admin/search?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then((data) => live && setResults({ ...data, q }))
        .catch(() => live && setResults({ players: [], coaches: [], families: [], clubs: [], exercises: [], prospects: [], tournaments: [], sponsors: [], q }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(handle);
    };
  }, [q, hasQuery]);

  // Les résultats d'une autre recherche ne s'affichent jamais : on attend ceux de ce qui est tapé.
  const r = hasQuery && results?.q === q ? results : null;
  const loading = hasQuery && !r;
  const links: { key: string; href: string; title: string; detail?: string; group: string }[] = [
    ...pages.map((p) => ({ key: `p${p.href}`, href: p.href, title: p.label, detail: p.where, group: "Pages" })),
    ...(r?.players ?? []).map((p) => {
      const reg = p.registrations[0];
      return { key: `j${p.playerId}`, href: reg ? `/admin/saison/${reg.seasonId}/inscriptions` : "/admin/inscriptions", title: `${p.firstName} ${p.lastName}`, detail: p.registrations.map((x) => `${x.seasonId} · ${REG_STATUS[x.status] ?? x.status}`).join(" ; ") || "aucune inscription", group: "Joueuses" };
    }),
    ...(r?.families ?? []).map((f) => ({ key: `f${f.parentEmail}`, href: `/admin/saison/${f.seasonId}/inscriptions`, title: f.parentName || f.parentEmail, detail: [f.players.join(", "), f.parentEmail].filter(Boolean).join(" · "), group: "Familles" })),
    ...(r?.coaches ?? []).map((c) => ({ key: `c${c.id}`, href: role === "admin" ? `/admin/entraineurs/${c.id}` : "/admin/entraineurs/suivi", title: `${c.firstName} ${c.lastName}`, detail: c.status, group: "Éducateurs" })),
    ...(r?.clubs ?? []).map((c) => ({ key: `a${c.orgKey}`, href: `/admin/matchs/adversaires#club-${c.orgKey}`, title: c.orgName, detail: c.teams.slice(0, 3).join(" · "), group: "Clubs adverses" })),
    ...(r?.prospects ?? []).map((p) => ({ key: `t${p.id}`, href: "/admin/relances/prospects#suivre", title: p.name, detail: p.detail || undefined, group: "Filles à suivre" })),
    ...(r?.tournaments ?? []).map((t) => ({ key: `n${t.slug}`, href: `/admin/tournois/${t.slug}`, title: t.name, group: "Tournois" })),
    ...(r?.sponsors ?? []).map((x) => ({ key: `s${x.id}`, href: "/admin/commandites", title: x.name, group: "Commanditaires" })),
    ...(r?.exercises ?? []).map((x) => ({ key: `e${x.id}`, href: `/admin/exercices/${x.id}`, title: x.title, detail: x.category ?? undefined, group: "Exercices" }))
  ];
  const go = (href: string) => {
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
    router.push(href);
  };

  return (
    <div className="admin-sidebar-search">
      <Search size={15} strokeWidth={1.75} aria-hidden className="admin-sidebar-search-icon" />
      <input
        ref={inputRef}
        className="admin-input"
        placeholder="Rechercher (⌘K) : page, joueuse, famille, club…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            inputRef.current?.blur();
          }
          if (e.key === "Enter" && links[0]) go(links[0].href);
        }}
        aria-label="Rechercher dans l'admin"
      />
      {open && hasQuery && (
        <div role="listbox" style={{ position: "absolute", top: "100%", left: 0, width: "min(420px, calc(100vw - 32px))", zIndex: 50, background: "var(--adm-surface)", boxShadow: "0 8px 24px rgba(24,22,31,0.12)", border: "1px solid var(--adm-border)", borderRadius: 8, marginTop: 4, maxHeight: "min(70vh, 520px)", overflowY: "auto", padding: 6 }}>
          {loading && !links.length ? <p style={{ fontSize: "0.75rem", color: "var(--adm-text-3)", padding: 6, margin: 0 }}>Recherche…</p> : null}
          {!loading && !links.length ? <p style={{ fontSize: "0.75rem", color: "var(--adm-text-3)", padding: 6, margin: 0 }}>Aucun résultat pour « {q} ».</p> : null}
          {links.map((l, i) => (
            <div key={l.key}>
              {i === 0 || links[i - 1].group !== l.group ? (
                <p style={{ fontSize: "0.6875rem", fontWeight: 600, color: "var(--adm-text-3)", margin: "8px 6px 2px", textTransform: "none" }}>{l.group}</p>
              ) : null}
              <Link href={l.href} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.preventDefault(); go(l.href); }} style={{ display: "block", padding: "6px 8px", borderRadius: 6, textDecoration: "none" }} className="adm-search-hit">
                <span style={{ display: "block", fontSize: "0.8125rem", color: "var(--adm-text)", fontWeight: 500 }}>{l.title}</span>
                {l.detail ? <span style={{ display: "block", fontSize: "0.72rem", color: "var(--adm-text-3)", overflowWrap: "anywhere" }}>{l.detail}</span> : null}
              </Link>
            </div>
          ))}
          {loading && links.length ? <p style={{ fontSize: "0.7rem", color: "var(--adm-text-3)", padding: "4px 8px", margin: 0 }}>Recherche dans les fiches…</p> : null}
        </div>
      )}
    </div>
  );
}

/* Le rôle, gardé en mémoire, évite que les liens réservés à l'admin clignotent. Au premier chargement il vaut null,
 * côté serveur comme à l'hydratation. */
let rememberedRole: "admin" | "gerante" | "borne" | null = null;
/* Dernier espace affiché (Académie, Coaching ou JP), pour une page qui n'appartient à aucun hub. */
let rememberedSpace: AdminSpace = "academie";

/** Ancien point d'entrée : chaque page l'appelait encore avant `.admin-content`. Le menu vit maintenant une seule fois
 *  dans `(admin)/layout.tsx` (AdminChrome) : il ne se reconstruit plus et ne refait plus d'appel à chaque page.
 *  Ne rien rendre ici évite de toucher les ~90 pages ; une nouvelle page n'a plus besoin de l'importer. */
export function AdminTopbar() {
  return null;
}

/** Pages sans menu : la connexion et les fiches à imprimer des journées d'évaluation. */
const NO_CHROME = [/^\/admin\/?$/, /^\/admin\/evaluations\/[^/]+\/(terrain|fiche)/];

/** Menu de gauche (un lien par hub) + en-tête de la section affichée avec ses onglets, rendu une seule fois par la
 *  mise en page de l'admin, juste avant le contenu de chaque page. */
export function AdminChrome() {
  const pathname = usePathname();
  if (NO_CHROME.some((r) => r.test(pathname))) return null;
  return <AdminChromeInner pathname={pathname} />;
}

function AdminChromeInner({ pathname }: { pathname: string }) {
  const [sessionRole, setRole] = useState<"admin" | "gerante" | "borne" | null>(rememberedRole);
  // La borne (tablette du sondage) ne voit aucun menu ; pour les onglets, elle compte comme sans rôle.
  const role = sessionRole === "borne" ? null : sessionRole;
  const [toolsOpen, setToolsOpen] = useState(false);
  // Liste des espaces (se referme quand on change de page).
  const [spaceOpenOn, setSpaceOpenOn] = useState<string | null>(null);
  const spaceOpen = spaceOpenOn === pathname;
  const setSpaceOpen = (open: boolean) => setSpaceOpenOn(open ? pathname : null);
  // Sur téléphone, le menu est replié derrière un bouton ; il se referme tout seul quand on change de page.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const menuOpen = openOn === pathname;
  const setMenuOpen = (open: boolean) => setOpenOn(open ? pathname : null);

  useEffect(() => {
    fetch("/api/admin/session")
      .then((res) => res.json())
      .then((data: { role: "admin" | "gerante" | "borne" | null }) => {
        rememberedRole = data.role;
        setRole(data.role);
      })
      .catch(() => setRole(null));
  }, []);

  // L'onglet et la vue affichés restent visibles, même au bout d'une rangée au téléphone.
  useEffect(() => {
    for (const el of document.querySelectorAll<HTMLElement>('.admin-tab[data-active="true"], .admin-views a[data-active]')) {
      const row = el.parentElement;
      if (row) row.scrollLeft = el.offsetLeft - row.offsetLeft - (row.clientWidth - el.offsetWidth) / 2;
    }
  }, [pathname, role]);

  const seasonId = seasonFromPath(pathname);
  // Repérage sur tous les onglets : une page réservée à l'admin garde son en-tête
  // même avant que le rôle soit connu (la gérante, elle, est redirigée côté serveur).
  const active = findActive(pathname, "admin");
  // Quatre espaces : l'Académie (le business), le Coaching (seulement le foot), Marketing et création de contenu (réseaux, filmer, publier, entrevues, acquisition) et JP (admin seulement).
  // L'espace suit la page affichée.
  const space: AdminSpace = active ? spaceOfHub(active.hub.key) : rememberedSpace;
  useEffect(() => {
    rememberedSpace = space;
  }, [space]);
  const hubEntry = (hub: AdminHub) => {
    const first = visibleTabs(hub, role)[0];
    return first ? resolveHref(first.href, seasonId) : null;
  };

  const handleLogout = async () => {
    await fetch("/api/admin/auth", { method: "DELETE" });
    rememberedRole = null;
    // Chargement complet (pas de navigation douce) : rien de l'admin ne reste en mémoire dans l'onglet.
    window.location.replace("/admin");
  };

  const renderHubLink = (hub: AdminHub) => {
    const href = hubEntry(hub);
    if (!href) return null;
    return (
      <Link key={hub.key} href={href} data-active={String(active?.hub.key === hub.key)} className="admin-sidebar-link">
        <Icon name={hub.icon} hub={hub.key} />
        <span>{hub.label}</span>
      </Link>
    );
  };

  // Rôle encore inconnu sur une page réservée à l'admin : le serveur a déjà
  // vérifié le rôle, donc on affiche tout de suite les onglets de l'admin.
  const headerRole = role ?? (active?.page.adminOnly ? "admin" : null);
  const shownTabs = active ? visibleTabs(active.hub, headerRole) : [];
  const headerTabs = shownTabs.map((t) => ({ href: resolveHref(t.href, seasonId), label: t.label }));
  const activeTab = shownTabs.find((t) => (t.views ?? [t]).some((v) => v.href === active?.page.href));
  const headerViews = (activeTab?.views ?? []).map((v) => ({ href: resolveHref(v.href, seasonId), label: v.label }));

  if (sessionRole === "borne") return null;

  return (
    <>
      <aside className="admin-sidebar" data-menu-open={String(menuOpen)}>
        <div className="admin-sidebar-brand">
          {/* Sélecteur d'espace façon Stripe / Linear : l'académie, puis l'espace affiché ; un clic ouvre la liste. */}
          <div className="adm-space">
            <button type="button" className="adm-space__btn" aria-haspopup="menu" aria-expanded={spaceOpen} onClick={() => setSpaceOpen(!spaceOpen)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="" width={26} height={31} className="admin-sidebar-logo" />
              <span className="adm-space__text">
                <span className="admin-sidebar-brand-title">New Valkyria</span>
                <span className="admin-sidebar-brand-sub">{SPACE_LABEL[space]}{role === "gerante" ? " · Gérante" : ""}</span>
              </span>
              <ChevronsUpDown size={15} strokeWidth={1.75} aria-hidden className="adm-space__chev" />
            </button>
            {spaceOpen ? (
              <div className="adm-space__menu" role="menu">
                {SPACES.filter((sp) => sp !== "jp" || role === "admin").map((sp) => {
                  const SpaceIcon = SPACE_ICON[sp];
                  return (
                    <Link key={sp} href={SPACE_HOME[sp]} role="menuitem" data-active={space === sp || undefined} onClick={() => setSpaceOpen(false)}>
                      <span className="adm-space__icon" aria-hidden><SpaceIcon size={15} strokeWidth={1.75} /></span>
                      <span className="adm-space__item">
                        <strong>{SPACE_LABEL[sp]}</strong>
                        <small>{SPACE_HINT[sp]}</small>
                      </span>
                      {space === sp ? <Check size={15} strokeWidth={2} aria-hidden className="adm-space__check" /> : null}
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
          <button type="button" className="admin-sidebar-menu-btn" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? "Fermer" : "Menu"}
          </button>
        </div>

        <GlobalSearchBox role={role} />

        <nav className="admin-sidebar-nav">
          {space === "academie" && <div className="admin-sidebar-group">{renderHubLink(TODAY_HUB)}</div>}

          {ADMIN_NAV.filter((section) => (section.space ?? "academie") === space).map((section) => {
            const hubs = section.hubs.filter((h) => hubEntry(h));
            if (hubs.length === 0) return null;
            const containsActive = hubs.some((h) => h.key === active?.hub.key);
            const open = !section.collapsible || toolsOpen || containsActive;
            const head = (
              <>
                <span className="admin-sidebar-group-label">{section.label}</span>
              </>
            );
            return (
              <div className="admin-sidebar-group" key={section.key}>
                {section.collapsible ? (
                  <button type="button" className="admin-sidebar-group-head admin-sidebar-group-toggle" aria-expanded={open} onClick={() => setToolsOpen(!open)}>
                    {head}
                    <span className="admin-sidebar-chevron" data-open={String(open)}>
                      <Icon name="chevron" />
                    </span>
                  </button>
                ) : (
                  <div className="admin-sidebar-group-head">{head}</div>
                )}
                {open && hubs.map(renderHubLink)}
              </div>
            );
          })}
        </nav>

        <div className="admin-sidebar-footer">
          <AdminThemeToggle />
          <button onClick={handleLogout} className="admin-logout-btn">
            <LogOut size={15} strokeWidth={1.75} aria-hidden />
            Déconnexion
          </button>
        </div>
      </aside>

      {active && headerTabs.length + headerViews.length > 1 && (
        <div className="admin-hub">
          <AdminPageHeader title={active.hub.label} description={active.hub.description}>
            {headerTabs.length > 1 ? <AdminTabs tabs={headerTabs} activeHref={activeTab ? resolveHref(activeTab.href, seasonId) : active.href} /> : null}
            {headerViews.length ? <AdminViews views={headerViews} activeHref={active.href} label={activeTab!.label} /> : null}
          </AdminPageHeader>
        </div>
      )}
    </>
  );
}
