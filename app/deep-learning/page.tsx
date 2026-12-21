"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ComponentType } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Gauge,
  ListChecks,
  PlayCircle,
  Timer,
  Video,
} from "lucide-react";
import ProgressBar from "@/components/ProgressBar";
import VideoPlayerModal, { type PlayerVideo } from "@/components/VideoPlayerModal";
import {
  calculateDLProgress,
  checkAndAwardBadges,
  getCompletedDays,
  getHoursWatched,
  getRemainingHours,
} from "@/lib/progress";
import {
  addActivityLog,
  getDLProgress,
  getPlaybackSpeed,
  getVideoWatchProgress,
  setDLProgress,
  setPlaybackSpeed,
  setVideoWatchProgress,
  toggleVideo,
} from "@/lib/storage";
import type { VideoWatchProgress } from "@/lib/storage";
import { deepLearningVideos, dayNames } from "@/lib/data/deep-learning";

const dayAccents = [
  "#60BFFF",
  "#3EE0A0",
  "#F5C775",
  "#7C6FFF",
  "#FF7C7C",
  "#7DE39B",
  "#9A8CFF",
];

export default function DeepLearningPage() {
  const router = useRouter();
  const [progress, setProgress] = useState<boolean[][]>([]);
  const [dlProgress, setDlProgress] = useState({
    completed: 0,
    total: 84,
    percentage: 0,
  });
  const [expandedDay, setExpandedDay] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [hoursWatched, setHoursWatched] = useState(0);
  const [remainingHours, setRemainingHours] = useState(0);
  const [completedDays, setCompletedDays] = useState(0);
  const [watchProgress, setWatchProgress] = useState<Record<string, VideoWatchProgress>>({});
  const [playerVideo, setPlayerVideo] = useState<
    (PlayerVideo & { dayIndex: number; videoIndex: number }) | null
  >(null);

  const dayVideos = useMemo(() => {
    return deepLearningVideos.reduce<Record<number, typeof deepLearningVideos>>(
      (acc, video) => {
        if (!acc[video.day]) acc[video.day] = [];
        acc[video.day].push(video);
        return acc;
      },
      {}
    );
  }, []);

  const refreshProgress = useCallback((playbackSpeed: number) => {
    setProgress(getDLProgress());
    setDlProgress(calculateDLProgress());
    setHoursWatched(getHoursWatched(playbackSpeed));
    setRemainingHours(getRemainingHours(playbackSpeed));
    setCompletedDays(getCompletedDays());
    setWatchProgress(Object.fromEntries(deepLearningVideos.map((video) => {
      const key = `deep-learning:${video.id}`;
      return [key, getVideoWatchProgress(key)];
    })));
  }, []);

  useEffect(() => {
    refreshProgress(speed);
  }, [refreshProgress, speed]);

  useEffect(() => {
    setSpeed(getPlaybackSpeed());
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedId = Number(params.get("play"));
    if (!params.has("play")) return;

    const video = deepLearningVideos.find((item) => item.id === requestedId);
    if (video) {
      const dayIndex = video.day - 1;
      const videoIndex = (dayVideos[video.day] || []).findIndex((item) => item.id === video.id);
      if (videoIndex >= 0) {
        const watchProgressKey = `deep-learning:${video.id}`;
        setExpandedDay(video.day);
        setPlayerVideo({
          title: video.title,
          duration: `${video.duration}m`,
          completed: getDLProgress()[dayIndex]?.[videoIndex] || false,
          videoId: video.videoId,
          dayIndex,
          videoIndex,
          watchProgressKey,
          resumeAtSeconds: getVideoWatchProgress(watchProgressKey).seconds,
          youtubeUrl: video.videoId
            ? undefined
            : `https://www.youtube.com/results?search_query=${encodeURIComponent(
                `${video.title} CampusX 100 Days of Deep Learning`
              )}`,
        });
      }
    }

    router.replace("/deep-learning", { scroll: false });
  }, [dayVideos, router]);

  const toggleVideoHandler = (dayIndex: number, videoIndex: number) => {
    const nextProgress = progress.map((day) => [...day]);
    nextProgress[dayIndex][videoIndex] = !nextProgress[dayIndex][videoIndex];
    setProgress(nextProgress);

    toggleVideo(dayIndex, videoIndex);

    const video = dayVideos[dayIndex + 1]?.[videoIndex];
    const completed = nextProgress[dayIndex][videoIndex];

    if (video && completed) {
      addActivityLog({
        type: "video",
        name: video.title,
        timestamp: Date.now(),
      });

      window.showToast?.(`${video.title} done`, "OK");

      if (nextProgress[dayIndex].every(Boolean)) {
        window.showToast?.(`Day ${dayIndex + 1} complete`, "DAY");
      }

      checkAndAwardBadges().forEach((badgeId) => {
        window.showToast?.(`Badge unlocked: ${badgeId}`, "XP");
      });
    }

    refreshProgress(speed);
  };

  const handleMarkDay = (dayIndex: number) => {
    const nextProgress = progress.map((day) => [...day]);
    const dayProgress = nextProgress[dayIndex];
    if (!dayProgress) return;

    const allCompleted = dayProgress.every(Boolean);
    nextProgress[dayIndex] = dayProgress.map(() => !allCompleted);
    setProgress(nextProgress);
    setDLProgress(nextProgress);

    if (!allCompleted) {
      addActivityLog({
        type: "topic",
        name: `Day ${dayIndex + 1}: ${dayNames[dayIndex]}`,
        timestamp: Date.now(),
      });
      window.showToast?.(`Day ${dayIndex + 1} complete`, "DAY");

      checkAndAwardBadges().forEach((badgeId) => {
        window.showToast?.(`Badge unlocked: ${badgeId}`, "XP");
      });
    }

    refreshProgress(speed);
  };

  const handleSpeedChange = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    setPlaybackSpeed(nextSpeed);
  };

  const saveWatchProgress = (key: string, seconds: number, duration: number) => {
    setVideoWatchProgress(key, seconds, duration);
    setWatchProgress((current) => ({ ...current, [key]: { seconds, duration } }));
  };

  const markPlayerVideoComplete = () => {
    if (!playerVideo || playerVideo.completed) return;
    toggleVideoHandler(playerVideo.dayIndex, playerVideo.videoIndex);
    setPlayerVideo((current) =>
      current ? { ...current, completed: true } : current
    );
  };

  if (progress.length === 0) {
    return (
      <div className="mx-auto max-w-5xl rounded-2xl border border-[var(--lj-border)] bg-white/85 p-8 text-center text-[var(--lj-text-secondary)]">
        Loading tracker...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="rounded-2xl border border-[var(--lj-border)] bg-white/90 p-6 shadow-2xl shadow-black/20 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <h1 className="text-4xl font-semibold leading-tight tracking-tight text-[var(--lj-text)] sm:text-5xl">
              100 Days of Deep Learning
            </h1>
          </div>

          <div className="w-full rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface-elevated)] p-4 lg:w-80">
            <ProgressBar
              completed={dlProgress.completed}
              total={dlProgress.total}
              label="Video progress"
              percentage={dlProgress.percentage}
              accentColor="#7C6FFF"
            />
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Videos done"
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
          label="Time left"
          value={remainingHours}
          suffix="hrs"
          Icon={Timer}
          tone="#F5C775"
        />
        <StatCard
          label="Days cleared"
          value={completedDays}
          suffix="/ 7"
          Icon={ListChecks}
          tone="#3EE0A0"
        />
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--lj-border)] bg-white/80 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface-elevated)] text-[var(--lj-text-secondary)]">
            <Gauge size={19} />
          </div>
          <div>
            <p className="text-sm font-semibold text-[var(--lj-text)]">
              Playback speed
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface-elevated)] p-1">
          {[1, 1.25, 1.5].map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => handleSpeedChange(item)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold tabular-nums transition ${
                speed === item
                  ? "bg-[var(--lj-primary-deep)] text-white shadow-lg shadow-[#7C6FFF]/20"
                  : "text-[var(--lj-text-secondary)] hover:bg-black/[0.04] hover:text-[var(--lj-text)]"
              }`}
            >
              {item}x
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--lj-border)] bg-white/80 p-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-xl font-semibold text-[var(--lj-text)]">Days and lessons</h2>
      </section>

      <section className="space-y-4">
        {[1, 2, 3, 4, 5, 6, 7].map((day) => {
          const videos = dayVideos[day] || [];
          const dayProgress = progress[day - 1] || [];
          const completedCount = dayProgress.filter(Boolean).length;
          const dayPercentage =
            videos.length > 0
              ? Math.round((completedCount / videos.length) * 100)
              : 0;
          const isExpanded = expandedDay === day;
          const accent = dayAccents[day - 1];
          const complete = videos.length > 0 && completedCount === videos.length;

          return (
            <article
              id={`day-${day}`}
              key={day}
              className={`overflow-hidden rounded-2xl border bg-white/85 transition ${
                complete
                  ? "border-[#3EE0A0]/35 shadow-lg shadow-[#3EE0A0]/5"
                  : "border-[var(--lj-border)]"
              }`}
            >
              <div className="flex flex-col gap-4 p-4 transition hover:bg-black/[0.02] sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <button
                  type="button"
                  onClick={() => setExpandedDay(isExpanded ? 0 : day)}
                  className="flex min-w-0 flex-1 items-center gap-4 text-left"
                >
                  <div
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border text-lg font-semibold tabular-nums"
                    style={{
                      borderColor: `${accent}55`,
                      backgroundColor: `${accent}18`,
                      color: accent,
                    }}
                  >
                    {day}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2
                        className={`text-lg font-semibold ${
                          complete
                            ? "text-[var(--lj-text-muted)] line-through"
                            : "text-[var(--lj-text)]"
                        }`}
                      >
                        Day {day}: {dayNames[day - 1]}
                      </h2>
                      {complete && (
                        <span className="rounded-full border border-[#3EE0A0]/35 bg-[#3EE0A0]/10 px-2 py-1 text-xs font-semibold text-[#24724E]">
                          Complete
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-[var(--lj-text-secondary)]">
                      {completedCount}/{videos.length} videos complete
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-4 sm:min-w-72">
                  <ProgressBar
                    completed={completedCount}
                    total={videos.length}
                    percentage={dayPercentage}
                    accentColor={accent}
                    compact
                  />
                  <button
                    type="button"
                    title={
                      complete
                        ? "Mark day incomplete"
                        : "Mark day complete"
                    }
                    aria-label={
                      complete
                        ? "Mark day incomplete"
                        : "Mark day complete"
                    }
                    onClick={() => handleMarkDay(day - 1)}
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition ${
                      complete
                        ? "border-[#3EE0A0]/50 bg-[#3EE0A0]/15 text-[#23754F]"
                        : "border-black/15 bg-[var(--lj-surface-elevated)] text-[var(--lj-text-muted)] hover:border-[#3EE0A0]/50 hover:text-[#23754F]"
                    }`}
                  >
                    <CheckCircle2 size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label="Toggle day lessons"
                    onClick={() => setExpandedDay(isExpanded ? 0 : day)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--lj-text-secondary)] transition hover:bg-black/[0.04] hover:text-[var(--lj-text)]"
                  >
                    <ChevronDown
                      size={22}
                      className={`transition ${isExpanded ? "rotate-180" : ""}`}
                    />
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="border-t border-[var(--lj-border)] p-3 sm:p-5">
                  <div className="space-y-2">
                    {videos.map((video, index) => {
                      const done = dayProgress[index] || false;
                      const watchKey = `deep-learning:${video.id}`;
                      const watched = watchProgress[watchKey]?.seconds || 0;
                      const durationSeconds = watchProgress[watchKey]?.duration || video.duration * 60;
                      const watchPercent = durationSeconds > 0 ? Math.min(100, watched / durationSeconds * 100) : 0;
                      return (
                        <div
                          key={video.id}
                          className={`group flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                            done
                              ? "border-[#3EE0A0]/25 bg-[#3EE0A0]/10"
                              : "border-[var(--lj-border)] bg-[var(--lj-surface-elevated)] hover:border-black/15 hover:bg-black/[0.03]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={done}
                            onChange={() => toggleVideoHandler(day - 1, index)}
                            className="sr-only"
                          />
                          <button
                            type="button"
                            onClick={() => toggleVideoHandler(day - 1, index)}
                            aria-label={done ? "Mark video incomplete" : "Mark video complete"}
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                              done
                                ? "border-[#3EE0A0]/50 bg-[#3EE0A0]/15 text-[#23754F]"
                                : "border-black/15 bg-[var(--lj-surface-elevated)] text-[var(--lj-text-muted)] group-hover:text-[var(--lj-text)]"
                            }`}
                          >
                            {done ? <CheckCircle2 size={18} /> : <PlayCircle size={17} />}
                          </button>
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() =>
                                setPlayerVideo({
                                  title: video.title,
                                  duration: `${video.duration}m`,
                                  completed: done,
                                  videoId: video.videoId,
                                  dayIndex: day - 1,
                                  videoIndex: index,
                                  watchProgressKey: watchKey,
                                  resumeAtSeconds: watched,
                                  youtubeUrl: video.videoId
                                    ? undefined
                                    : `https://www.youtube.com/results?search_query=${encodeURIComponent(
                                        `${video.title} CampusX 100 Days of Deep Learning`
                                      )}`,
                                })
                              }
                              className={`block w-full text-left text-sm font-medium leading-6 transition hover:text-[var(--lj-text)] ${
                                done
                                  ? "text-[var(--lj-text-muted)] line-through"
                                  : "text-[var(--lj-text)]"
                              }`}
                            >
                              {video.title}
                            </button>
                            {!done && (
                              <div className="mt-2 flex items-center gap-2">
                                <div className="h-1 min-w-12 flex-1 overflow-hidden rounded-full bg-black/10">
                                  <div className="h-full rounded-full bg-[var(--lj-primary-deep)] transition-[width] duration-500" style={{ width: `${watchPercent}%` }} />
                                </div>
                                <span className="shrink-0 text-[10px] tabular-nums text-[var(--lj-text-muted)]">{formatWatchTime(watched)} / {formatWatchTime(durationSeconds)}</span>
                              </div>
                            )}
                          </div>
                          <span className="shrink-0 rounded-full border border-[var(--lj-border)] px-2 py-1 text-xs tabular-nums text-[var(--lj-text-secondary)]">
                            {video.duration}m
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {videos[0]?.tip && (
                    <div
                      className="mt-4 rounded-xl border p-4 text-sm leading-6"
                      style={{
                        borderColor: `${accent}33`,
                        backgroundColor: `${accent}10`,
                        color: "#D7D7D7",
                      }}
                    >
                      {videos[0].tip}
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>

      <VideoPlayerModal
        video={playerVideo}
        onClose={() => setPlayerVideo(null)}
        onMarkComplete={markPlayerVideoComplete}
        playbackSpeed={speed}
        onPlaybackSpeedChange={handleSpeedChange}
        onWatchProgress={saveWatchProgress}
      />
    </div>
  );
}

function formatWatchTime(seconds: number): string {
  const total = Math.floor(Math.max(0, seconds));
  const minutes = Math.floor(total / 60);
  const remainingSeconds = total % 60;
  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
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
    <div className="rounded-2xl border border-[var(--lj-border)] bg-white/85 p-4">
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
      <p className="text-sm text-[var(--lj-text-muted)]">
        {label}
      </p>
      <div className="mt-3 flex items-end gap-1">
        <span className="text-3xl font-semibold tabular-nums text-[var(--lj-text)]">{value}</span>
        <span className="pb-1 text-sm text-[var(--lj-text-secondary)]">{suffix}</span>
      </div>
    </div>
  );
}
