"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileText,
  Flame,
  History,
  Layers,
  Play,
  Timer,
  Video,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import HomePlaylistImporter from "@/components/HomePlaylistImporter";
import { AchievementShelf } from "@/components/StudyAchievements";
import ProgressBar from "@/components/ProgressBar";
import { useAuth } from "@/contexts/AuthContext";
import { getPlannerSummary, getTodayFocusStats } from "@/lib/planner";
import {
  calculateDLProgress,
  getHoursWatched,
} from "@/lib/progress";
import { getDueCards } from "@/lib/srs";
import {
  getActivityLog,
  getAssignments,
  getBadgesEarned,
  getDLProgress,
  getFlashcards,
  getFocusSessions,
  getStoredUserName,
  getStreakData,
  getUserName,
  getUserTagline,
  getVaultNotes,
  KEYS,
} from "@/lib/storage";
import type { ActivityLog } from "@/lib/storage";
import { badges } from "@/lib/badges";
import { deepLearningVideos, dayNames } from "@/lib/data/deep-learning";

type ProgressState = {
  completed: number;
  total: number;
  percentage: number;
};

interface TodayRecallSummary {
  todayFocusMinutes: number;
  todayFocusSessions: number;
  dueCardsCount: number;
  totalCardsCount: number;
  urgentAssignmentsCount: number;
  activeAssignmentsCount: number;
  vaultNotesCount: number;
}

const DEFAULT_TODAY_RECALL: TodayRecallSummary = {
  todayFocusMinutes: 0,
  todayFocusSessions: 0,
  dueCardsCount: 0,
  totalCardsCount: 0,
  urgentAssignmentsCount: 0,
  activeAssignmentsCount: 0,
  vaultNotesCount: 0,
};

const RELEVANT_DASHBOARD_KEYS = new Set<string>([
  KEYS.DL_PROGRESS,
  KEYS.STREAK_DATA,
  KEYS.ACTIVITY_LOG,
  KEYS.BADGES_EARNED,
  KEYS.USER_NAME,
  KEYS.USER_TAGLINE,
  KEYS.PLANNER_ASSIGNMENTS,
  KEYS.FOCUS_SESSIONS,
  KEYS.SRS_FLASHCARDS,
  KEYS.VAULT_NOTES,
]);

