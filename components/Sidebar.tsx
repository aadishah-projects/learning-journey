"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ComponentType } from "react";
import { useCallback, useEffect, useState } from "react";
import {
  Brain,
  BookOpen,
  CalendarCheck2,
  ClipboardList,
  FileText,
  Flame,
  FolderOpen,
  HelpCircle,
  Home,
  Library,
  Layers,
  Link2,
  ListVideo,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Presentation,
  Search,
  Settings,
  Sun,
  Timer,
  User,
  Video,
  X,
} from "lucide-react";
import { getTodayFocusStats } from "@/lib/planner";
import { getDueCards } from "@/lib/srs";
import {
  getFlashcards,
  getFocusSessions,
  getImportedPlaylists,
  getStoredUserName,
  getStreakData,
  getUserName,
  getUserSemester,
  KEYS,
  type ImportedPlaylist,
} from "@/lib/storage";
import { calculateDLProgress } from "@/lib/progress";
import { TUTORIAL_PLAYLIST_SCOPE } from "@/lib/playlistScopes";
import { useAuth } from "@/contexts/AuthContext";
import { useUserSubjects } from "@/lib/useUserSubjects";
import { openCommandPalette } from "./CommandPalette";
import SettingsModal from "./SettingsModal";
import PwaInstallButton from "./PwaInstallButton";
import { BadgeArt, BrandLogo } from "./BrandAssets";

const navItems = [
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/subjects", label: "Subjects", icon: Library },
  { href: "/planner", label: "Planner", icon: CalendarCheck2 },
  { href: "/review", label: "Flashcards", icon: Layers },
  { href: "/notes", label: "Notes", icon: FileText },
  { href: "/deep-learning", label: "Deep Learning", icon: Brain },
  { href: "/tutorial-playlists", label: "Tutorials", icon: ListVideo },
  { href: "/checklist", label: "Study list", icon: ClipboardList },
  { href: "/profile", label: "Profile", icon: User },
];

const mobileNavItems = [
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/subjects", label: "Subjects", icon: Library },
  { href: "/planner", label: "Planner", icon: CalendarCheck2 },
  { href: "/review", label: "Flashcards", icon: Layers },
  { href: "/notes", label: "Notes", icon: FileText },
];

const RELEVANT_SIDEBAR_KEYS = new Set<string>([
  KEYS.SRS_FLASHCARDS,
  KEYS.FOCUS_SESSIONS,
  KEYS.STREAK_DATA,
  KEYS.DL_PROGRESS,
  KEYS.USER_NAME,
  KEYS.USER_SEMESTER,
]);

