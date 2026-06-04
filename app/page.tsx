"use client";

import { useEffect, useMemo, useState } from "react";
import type { ComponentType } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  CheckCircle2,
  Clock,
  Flame,
  History,
  Target,
  Video,
} from "lucide-react";
import HomePlaylistImporter from "@/components/HomePlaylistImporter";
import ProgressBar from "@/components/ProgressBar";
import {
  calculateDLProgress,
  calculateSubjectProgress,
  calculateTotalProgress,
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
import { defaultTopics, subjects } from "@/lib/data/subjects";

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
  const [totalProgress, setTotalProgress] = useState({
    dlPercentage: 0,
    subjectPercentage: 0,
    overallPercentage: 0,
  });
  const [subjectProgress, setSubjectProgress] = useState<Record<string, ProgressState>>({});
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
    setTotalProgress(calculateTotalProgress());
    setHoursWatched(getHoursWatched());
    setStreakCount(getStreakData().current);
    setActivityLog(getActivityLog().slice(0, 10));
    setEarnedBadges(getBadgesEarned());
    setUserName(getUserName());
    setUserTagline(getUserTagline());

    const progress: Record<string, ProgressState> = {};
    subjects.forEach((subject) => {
      progress[subject.id] = calculateSubjectProgress(subject.id);
    });
    setSubjectProgress(progress);
  }, []);

  const videosByDay = useMemo(() => {
    return deepLearningVideos.reduce<Record<number, typeof deepLearningVideos>>(
      (acc, video) => {
        if (!acc[video.day]) acc[video.day] = [];
        acc[video.day].push(video);
        return acc;
      },
      {}
    );
  }, []);

  const currentDay = Math.max(
    1,
    Math.min(
      7,
      (dlRows.findIndex((day) => day.some((done) => !done)) + 1) || 1
    )
  );

  const completedDays = dlRows.filter((day) => day.length > 0 && day.every(Boolean)).length;

  const nextVideo = deepLearningVideos.find((video) => {
    const dayVideos = videosByDay[video.day] || [];
    const index = dayVideos.findIndex((item) => item.id === video.id);
    return !dlRows[video.day - 1]?.[index];
  });

  const subjectTotal = subjects.reduce((sum, subject) => {
    return sum + getDefaultTopicCount(subject.id, subject.topicCount);
  }, 0);
  const subjectDone = subjects.reduce((sum, subject) => {
    return sum + (subjectProgress[subject.id]?.completed ?? 0);
  }, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="grid gap-4 lg:grid-cols-[1.5fr_0.9fr]">
        <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#151515]/90 p-6 shadow-2xl shadow-black/25 sm:p-8">
          <div className="absolute right-0 top-0 h-64 w-64 rounded-full bg-[#7C6FFF]/20 blur-3xl" />
          <div className="absolute bottom-0 left-24 h-48 w-48 rounded-full bg-[#3EE0A0]/10 blur-3xl" />
          <div className="relative space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#7C6FFF]/30 bg-[#7C6FFF]/10 px-3 py-1 text-xs font-medium uppercase tracking-[0.18em] text-[#B8B1FF]">
              <Target size={14} />
              Personal mission control
            </div>
            <div className="max-w-3xl">
              <h1 className="font-mono text-4xl font-black leading-tight text-white sm:text-5xl lg:text-6xl">
                {userName}&apos;s learning war room
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-[#D2D2D2] sm:text-lg">
                {userTagline}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/deep-learning"
                className="inline-flex items-center gap-2 rounded-lg bg-[#7C6FFF] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-[#7C6FFF]/20 transition hover:bg-[#6B5EF4]"
              >
                Continue deep learning
                <ArrowRight size={17} />
              </Link>
              <Link
                href="/subjects"
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-semibold text-white transition hover:border-[#3EE0A0]/50 hover:bg-[#3EE0A0]/10"
              >
                Open subjects
                <BookOpen size={17} />
              </Link>
              <HomePlaylistImporter />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#151515]/90 p-5 shadow-2xl shadow-black/20">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#A7A7A7]">
                Next checkpoint
              </p>
              <h2 className="mt-2 font-mono text-xl font-bold text-white">
                Day {nextVideo?.day ?? currentDay}
              </h2>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#3EE0A0]/30 bg-[#3EE0A0]/10 text-[#3EE0A0]">
              <Brain size={24} />
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/25 p-4">
            <p className="text-sm font-semibold text-white">
              {nextVideo?.title ?? "Everything is complete"}
            </p>
            <p className="mt-2 text-sm text-[#A7A7A7]">
              {nextVideo
                ? `${nextVideo.duration} min - ${dayNames[nextVideo.day - 1]}`
                : "You cleared the full deep learning track."}
            </p>
          </div>
          <div className="mt-5">
            <ProgressBar
              completed={totalProgress.overallPercentage}
              total={100}
              label="Overall completion"
              valueLabel={`${totalProgress.overallPercentage}%`}
              percentage={totalProgress.overallPercentage}
              accentColor="#7C6FFF"
            />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <MiniMetric label="Videos" value={`${dlProgress.completed}/${dlProgress.total}`} />
            <MiniMetric label="Topics" value={`${subjectDone}/${subjectTotal}`} />
          </div>
        </div>
      </section>

      {dlProgress.completed === 0 && subjectDone === 0 && (
        <section className="rounded-2xl border border-[#F5C775]/25 bg-[#F5C775]/10 p-4 text-[#F9E5B7]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-sm font-bold uppercase tracking-[0.18em]">
                First visit
              </p>
              <p className="mt-1 text-sm text-[#F4DDA7]">
                Start with Day 1, video 1. The dashboard will come alive as soon as
                you check off your first item.
              </p>
            </div>
            <Link
              href="/deep-learning#day-1"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F5C775] px-4 py-2 text-sm font-semibold text-black"
            >
              Start Day 1
              <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Videos completed"
          value={dlProgress.completed}
          suffix={`/ ${dlProgress.total}`}
          Icon={Video}
          tone="#7C6FFF"
        />
        <StatCard
          label="Hours watched"
          value={hoursWatched}
          suffix="hrs"
          Icon={Clock}
          tone="#60BFFF"
        />
        <StatCard
          label="Days cleared"
          value={completedDays}
          suffix="/ 7"
          Icon={CheckCircle2}
          tone="#3EE0A0"
        />
        <StatCard
          label="Current streak"
          value={streakCount}
          suffix="days"
          Icon={Flame}
          tone="#F5C775"
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          <SectionHeader
            eyebrow="7-day map"
            title="Deep learning weekly plan"
            actionHref="/deep-learning"
            actionLabel="Open tracker"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7 xl:grid-cols-2 2xl:grid-cols-7">
            {dayNames.map((dayName, index) => {
              const dayNum = index + 1;
              const dayVideos = videosByDay[dayNum] || [];
              const completedCount = (dlRows[index] || []).filter(Boolean).length;
              const percent =
                dayVideos.length > 0
                  ? Math.round((completedCount / dayVideos.length) * 100)
                  : 0;
              const isCurrent = currentDay === dayNum && percent < 100;

              return (
                <Link key={dayName} href={`/deep-learning#day-${dayNum}`}>
                  <div
                    className={`h-full rounded-xl border p-4 transition hover:-translate-y-0.5 hover:bg-white/[0.05] ${
                      isCurrent
                        ? "border-[#7C6FFF]/60 bg-[#7C6FFF]/10 shadow-lg shadow-[#7C6FFF]/10"
                        : "border-white/10 bg-[#151515]/80"
                    }`}
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className="font-mono text-lg font-black text-white">
                        D{dayNum}
                      </span>
                      <span className="rounded-full border border-white/10 px-2 py-1 font-mono text-[11px] text-[#A7A7A7]">
                        {completedCount}/{dayVideos.length}
                      </span>
                    </div>
                    <p className="min-h-10 text-sm font-medium leading-5 text-[#D7D7D7]">
                      {dayName}
                    </p>
                    <div className="mt-4">
                      <ProgressBar
                        completed={completedCount}
                        total={dayVideos.length}
                        percentage={percent}
                        accentColor={isCurrent ? "#F5C775" : "#7C6FFF"}
                        compact
                      />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <SectionHeader
            eyebrow="Recent signal"
            title="Activity feed"
            actionHref="/deep-learning"
            actionLabel="Log progress"
          />
          <div className="min-h-[20rem] rounded-2xl border border-white/10 bg-[#151515]/80">
            {activityLog.length > 0 ? (
              <div className="divide-y divide-white/10">
                {activityLog.map((item, index) => (
                  <div key={`${item.timestamp}-${index}`} className="flex gap-3 p-4">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#3EE0A0]/10 text-[#3EE0A0]">
                      <CheckCircle2 size={17} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">
                        {item.name}
                      </p>
                      <p className="mt-1 text-xs text-[#8A8A8A]">
                        {item.subject ? `${item.subject} - ` : ""}
                        {formatTime(item.timestamp)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex h-full min-h-[20rem] flex-col items-center justify-center p-8 text-center">
                <History size={34} className="text-[#7C6FFF]" />
                <h3 className="mt-4 font-mono text-lg font-bold text-white">
                  No activity yet
                </h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-[#A7A7A7]">
                  Complete a video or a syllabus topic and this becomes your
                  personal logbook.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <SectionHeader
          eyebrow="Bachelor track"
          title="Subjects overview"
          actionHref="/subjects"
          actionLabel="View all"
        />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {subjects.map((subject) => {
            const progress = subjectProgress[subject.id] || {
              completed: 0,
              total: 0,
              percentage: 0,
            };
            const total = progress.total || getDefaultTopicCount(subject.id, subject.topicCount);
            const percentage =
              total > 0 ? Math.round((progress.completed / total) * 100) : 0;

            return (
              <Link key={subject.id} href={`/subjects/${subject.id}`}>
                <div className="group flex h-full flex-col rounded-2xl border border-white/10 bg-[#151515]/80 p-5 transition hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.05]">
                  <div
                    className="mb-5 h-1.5 w-16 rounded-full"
                    style={{ backgroundColor: subject.accentColor }}
                  />
                  <h3 className="font-mono text-lg font-bold leading-6 text-white">
                    {subject.name}
                  </h3>
                  <p className="mt-2 text-sm text-[#A7A7A7]">
                    {progress.completed}/{total} topics
                  </p>
                  <div className="mt-5">
                    <ProgressBar
                      completed={progress.completed}
                      total={total}
                      percentage={percentage}
                      accentColor={subject.accentColor}
                      compact
                    />
                  </div>
                  <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-white">
                    Continue
                    <ArrowRight
                      size={16}
                      className="transition group-hover:translate-x-1"
                    />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <SectionHeader eyebrow="Achievements" title="Badges" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          {badges.slice(0, 7).map((badge) => {
            const earned = earnedBadges.includes(badge.id);
            return (
              <div
                key={badge.id}
                className={`rounded-xl border p-4 ${
                  earned
                    ? "border-[#3EE0A0]/40 bg-[#3EE0A0]/10"
                    : "border-white/10 bg-[#151515]/70 opacity-75"
                }`}
                title={badge.description}
              >
                <div
                  className={`mb-3 flex h-10 w-10 items-center justify-center rounded-lg ${
                    earned
                      ? "bg-[#3EE0A0]/15 text-[#3EE0A0]"
                      : "bg-black/25 text-[#777]"
                  }`}
                >
                  <Award size={20} />
                </div>
                <p className="font-mono text-sm font-bold text-white">
                  {badge.name}
                </p>
                <p className="mt-1 text-xs text-[#8A8A8A]">
                  {earned ? "Unlocked" : "Locked"}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: number;
  suffix: string;
  Icon: ComponentType<{ size?: number; className?: string }>;
  tone: string;
}

function StatCard({ label, value, suffix, Icon, tone }: StatCardProps) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#151515]/85 p-4 shadow-xl shadow-black/10">
      <div
        className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border"
        style={{
          borderColor: `${tone}55`,
          backgroundColor: `${tone}18`,
          color: tone,
        }}
      >
        <Icon size={20} />
      </div>
      <p className="text-xs uppercase tracking-[0.18em] text-[#8A8A8A]">
        {label}
      </p>
      <div className="mt-3 flex items-end gap-1">
        <span className="font-mono text-3xl font-black text-white">{value}</span>
        <span className="pb-1 text-sm text-[#A7A7A7]">{suffix}</span>
      </div>
    </div>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/20 p-3">
      <p className="text-xs uppercase tracking-[0.16em] text-[#8A8A8A]">
        {label}
      </p>
      <p className="mt-2 font-mono text-lg font-bold text-white">{value}</p>
    </div>
  );
}

function SectionHeader({
  eyebrow,
  title,
  actionHref,
  actionLabel,
}: {
  eyebrow: string;
  title: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#7C6FFF]">
          {eyebrow}
        </p>
        <h2 className="mt-2 font-mono text-2xl font-black text-white">
          {title}
        </h2>
      </div>
      {actionHref && actionLabel && (
        <Link
          href={actionHref}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#D7D7D7] transition hover:text-white"
        >
          {actionLabel}
          <ArrowRight size={16} />
        </Link>
      )}
    </div>
  );
}

function getDefaultTopicCount(subjectId: string, fallback: number) {
  const topicGroups = (defaultTopics as Record<string, { topics: string[] }[]>)[subjectId];
  return topicGroups?.reduce((sum, unit) => sum + unit.topics.length, 0) || fallback;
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
