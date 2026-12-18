"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import { useEffect, useState } from "react";
import {
  Brain,
  ClipboardList,
  Flame,
  Home,
  ListVideo,
  Menu,
  Settings,
  Sun,
  Moon,
  User,
  X,
} from "lucide-react";
import { getImportedPlaylists, getStreakData, getUserName, type ImportedPlaylist } from "@/lib/storage";
import { calculateDLProgress } from "@/lib/progress";
import { TUTORIAL_PLAYLIST_SCOPE } from "@/lib/playlistScopes";
import { useAuth } from "@/contexts/AuthContext";
import SettingsModal from "./SettingsModal";

const navItems = [
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/deep-learning", label: "Deep Learning", icon: Brain },
  { href: "/tutorial-playlists", label: "Tutorials", icon: ListVideo },
  { href: "/checklist", label: "Study list", icon: ClipboardList },
  { href: "/about", label: "About", icon: User },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [userName, setUserName] = useState("Aditya Kumar Shah");
  const [streakCount, setStreakCount] = useState(0);
  const [overallProgress, setOverallProgress] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [tutorialPlaylists, setTutorialPlaylists] = useState<ImportedPlaylist[]>([]);

  useEffect(() => {
    setUserName(user?.displayName || getUserName());
    setStreakCount(getStreakData().current);
    setOverallProgress(calculateDLProgress().percentage);
  }, [pathname, showSettings, user?.displayName]);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("learning_journey_theme");
    if (savedTheme === "light" || savedTheme === "dark") {
      setTheme(savedTheme);
      document.documentElement.dataset.theme = savedTheme;
    }
  }, []);

  useEffect(() => {
    const refreshPlaylists = () => {
      setTutorialPlaylists(
        getImportedPlaylists(TUTORIAL_PLAYLIST_SCOPE).filter((playlist) => playlist.separatePage)
      );
    };
    refreshPlaylists();
    window.addEventListener("learning-playlists-changed", refreshPlaylists);
    window.addEventListener("storage", refreshPlaylists);
    return () => {
      window.removeEventListener("learning-playlists-changed", refreshPlaylists);
      window.removeEventListener("storage", refreshPlaylists);
    };
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem("learning_journey_theme", nextTheme);
  };

  const initials = userName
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

  return (
    <>
      <button
        type="button"
        aria-label="Open navigation"
        onClick={() => setIsOpen(!isOpen)}
        className="fixed left-4 top-4 z-40 inline-flex h-11 w-11 items-center justify-center rounded-lg border border-black/10 bg-[#171717]/90 text-[#24261F] shadow-xl shadow-black/30 backdrop-blur lg:hidden"
      >
        {isOpen ? <X size={21} /> : <Menu size={21} />}
      </button>

      <aside
        className={`fixed left-0 top-0 z-30 flex h-screen w-72 flex-col overflow-y-auto border-r border-black/10 bg-[#FBFAF6]/95 px-5 py-5 shadow-2xl shadow-black/40 backdrop-blur-xl transition-transform duration-300 lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="rounded-xl border border-black/10 bg-black/[0.02] p-3">
          <div className="flex items-center gap-3">
            {user?.photoURL ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.photoURL}
                alt={userName}
                className="h-9 w-9 shrink-0 rounded-full border border-[#7C6FFF]/40 object-cover shadow-lg shadow-[#7C6FFF]/15"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#7C6FFF]/25 bg-[#7C6FFF]/15 font-sans text-sm font-semibold text-[#5B4AD8]">
                {initials || "AS"}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate font-sans text-sm font-semibold leading-5 text-[#24261F]">
                {userName}
              </p>
              <p className="mt-0.5 text-xs leading-4 text-[#717269]">
                Study journal
              </p>
            </div>
          </div>
        </div>

        <nav className="mt-6 space-y-1">
          {navItems.flatMap((item) => item.href === "/tutorial-playlists"
            ? [item, ...tutorialPlaylists.map((playlist) => ({
                href: `/tutorial-playlists/${encodeURIComponent(playlist.playlistId)}`,
                label: playlist.playlistTitle,
                icon: ListVideo,
                playlist: true,
              }))]
            : [item]).map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              label={item.label}
              Icon={item.icon}
              isActive={isActive(item.href)}
              onClick={() => setIsOpen(false)}
              compact={"playlist" in item}
            />
          ))}
        </nav>

        <div className="mt-6 space-y-4 rounded-xl border border-black/10 bg-[#F5F3EC] p-4">
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-xs uppercase tracking-[0.18em] text-[#717269]">
                Overall XP
              </span>
              <span className="text-sm font-semibold tabular-nums text-[#24261F]">
                {overallProgress}%
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-black/50 ring-1 ring-black/10">
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,#7C6FFF,#3EE0A0)] shadow-[0_0_18px_rgba(124,111,255,0.4)] transition-all duration-700"
                style={{ width: `${overallProgress}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-black/10 bg-white px-3 py-2">
            <div className="flex items-center gap-2 text-sm text-[#57584F]">
              <Flame size={16} className="text-[#8C621B]" />
              <span>Current streak</span>
            </div>
            <span className="text-sm font-semibold tabular-nums text-[#8C621B]">
              {streakCount}d
            </span>
          </div>
        </div>

        <div className="mt-auto border-t border-black/10 pt-4">
          <button
            type="button"
            role="switch"
            aria-checked={theme === "dark"}
            onClick={toggleTheme}
            className="mb-2 flex w-full items-center justify-between rounded-xl border border-black/10 bg-white/70 px-3 py-3 text-sm font-medium text-[#57584F] transition hover:bg-white"
          >
            <span className="flex items-center gap-2">
              {theme === "dark" ? <Moon size={17} /> : <Sun size={17} />}
              Dark theme
            </span>
            <span className={`flex h-6 w-11 shrink-0 items-center rounded-full px-0.5 transition-colors ${theme === "dark" ? "justify-end bg-[#5B4AD8]" : "justify-start bg-[#D4D2C9]"}`}>
              <span className="h-5 w-5 rounded-full bg-white shadow-sm transition-transform" />
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowSettings(true);
              setIsOpen(false);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-black/10 bg-black/[0.02] px-3 py-3 text-sm font-medium text-[#57584F] transition hover:border-[#7C6FFF]/60 hover:bg-[#7C6FFF]/10 hover:text-[#24261F]"
          >
            <Settings size={17} />
            Settings and backup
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

      <nav className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-black/10 bg-[#FBFAF6]/95 px-2 pb-3 pt-2 shadow-2xl shadow-black/40 backdrop-blur-xl lg:hidden">
        {navItems.map((item) => (
          <MobileNavLink
            key={item.href}
            href={item.href}
            label={item.label}
            Icon={item.icon}
            isActive={isActive(item.href)}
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
  onClick?: () => void;
  compact?: boolean;
}

function NavLink({ href, isActive, label, Icon, onClick, compact = false }: NavLinkProps) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={`group flex items-center gap-3 rounded-lg px-3 font-medium transition ${compact ? "ml-5 py-2 text-xs" : "py-3 text-sm"} ${
        isActive
          ? "bg-[#7C6FFF]/15 text-[#24261F] ring-1 ring-[#7C6FFF]/35"
          : "text-[#717269] hover:bg-black/[0.03] hover:text-[#24261F]"
      }`}
    >
      <span
        className={`flex ${compact ? "h-7 w-7" : "h-9 w-9"} shrink-0 items-center justify-center rounded-lg border transition ${
          isActive
            ? "border-[#7C6FFF]/50 bg-[#7C6FFF]/20 text-[#5B4AD8]"
            : "border-black/10 bg-[#F5F3EC] text-[#85867D] group-hover:border-black/15 group-hover:text-[#24261F]"
        }`}
      >
        <Icon size={compact ? 15 : 18} />
      </span>
      <span className="min-w-0 truncate">{label}</span>
    </Link>
  );
}

function MobileNavLink({ href, isActive, label, Icon }: NavLinkProps) {
  return (
    <Link
      href={href}
      className={`flex flex-col items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-medium transition ${
        isActive ? "text-[#24261F]" : "text-[#85867D]"
      }`}
    >
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-lg ${
          isActive ? "bg-[#7C6FFF]/20 text-[#5B4AD8]" : "text-[#85867D]"
        }`}
      >
        <Icon size={18} />
      </span>
      {label.split(" ")[0]}
    </Link>
  );
}