export default function Sidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { getTrack } = useUserSubjects();
  const { authReady, signIn, signOut, user } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [userName, setUserName] = useState("Aditya Kumar Shah");
  const [userSemester, setUserSemester] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [streakCount, setStreakCount] = useState(0);
  const [overallProgress, setOverallProgress] = useState(0);
  const [dueCardsCount, setDueCardsCount] = useState(0);
  const [todayFocusMinutes, setTodayFocusMinutes] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [tutorialPlaylists, setTutorialPlaylists] = useState<ImportedPlaylist[]>([]);
  const [querySubjectId, setQuerySubjectId] = useState("");
  const [activeView, setActiveView] = useState("");
  const [activeMaterialType, setActiveMaterialType] = useState("");

  useEffect(() => {
    const updateFocusedSubject = () => {
      const routeSubjectId = pathname.match(/^\/subjects\/([^/]+)/)?.[1];
      const query = new URLSearchParams(window.location.search);
      const queryId = query.get("subject") || "";
      setQuerySubjectId(routeSubjectId ? decodeURIComponent(routeSubjectId) : queryId);
      setActiveView(query.get("view") || (routeSubjectId ? "overview" : ""));
      setActiveMaterialType(query.get("type") || "");
    };
    updateFocusedSubject();
    window.addEventListener("popstate", updateFocusedSubject);
    return () => window.removeEventListener("popstate", updateFocusedSubject);
  }, [pathname, searchParams]);

  const refreshSidebarStats = useCallback(() => {
    const nowMs = Date.now();
    setUserName(getStoredUserName() || user?.displayName || getUserName());
    setUserSemester(getUserSemester());
    setStreakCount(getStreakData().current);
    setOverallProgress(calculateDLProgress().percentage);
    setDueCardsCount(getDueCards(getFlashcards(), nowMs).length);
    setTodayFocusMinutes(getTodayFocusStats(getFocusSessions(), nowMs).focusMinutes);
  }, [user?.displayName]);

  useEffect(() => {
    setMounted(true);
    refreshSidebarStats();
  }, [pathname, showSettings, refreshSidebarStats]);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem("learning_journey_sidebar_collapsed") === "true");
    const savedTheme = window.localStorage.getItem("learning_journey_theme");
    if (savedTheme === "light" || savedTheme === "dark") {
      setTheme(savedTheme);
      document.documentElement.dataset.theme = savedTheme;
    }
  }, []);

  useEffect(() => {
    const refreshPlaylists = () => {
      setTutorialPlaylists(
        getImportedPlaylists(TUTORIAL_PLAYLIST_SCOPE).filter(
          (playlist) => playlist.separatePage
        )
      );
    };
    refreshPlaylists();
    window.addEventListener("learning-playlists-changed", refreshPlaylists);
    window.addEventListener("learning-storage-hydrated", refreshPlaylists);
    window.addEventListener("storage", refreshPlaylists);
    return () => {
      window.removeEventListener("learning-playlists-changed", refreshPlaylists);
      window.removeEventListener("learning-storage-hydrated", refreshPlaylists);
      window.removeEventListener("storage", refreshPlaylists);
    };
  }, []);

  useEffect(() => {
    const handleHydrated = () => {
      refreshSidebarStats();
    };

    const handleDataUpdated = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || RELEVANT_SIDEBAR_KEYS.has(key)) {
        refreshSidebarStats();
      }
    };

    window.addEventListener("learning-storage-hydrated", handleHydrated);
    window.addEventListener("learning-data-updated", handleDataUpdated);

    return () => {
      window.removeEventListener("learning-storage-hydrated", handleHydrated);
      window.removeEventListener("learning-data-updated", handleDataUpdated);
    };
  }, [refreshSidebarStats]);

  const toggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem("learning_journey_theme", nextTheme);
  };

  const handleQuickAuth = async () => {
    setAuthBusy(true);
    try {
      if (user) {
        await signOut();
        window.showToast?.("Signed out", "OK");
      } else {
        await signIn();
      }
      setIsOpen(false);
    } catch {
      // AuthContext already reports actionable errors via toast.
    } finally {
      setAuthBusy(false);
    }
  };

  const displayName = mounted ? userName : user?.displayName || "Aditya Kumar Shah";
  const profileSubtitle = mounted
    ? userSemester || (user ? "Cloud synced" : "Local profile")
    : "Study journal";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const focusedSubjectId = querySubjectId;
  const focusedSubject = focusedSubjectId ? getTrack(focusedSubjectId) : null;
  const focusedNavItems = focusedSubjectId
    ? [
        { href: "/subjects", label: "All subjects", icon: Library },
        { href: `/subjects/${encodeURIComponent(focusedSubjectId)}?view=overview`, label: "Overview", icon: Home },
        { href: `/subjects/${encodeURIComponent(focusedSubjectId)}?view=syllabus`, label: "Syllabus", icon: BookOpen },
        { href: `/subjects/${encodeURIComponent(focusedSubjectId)}?view=materials`, label: "All materials", icon: FolderOpen },
        { href: `/subjects/${encodeURIComponent(focusedSubjectId)}?view=materials&type=pdf`, label: "PDFs", icon: FileText, compact: true },
        { href: `/subjects/${encodeURIComponent(focusedSubjectId)}?view=materials&type=slides`, label: "PowerPoints", icon: Presentation, compact: true },
        { href: `/subjects/${encodeURIComponent(focusedSubjectId)}?view=materials&type=documents`, label: "Documents", icon: FileText, compact: true },
        { href: `/subjects/${encodeURIComponent(focusedSubjectId)}?view=materials&type=media`, label: "Media", icon: Video, compact: true },
        { href: `/subjects/${encodeURIComponent(focusedSubjectId)}?view=materials&type=links`, label: "Web links", icon: Link2, compact: true },
        { href: `/notes?subject=${encodeURIComponent(focusedSubjectId)}`, label: "Notes", icon: FileText },
        { href: `/review?subject=${encodeURIComponent(focusedSubjectId)}`, label: "Flashcards", icon: Layers },
      ]
    : navItems;
  const activeNavItems = focusedSubjectId ? focusedNavItems : navItems;
  const activeMobileItems = focusedSubjectId
    ? focusedNavItems.filter((item) => ["Overview", "Syllabus", "All materials", "Notes", "Flashcards"].includes(item.label))
    : mobileNavItems;
  const isFocusedNavItemActive = (href: string) => {
    if (pathname !== href.split("?")[0]) return false;
    const params = new URLSearchParams(href.split("?")[1] || "");
    if (params.has("view") && activeView !== params.get("view")) return false;
    if (params.has("type") && activeMaterialType !== params.get("type")) return false;
    return true;
  };

  return (
    <>
      <Link href="/" aria-label="Learning Journey dashboard" className="fixed left-16 top-4 z-40 flex h-11 items-center lg:hidden">
        <BrandLogo variant="symbol" />
      </Link>
      <button
        type="button"
        aria-label="Open navigation"
        data-guide-target="navigation"
        onClick={() => setIsOpen(!isOpen)}
        className="surface-card fixed left-4 top-4 z-40 inline-flex h-11 w-11 items-center justify-center rounded-lg shadow-xl shadow-black/30 backdrop-blur lg:hidden"
      >
        {isOpen ? <X size={21} /> : <Menu size={21} />}
      </button>

      {collapsed && <aside className="sidebar-compact fixed left-0 top-0 z-30 hidden h-screen w-20 flex-col items-center gap-3 overflow-y-auto border-r border-[var(--lj-border)] bg-[var(--lj-surface)] py-5 lg:flex">
        <Link href="/" aria-label="Learning Journey dashboard"><BrandLogo variant="symbol" /></Link>
        <button type="button" aria-label="Expand sidebar" onClick={() => { setCollapsed(false); localStorage.setItem("learning_journey_sidebar_collapsed", "false"); }}
          className="rounded-lg p-2 text-[var(--lj-text-secondary)] hover:bg-[var(--lj-surface-elevated)]"><PanelLeftOpen size={20} /></button>
        <nav className="flex flex-col items-center gap-2">
          {activeNavItems.map((item) => <Link key={item.href} href={item.href} title={item.label} aria-label={item.label}
            data-guide-target={item.href === "/" ? "dashboard" : item.href === "/subjects" ? "subjects" : item.href === "/tutorial-playlists" ? "tutorials" : undefined}
            className={`rounded-xl p-3 ${focusedSubjectId ? isFocusedNavItemActive(item.href) ? "tone-violet" : "" : isActive(item.href) ? "tone-violet" : ""}`}>
            <item.icon size={20} />
          </Link>)}
          <button type="button" aria-label="Setup guide" title="Setup guide" data-guide-target="setup"
            onClick={() => window.dispatchEvent(new Event("learning-open-onboarding"))} className="rounded-xl p-3 text-[var(--lj-text-secondary)]"><HelpCircle size={20} /></button>
        </nav>
      </aside>}
      <aside
        className={`fixed left-0 top-0 z-30 flex h-screen w-72 flex-col overflow-y-auto border-r border-[var(--lj-border)] bg-[var(--lj-surface)]/95 px-5 py-5 shadow-2xl shadow-black/40 backdrop-blur-xl transition-transform duration-300 lg:translate-x-0 ${collapsed ? "lg:hidden" : ""} ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-5 flex items-center justify-between gap-2">
          <Link href="/" onClick={() => setIsOpen(false)} aria-label="Learning Journey dashboard"><BrandLogo /></Link>
          <button type="button" aria-label="Collapse sidebar" onClick={() => { setCollapsed(true); localStorage.setItem("learning_journey_sidebar_collapsed", "true"); }}
            className="hidden rounded-lg p-2 text-[var(--lj-text-secondary)] hover:bg-[var(--lj-surface-elevated)] lg:inline-flex"><PanelLeftClose size={19} /></button>
        </div>
        <Link
          href={focusedSubjectId ? `/profile?subject=${encodeURIComponent(focusedSubjectId)}` : "/profile"}
          onClick={() => setIsOpen(false)}
          className="block rounded-xl border border-[var(--lj-border)] bg-black/[0.02] p-3 transition hover:border-[#7C6FFF]/50"
        >
          <div className="flex items-center gap-3">
            {user?.photoURL ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.photoURL}
                alt={displayName}
                className="h-9 w-9 shrink-0 rounded-full border border-[#7C6FFF]/40 object-cover shadow-lg shadow-[#7C6FFF]/15"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#7C6FFF]/25 bg-[#7C6FFF]/15 font-sans text-sm font-semibold text-[#5B4AD8]">
                {initials || "AS"}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate font-sans text-sm font-semibold leading-5 text-[var(--lj-text)]">
                {displayName}
              </p>
              <p className="mt-0.5 truncate text-xs leading-4 text-[var(--lj-text-secondary)]">
                {profileSubtitle}
              </p>
            </div>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            openCommandPalette();
          }}
          className="mt-4 flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface)] px-3 py-2.5 text-sm text-[var(--lj-text-secondary)] transition hover:border-[#7C6FFF]/50 hover:text-[var(--lj-text)]"
        >
          <span className="flex items-center gap-2">
            <Search size={15} className="text-[#7C6FFF]" />
            <span>Quick search...</span>
          </span>
          <kbd className="rounded border border-[var(--lj-border)] bg-[var(--lj-surface-elevated)] px-1.5 py-0.5 font-sans text-[11px] font-semibold text-[var(--lj-text-secondary)]">
            Ctrl+K
          </kbd>
        </button>

        {focusedSubject && (
          <div className="mt-4 rounded-xl border border-[#7C6FFF]/20 bg-[#7C6FFF]/[.07] px-3 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--lj-text-secondary)]">Subject portal</p>
            <p className="mt-1 truncate text-sm font-semibold text-[var(--lj-text)]">{focusedSubject.name}</p>
            <Link href="/" onClick={() => setIsOpen(false)} className="mt-2 inline-flex text-xs font-medium text-[var(--lj-primary-text)] hover:underline">Exit subject portal</Link>
          </div>
        )}

        <nav className="mt-5 space-y-1">
          {activeNavItems
            .flatMap((item) => focusedSubjectId ? [item] :
              item.href === "/tutorial-playlists"
                ? [
                    item,
                    ...tutorialPlaylists.map((playlist) => ({
                      href: `/tutorial-playlists/${encodeURIComponent(
                        playlist.playlistId
                      )}`,
                      label: playlist.playlistTitle,
                      icon: ListVideo,
                      playlist: true,
                    })),
                  ]
                : [item]
            )
            .map((item) => (
              <NavLink
                key={item.href}
                href={item.href}
                label={item.label}
                Icon={item.icon}
                compact={Boolean("compact" in item && item.compact)}
                isActive={focusedSubjectId ? isFocusedNavItemActive(item.href) : isActive(item.href)}
                badge={
                  item.href === "/review" && mounted && dueCardsCount > 0
                    ? dueCardsCount
                    : undefined
                }
                onClick={() => setIsOpen(false)}
              />
            ))}
        </nav>

        <div className="mt-6 space-y-3 rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface-elevated)] p-4">
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-xs uppercase tracking-[0.18em] text-[var(--lj-text-secondary)]">
                Overall XP
              </span>
              <span className="text-sm font-semibold tabular-nums text-[var(--lj-text)]">
                {mounted ? overallProgress : 0}%
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-black/50 ring-1 ring-black/10">
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,#7C6FFF,#3EE0A0)] shadow-[0_0_18px_rgba(124,111,255,0.4)] transition-all duration-700"
                style={{ width: `${mounted ? overallProgress : 0}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[var(--lj-border)] bg-[var(--lj-surface)] px-3 py-2">
            <div className="flex items-center gap-2 text-sm text-[var(--lj-text-secondary)]">
              {streakCount >= 7 ? <BadgeArt name={streakCount >= 30 ? "streak_30" : "streak_7"} className="h-5 w-5" /> : <Flame size={16} className="text-[#8C621B]" />}
              <span>Current streak</span>
            </div>
            <span className="text-sm font-semibold tabular-nums text-[#8C621B]">
              {mounted ? streakCount : 0}d
            </span>
          </div>

          <div className={`grid gap-2 ${focusedSubjectId ? "grid-cols-1" : "grid-cols-2"}`}>
            {!focusedSubjectId && <Link
              href={focusedSubjectId ? `/planner?subject=${encodeURIComponent(focusedSubjectId)}` : "/planner"}
              onClick={() => setIsOpen(false)}
              className="surface-card flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition hover:border-[#7C6FFF]/45"
            >
              <span className="flex items-center gap-1.5 text-[var(--lj-text-secondary)]">
                <Timer size={13} className="text-[#7C6FFF]" />
                <span>Focus</span>
              </span>
              <span className="font-semibold tabular-nums text-inherit">
                {mounted ? todayFocusMinutes : 0}m
              </span>
            </Link>}
            <Link
              href={focusedSubjectId ? `/review?subject=${encodeURIComponent(focusedSubjectId)}` : "/review"}
              onClick={() => setIsOpen(false)}
              className="surface-card flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition hover:border-[#7C6FFF]/45"
            >
              <span className="flex items-center gap-1.5 text-[var(--lj-text-secondary)]">
                <Layers size={13} className="text-[#7C6FFF]" />
                <span>Due</span>
              </span>
              <span className="font-semibold tabular-nums text-inherit">
                {mounted ? dueCardsCount : 0}
              </span>
            </Link>
          </div>
        </div>

        <div className="mt-auto border-t border-[var(--lj-border)] pt-4">
          <button
            type="button"
            role="switch"
            aria-checked={theme === "dark"}
            onClick={toggleTheme}
            className="mb-2 flex w-full items-center justify-between rounded-xl border border-[var(--lj-border)] bg-white/70 px-3 py-3 text-sm font-medium text-[var(--lj-text-secondary)] transition hover:bg-[var(--lj-surface)]"
          >
            <span className="flex items-center gap-2">
              {theme === "dark" ? <Moon size={17} /> : <Sun size={17} />}
              Dark theme
            </span>
            <span
              className={`flex h-6 w-11 shrink-0 items-center rounded-full px-0.5 transition-colors ${
                theme === "dark" ? "justify-end bg-[var(--lj-primary-deep)]" : "justify-start bg-[#D4D2C9]"
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-[var(--lj-surface)] shadow-sm transition-transform" />
            </span>
          </button>
          <div className="mb-2">
            <PwaInstallButton />
          </div>
          <button
            type="button"
            data-guide-target="setup"
            onClick={() => {
              setIsOpen(false);
              window.dispatchEvent(new Event("learning-open-onboarding"));
            }}
            className="mb-2 flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--lj-border)] px-3 py-2.5 text-sm font-medium text-[var(--lj-text-secondary)] transition hover:bg-black/[0.03]"
          >
            <HelpCircle size={16} />
            Setup guide
          </button>
          <button
            type="button"
            onClick={() => {
              setShowSettings(true);
              setIsOpen(false);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--lj-border)] bg-black/[0.02] px-3 py-2.5 text-sm font-medium text-[var(--lj-text-secondary)] transition hover:border-[#7C6FFF]/60 hover:bg-[#7C6FFF]/10 hover:text-[var(--lj-text)]"
          >
            <Settings size={16} />
            Settings and backup
          </button>
          <button
            type="button"
            disabled={(!user && !authReady) || authBusy}
            onClick={handleQuickAuth}
            className={`mt-2 flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
              user
                ? "tone-rose hover:opacity-90"
                : "tone-violet hover:opacity-90"
            }`}
          >
            {user ? <LogOut size={16} /> : <LogIn size={16} />}
            {authBusy
              ? user
                ? "Signing out..."
                : "Opening Google..."
              : user
                ? "Log out"
                : "Log in with Google"}
          </button>
        </div>
      </aside>

      {isOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-20 bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      <nav className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-[var(--lj-border)] bg-[var(--lj-surface)]/95 px-2 pb-3 pt-2 shadow-2xl shadow-black/40 backdrop-blur-xl lg:hidden">
        {activeMobileItems.map((item) => (
          <MobileNavLink
            key={item.href}
            href={item.href}
            label={item.label}
            Icon={item.icon}
            isActive={focusedSubjectId ? isFocusedNavItemActive(item.href) : isActive(item.href)}
          />
        ))}
      </nav>

      <SettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
      />
    </>
  );
}

interface NavLinkProps {
  href: string;
  isActive: boolean;
  label: string;
  Icon: ComponentType<{ size?: number; className?: string }>;
  badge?: number;
  onClick?: () => void;
  compact?: boolean;
}

function NavLink({
  href,
  isActive,
  label,
  Icon,
  badge,
  onClick,
  compact = false,
}: NavLinkProps) {
  return (
    <Link
      href={href}
      data-guide-target={href === "/" ? "dashboard" : href === "/subjects" ? "subjects" : href === "/tutorial-playlists" ? "tutorials" : undefined}
      onClick={onClick}
      className={`group flex items-center justify-between gap-2 rounded-lg px-3 font-medium transition ${
        compact ? "ml-5 py-2 text-xs" : "py-2.5 text-sm"
      } ${
        isActive
          ? "bg-[#7C6FFF]/15 text-[var(--lj-text)] ring-1 ring-[#7C6FFF]/35"
          : "text-[var(--lj-text-secondary)] hover:bg-black/[0.03] hover:text-[var(--lj-text)]"
      }`}
    >
      <span className="flex min-w-0 items-center gap-3">
        <span
          className={`flex ${
            compact ? "h-7 w-7" : "h-9 w-9"
          } shrink-0 items-center justify-center rounded-lg border transition ${
            isActive
              ? "border-[#7C6FFF]/50 bg-[#7C6FFF]/20 text-[#5B4AD8]"
              : "border-[var(--lj-border)] bg-[var(--lj-surface-elevated)] text-[var(--lj-text-muted)] group-hover:border-black/15 group-hover:text-[var(--lj-text)]"
          }`}
        >
          <Icon size={compact ? 15 : 18} />
        </span>
        <span className="min-w-0 truncate">{label}</span>
      </span>
      {badge !== undefined && badge > 0 && (
        <span className="tone-violet shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums">
          {badge}
        </span>
      )}
    </Link>
  );
}

function MobileNavLink({ href, isActive, label, Icon }: NavLinkProps) {
  return (
    <Link
      href={href}
      data-guide-target={href === "/" ? "dashboard" : href === "/subjects" ? "subjects" : href === "/tutorial-playlists" ? "tutorials" : undefined}
      className={`flex flex-col items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-medium transition ${
        isActive ? "text-[var(--lj-text)]" : "text-[var(--lj-text-muted)]"
      }`}
    >
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-lg ${
          isActive ? "bg-[#7C6FFF]/20 text-[#5B4AD8]" : "text-[var(--lj-text-muted)]"
        }`}
      >
        <Icon size={18} />
      </span>
      {label.split(" ")[0]}
    </Link>
  );
}
