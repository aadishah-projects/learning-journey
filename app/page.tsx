"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Flame,
  History,
  Play,
  Video,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import HomePlaylistImporter from "@/components/HomePlaylistImporter";
import ProgressBar from "@/components/ProgressBar";
import {
  calculateDLProgress,
  getHoursWatched,
} from "@/lib/progress";
import {
  getActivityLog,
  getBadgesEarned,
  getDLProgress,
  getStreakData,
  getUserName,
  getUserTagline,
} from "@/lib/storage";
import type { ActivityLog } from "@/lib/storage";
import { badges } from "@/lib/badges";
import { deepLearningVideos, dayNames } from "@/lib/data/deep-learning";

type ProgressState = {
  completed: number;
  total: number;
  percentage: number;
};

export default function Dashboard() {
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

  useEffect(() => {
    setDlRows(getDLProgress());
    setDlProgress(calculateDLProgress());
    setHoursWatched(getHoursWatched());
    setStreakCount(getStreakData().current);
    setActivityLog(getActivityLog().slice(0, 5));
    setEarnedBadges(getBadgesEarned());
    setUserName(getUserName());
    setUserTagline(getUserTagline());

  }, []);

  const videosByDay = useMemo(() => deepLearningVideos.reduce<Record<number, typeof deepLearningVideos>>(
    (groups, video) => {
      if (!groups[video.day]) groups[video.day] = [];
      groups[video.day].push(video);
      return groups;
    },
    {}
  ), []);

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
      <section className="grid items-end gap-8 border-b border-black/10 pb-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
        <div className="max-w-2xl py-2">
          <p className="text-sm font-medium text-[#85867D]">Your learning dashboard</p>
          <h1 className="mt-3 text-4xl font-bold leading-tight tracking-tight text-[#24261F] sm:text-5xl">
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
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3EE0A0]/10 text-[#3EE0A0] transition hover:bg-[#3EE0A0]/20 hover:text-white active:scale-95"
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
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#9AF2CD] transition hover:text-white"
            >
              Continue lesson <ArrowRight size={16} />
            </Link>
          )}
        </div>
      </section>

      <section aria-label="Progress summary" className="grid grid-cols-2 gap-y-6 border-b border-black/10 pb-7 sm:grid-cols-3 sm:gap-0">
        <SummaryStat label="Videos" value={`${dlProgress.completed}/${dlProgress.total}`} Icon={Video} />
        <SummaryStat label="Study hours" value={`${hoursWatched} hrs`} Icon={Clock3} />
        <SummaryStat label="Day streak" value={`${streakCount} days`} Icon={Flame} />
      </section>

      <details className="group max-w-4xl rounded-2xl border border-white/10 bg-white/[0.02]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-semibold text-[#D7D7D7] marker:hidden">
          <span className="flex items-center gap-2"><History size={17} />Activity and achievements</span>
          <span className="flex items-center gap-3 text-xs font-normal text-[#8F928A]">
            {activityLog.length} recent · {earnedBadges.length} badges
            <ChevronDown size={16} className="transition-transform group-open:rotate-180" />
          </span>
        </summary>
        <div className="grid gap-8 border-t border-white/10 p-5 md:grid-cols-2">
          <div>
            <h3 className="mb-3 text-sm font-semibold text-[#F0F0F0]">Recent activity</h3>
            {activityLog.length ? (
              <ul className="divide-y divide-white/10">
                {activityLog.map((item, index) => (
                  <li key={`${item.timestamp}-${index}`} className="flex items-start justify-between gap-4 py-3 text-sm">
                    <span className="min-w-0 truncate text-[#D7D7D7]">{item.name}</span>
                    <time className="shrink-0 text-xs text-[#8F928A]">{formatTime(item.timestamp)}</time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-3 text-sm text-[#A7A7A7]">Completed lessons will show up here.</p>
            )}
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold text-[#F0F0F0]">Badges</h3>
            {badges.slice(0, 5).map((badge) => {
              const earned = earnedBadges.includes(badge.id);
              return (
                <div key={badge.id} className="flex items-center gap-3 border-b border-white/10 py-3 last:border-0" title={badge.description}>
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${earned ? "bg-[#3EE0A0]/10 text-[#3EE0A0]" : "bg-white/[0.04] text-[#73766E]"}`}>
                    <Award size={16} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-[#D7D7D7]">{badge.name}</span>
                  <span className="text-xs text-[#8F928A]">{earned ? "Earned" : "Locked"}</span>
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

function formatTime(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
