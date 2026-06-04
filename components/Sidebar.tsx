"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import { useEffect, useState } from "react";
import {
  BookOpen,
  Brain,
  Flame,
  Home,
  ListVideo,
  Menu,
  Settings,
  User,
  X,
} from "lucide-react";
import { getStreakData, getUserName } from "@/lib/storage";
import { calculateTotalProgress } from "@/lib/progress";
import { useAuth } from "@/contexts/AuthContext";
import SettingsModal from "./SettingsModal";

const navItems = [
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/deep-learning", label: "Deep Learning", icon: Brain },
  { href: "/tutorial-playlists", label: "Tutorials", icon: ListVideo },
  { href: "/subjects", label: "Subjects", icon: BookOpen },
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

  useEffect(() => {
    setUserName(user?.displayName || getUserName());
    setStreakCount(getStreakData().current);
    setOverallProgress(calculateTotalProgress().overallPercentage);
  }, [pathname, showSettings, user?.displayName]);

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
        className="fixed left-4 top-4 z-40 inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-[#171717]/90 text-white shadow-xl shadow-black/30 backdrop-blur lg:hidden"
      >
        {isOpen ? <X size={21} /> : <Menu size={21} />}
      </button>

      <aside
        className={`fixed left-0 top-0 z-30 flex h-screen w-72 flex-col overflow-y-auto border-r border-white/10 bg-[#111111]/95 px-5 py-5 shadow-2xl shadow-black/40 backdrop-blur-xl transition-transform duration-300 lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-3">
            {user?.photoURL ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.photoURL}
                alt={userName}
                className="h-9 w-9 shrink-0 rounded-full border border-[#7C6FFF]/40 object-cover shadow-lg shadow-[#7C6FFF]/15"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#7C6FFF]/40 bg-[radial-gradient(circle_at_30%_20%,#7C6FFF,#141414_70%)] font-mono text-sm font-black text-white shadow-lg shadow-[#7C6FFF]/15">
                {initials || "AS"}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate font-mono text-sm font-bold text-white">
                {userName}
              </p>
              <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[#A7A7A7]">
                Learning War Room
              </p>
            </div>
          </div>
        </div>

        <nav className="mt-6 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              label={item.label}
              Icon={item.icon}
              isActive={isActive(item.href)}
              onClick={() => setIsOpen(false)}
            />
          ))}
        </nav>

        <div className="mt-6 space-y-4 rounded-xl border border-white/10 bg-black/25 p-4">
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-xs uppercase tracking-[0.18em] text-[#A7A7A7]">
                Overall XP
              </span>
              <span className="font-mono text-sm font-semibold text-white">
                {overallProgress}%
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-black/50 ring-1 ring-white/10">
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,#7C6FFF,#3EE0A0)] shadow-[0_0_18px_rgba(124,111,255,0.4)] transition-all duration-700"
                style={{ width: `${overallProgress}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#151515] px-3 py-2">
            <div className="flex items-center gap-2 text-sm text-[#D7D7D7]">
              <Flame size={16} className="text-[#F5C775]" />
              <span>Current streak</span>
            </div>
            <span className="font-mono text-sm font-bold text-[#F5C775]">
              {streakCount}d
            </span>
          </div>
        </div>

        <div className="mt-auto border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => {
              setShowSettings(true);
              setIsOpen(false);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-3 text-sm font-medium text-[#D7D7D7] transition hover:border-[#7C6FFF]/60 hover:bg-[#7C6FFF]/10 hover:text-white"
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

      <nav className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-white/10 bg-[#101010]/95 px-2 pb-3 pt-2 shadow-2xl shadow-black/40 backdrop-blur-xl lg:hidden">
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
}

function NavLink({ href, isActive, label, Icon, onClick }: NavLinkProps) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={`group flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition ${
        isActive
          ? "bg-[#7C6FFF]/15 text-white ring-1 ring-[#7C6FFF]/35"
          : "text-[#A7A7A7] hover:bg-white/[0.04] hover:text-white"
      }`}
    >
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
          isActive
            ? "border-[#7C6FFF]/50 bg-[#7C6FFF]/20 text-[#B8B1FF]"
            : "border-white/10 bg-black/25 text-[#7A7A7A] group-hover:border-white/20 group-hover:text-white"
        }`}
      >
        <Icon size={18} />
      </span>
      <span>{label}</span>
    </Link>
  );
}

function MobileNavLink({ href, isActive, label, Icon }: NavLinkProps) {
  return (
    <Link
      href={href}
      className={`flex flex-col items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-medium transition ${
        isActive ? "text-white" : "text-[#8A8A8A]"
      }`}
    >
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-lg ${
          isActive ? "bg-[#7C6FFF]/20 text-[#B8B1FF]" : "text-[#8A8A8A]"
        }`}
      >
        <Icon size={18} />
      </span>
      {label.split(" ")[0]}
    </Link>
  );
}