export default function Dashboard() {
  const { user } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const [dlRows, setDlRows] = useState<boolean[][]>([]);
  const [dlProgress, setDlProgress] = useState<ProgressState>({
    completed: 0,
    total: deepLearningVideos.length,
    percentage: 0,
  });
  const [hoursWatched, setHoursWatched] = useState(0);
  const [streakCount, setStreakCount] = useState(0);
  const [activityLog, setActivityLog] = useState<ActivityLog[]>([]);
  const [earnedBadges, setEarnedBadges] = useState<string[]>([]);
  const [userName, setUserName] = useState("Aditya Kumar Shah");
  const [userTagline, setUserTagline] = useState(
    "Tracking my learning journey - one video, one chapter at a time."
  );
  const [todayRecall, setTodayRecall] = useState<TodayRecallSummary>(
    DEFAULT_TODAY_RECALL
  );

  const refreshDashboard = useCallback(() => {
    const currentMs = Date.now();
    setNowMs(currentMs);
    setDlRows(getDLProgress());
    setDlProgress(calculateDLProgress());
    setHoursWatched(getHoursWatched());
    setStreakCount(getStreakData().current);
    setActivityLog(getActivityLog().slice(0, 5));
    setEarnedBadges(getBadgesEarned());
    setUserName(getStoredUserName() || user?.displayName || getUserName());
    setUserTagline(getUserTagline());

    const focusStats = getTodayFocusStats(getFocusSessions(), currentMs);
    const cards = getFlashcards();
    const dueCards = getDueCards(cards, currentMs);
    const plannerSummary = getPlannerSummary(getAssignments(), currentMs);
    const vaultNotes = getVaultNotes();

    setTodayRecall({
      todayFocusMinutes: focusStats.focusMinutes,
      todayFocusSessions: focusStats.sessionCount,
      dueCardsCount: dueCards.length,
      totalCardsCount: cards.length,
      urgentAssignmentsCount: plannerSummary.urgentCount,
      activeAssignmentsCount: plannerSummary.active,
      vaultNotesCount: vaultNotes.length,
    });
  }, [user?.displayName]);

  useEffect(() => {
    setMounted(true);
    refreshDashboard();

    const handleHydrated = () => refreshDashboard();
    const handleDataUpdated = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || RELEVANT_DASHBOARD_KEYS.has(key)) {
        refreshDashboard();
      }
    };

    window.addEventListener("learning-storage-hydrated", handleHydrated);
    window.addEventListener("learning-data-updated", handleDataUpdated);

    return () => {
      window.removeEventListener("learning-storage-hydrated", handleHydrated);
      window.removeEventListener("learning-data-updated", handleDataUpdated);
    };
  }, [refreshDashboard]);

  const videosByDay = useMemo(
    () =>
      deepLearningVideos.reduce<Record<number, typeof deepLearningVideos>>(
        (groups, video) => {
          if (!groups[video.day]) groups[video.day] = [];
          groups[video.day].push(video);
          return groups;
        },
        {}
      ),
    []
  );

  const currentDay = Math.max(
    1,
    Math.min(7, (dlRows.findIndex((day) => day.some((done) => !done)) + 1) || 1)
  );
  const nextVideo = deepLearningVideos.find((video) => {
    const dayVideos = videosByDay[video.day] || [];
    const index = dayVideos.findIndex((item) => item.id === video.id);
    return !dlRows[video.day - 1]?.[index];
  });
  const currentDayVideos = videosByDay[currentDay] || [];
  const currentDayDone = (dlRows[currentDay - 1] || []).filter(Boolean).length;
  const currentDayPercent = currentDayVideos.length
    ? Math.round((currentDayDone / currentDayVideos.length) * 100)
    : 0;

  return (
    <div className="dashboard mx-auto max-w-6xl space-y-10 lg:space-y-12">
      <section className="grid items-end gap-8 border-b border-[var(--lj-border)] pb-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
        <div className="max-w-2xl py-2">
          <p className="text-sm font-medium text-[var(--lj-text-muted)]">Your learning dashboard</p>
          <h1 className="mt-3 text-4xl font-bold leading-tight tracking-tight text-[var(--lj-text)] sm:text-5xl">
            Welcome back, {userName.split(" ")[0]}.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-[#A7A7A7]">
            {userTagline}
          </p>
          <div className="mt-6">
            <HomePlaylistImporter />
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#171917] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#A7A7A7]">Next lesson</p>
              <p className="mt-1 text-xs text-[#8F928A]">
                Day {nextVideo?.day ?? currentDay} · {dayNames[(nextVideo?.day ?? currentDay) - 1]}
              </p>
            </div>
            <Link
              href={nextVideo ? `/deep-learning?play=${nextVideo.id}` : "/deep-learning"}
              aria-label={nextVideo ? `Play ${nextVideo.title}` : "Open deep learning"}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3EE0A0]/10 text-[#3EE0A0] transition hover:bg-[#3EE0A0]/20 active:scale-95"
            >
              <Play size={18} fill="currentColor" />
            </Link>
          </div>
          <h2 className="mt-5 text-xl font-semibold leading-7 text-[#F0F0F0]">
            {nextVideo?.title ?? "Deep learning complete"}
          </h2>
          <p className="mt-2 text-sm text-[#A7A7A7]">
            {nextVideo ? `${nextVideo.duration} min` : "You have finished every lesson."}
          </p>
          <div className="mt-5">
            <ProgressBar
              completed={currentDayDone}
              total={currentDayVideos.length}
              percentage={currentDayPercent}
              accentColor="#3EE0A0"
              compact
            />
          </div>
          {nextVideo && (
            <Link
              href={`/deep-learning?play=${nextVideo.id}`}
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#9AF2CD] transition hover:opacity-80"
            >
              Continue lesson <ArrowRight size={16} />
            </Link>
          )}
        </div>
      </section>

      <section
        aria-label="Progress summary"
        className="grid grid-cols-2 gap-y-6 border-b border-[var(--lj-border)] pb-7 sm:grid-cols-3 sm:gap-0"
      >
        <SummaryStat
          label="Videos"
          value={`${dlProgress.completed}/${dlProgress.total}`}
          Icon={Video}
        />
        <SummaryStat
          label="Study hours"
          value={`${hoursWatched} hrs`}
          Icon={Clock3}
        />
        <SummaryStat
          label="Day streak"
          value={`${streakCount} days`}
          Icon={Flame}
        />
      </section>

      <section aria-label="Today and active recall" className="space-y-3">
        <h2 className="text-sm font-medium text-[#8F928A]">
          Today &amp; active recall
        </h2>
        <div className="grid overflow-hidden rounded-2xl border border-white/10 bg-[#171917] sm:grid-cols-3">
          <Link
            href="/planner"
            className="group flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-[#7C6FFF]/[0.05]"
          >
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-xs text-[#8F928A]">
                <Timer size={14} className="shrink-0 text-[#9AF2CD]" />
                <span>Focus today</span>
              </p>
              <p className="mt-1.5 text-base font-semibold tabular-nums text-[#F0F0F0]">
                {mounted ? todayRecall.todayFocusMinutes : 0}m ·{" "}
                {mounted ? todayRecall.todayFocusSessions : 0}{" "}
                {mounted && todayRecall.todayFocusSessions === 1 ? "session" : "sessions"}
              </p>
              {mounted && todayRecall.urgentAssignmentsCount > 0 && (
                <p className="mt-0.5 text-xs tabular-nums text-[#8F928A]">
                  {todayRecall.urgentAssignmentsCount} urgent task
                  {todayRecall.urgentAssignmentsCount === 1 ? "" : "s"}
                </p>
              )}
            </div>
            <ArrowRight
              size={16}
              className="shrink-0 text-[#8F928A] transition group-hover:translate-x-0.5 group-hover:text-[#9AF2CD]"
            />
          </Link>

          <Link
            href="/review"
            className="group flex items-center justify-between gap-4 border-t border-white/10 px-5 py-4 transition hover:bg-[#7C6FFF]/[0.05] sm:border-l sm:border-t-0"
          >
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-xs text-[#8F928A]">
                <Layers size={14} className="shrink-0 text-[#9AF2CD]" />
                <span>Flashcards due</span>
              </p>
              <p className="mt-1.5 text-base font-semibold tabular-nums text-[#F0F0F0]">
                {mounted ? todayRecall.dueCardsCount : 0} due
                {mounted && todayRecall.totalCardsCount > 0 && (
                  <span className="ml-1.5 text-xs font-normal text-[#8F928A]">
                    / {todayRecall.totalCardsCount}
                  </span>
                )}
              </p>
            </div>
            <ArrowRight
              size={16}
              className="shrink-0 text-[#8F928A] transition group-hover:translate-x-0.5 group-hover:text-[#9AF2CD]"
            />
          </Link>

          <Link
            href="/notes"
            className="group flex items-center justify-between gap-4 border-t border-white/10 px-5 py-4 transition hover:bg-[#7C6FFF]/[0.05] sm:border-l sm:border-t-0"
          >
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-xs text-[#8F928A]">
                <FileText size={14} className="shrink-0 text-[#9AF2CD]" />
                <span>Notes</span>
              </p>
              <p className="mt-1.5 text-base font-semibold tabular-nums text-[#F0F0F0]">
                {mounted ? todayRecall.vaultNotesCount : 0}{" "}
                {mounted && todayRecall.vaultNotesCount === 1 ? "note" : "notes"}
              </p>
            </div>
            <ArrowRight
              size={16}
              className="shrink-0 text-[#8F928A] transition group-hover:translate-x-0.5 group-hover:text-[#9AF2CD]"
            />
          </Link>
        </div>
      </section>

      <details className="group max-w-4xl rounded-2xl border border-white/10 bg-white/[0.02]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-semibold text-[#D7D7D7] marker:hidden">
          <span className="flex items-center gap-2">
            <History size={17} />
            Activity and achievements
          </span>
          <span className="flex items-center gap-3 text-xs font-normal text-[#8F928A]">
            {activityLog.length} recent · {earnedBadges.length} badges
            <ChevronDown size={16} className="transition-transform group-open:rotate-180" />
          </span>
        </summary>
        <div className="grid gap-8 border-t border-white/10 p-5 md:grid-cols-2">
          <div>
            <h3 className="mb-3 text-sm font-semibold text-[#F0F0F0]">Recent activity</h3>
            {activityLog.length ? (
              <ul>
                {activityLog.map((item, index) => (
                  <li
                    key={`${item.timestamp}-${index}`}
                    className="flex items-start justify-between gap-4 border-b border-white/10 py-3 text-sm last:border-b-0"
                  >
                    <span className="min-w-0 truncate text-[#D7D7D7]">{item.name}</span>
                    <time className="shrink-0 text-xs text-[#8F928A]">
                      {formatTime(item.timestamp, nowMs)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-3 text-sm text-[#A7A7A7]">
                Completed lessons will show up here.
              </p>
            )}
          </div>
          <div>
            <AchievementShelf />
            <h3 className="mb-3 text-sm font-semibold text-[#F0F0F0]">Badges</h3>
            {badges.slice(0, 5).map((badge) => {
              const earned = earnedBadges.includes(badge.id);
              return (
                <div
                  key={badge.id}
                  className="flex items-center gap-3 border-b border-white/10 py-3 last:border-0"
                  title={badge.description}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                      earned
                        ? "bg-[#3EE0A0]/10 text-[#3EE0A0]"
                        : "bg-white/[0.04] text-[#73766E]"
                    }`}
                  >
                    <Award size={16} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-[#D7D7D7]">
                    {badge.name}
                  </span>
                  <span className="text-xs text-[#8F928A]">
                    {earned ? "Earned" : "Locked"}
                  </span>
                  {earned && <CheckCircle2 size={15} className="text-[#3EE0A0]" />}
                </div>
              );
            })}
          </div>
        </div>
      </details>
    </div>
  );
}

function SummaryStat({
  label,
  value,
  Icon,
}: {
  label: string;
  value: string;
  Icon: LucideIcon;
}) {
  return (
    <div className="flex items-center gap-3 sm:border-r sm:border-white/10 sm:px-5 first:pl-0 last:border-r-0">
      <Icon size={17} className="shrink-0 text-[#8F928A]" />
      <div>
        <p className="text-xs text-[#8F928A]">{label}</p>
        <p className="mt-1 text-lg font-semibold tabular-nums text-[#F0F0F0]">{value}</p>
      </div>
    </div>
  );
}

function formatTime(timestamp: number, nowMs: number): string {
  const refMs = nowMs > 0 ? nowMs : timestamp;
  const seconds = Math.max(0, Math.floor((refMs - timestamp) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
