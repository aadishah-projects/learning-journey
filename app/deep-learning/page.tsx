"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ComponentType } from "react";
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
  setDLProgress,
  setPlaybackSpeed,
  toggleVideo,
} from "@/lib/storage";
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
  }, []);

  useEffect(() => {
    refreshProgress(speed);
  }, [refreshProgress, speed]);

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

  const markPlayerVideoComplete = () => {
    if (!playerVideo || playerVideo.completed) return;
    toggleVideoHandler(playerVideo.dayIndex, playerVideo.videoIndex);
    setPlayerVideo((current) =>
      current ? { ...current, completed: true } : current
    );
  };

  if (progress.length === 0) {
    return (
      <div className="mx-auto max-w-5xl rounded-2xl border border-white/10 bg-[#151515]/85 p-8 text-center text-[#A7A7A7]">
        Loading tracker...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="rounded-2xl border border-white/10 bg-[#151515]/90 p-6 shadow-2xl shadow-black/20 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#7C6FFF]/30 bg-[#7C6FFF]/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#B8B1FF]">
              <BrainMark />
              CampusX playlist
            </div>
            <h1 className="mt-5 font-mono text-4xl font-black leading-tight text-white sm:text-5xl">
              100 Days of Deep Learning
            </h1>
            <p className="mt-3 text-base leading-7 text-[#D2D2D2]">
              84 videos, roughly 44 hours, organized into seven heavy study
              days. Check off work as it actually gets done.
            </p>
          </div>

          <div className="w-full rounded-xl border border-white/10 bg-black/25 p-4 lg:w-80">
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

      <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#151515]/80 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-black/25 text-[#A7A7A7]">
            <Gauge size={19} />
          </div>
          <div>
            <p className="font-mono text-sm font-bold text-white">
              Playback speed
            </p>
            <p className="text-xs text-[#A7A7A7]">
              Time remaining updates instantly.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-black/25 p-1">
          {[1, 1.25, 1.5].map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => handleSpeedChange(item)}
              className={`rounded-lg px-4 py-2 font-mono text-sm font-semibold transition ${
                speed === item
                  ? "bg-[#7C6FFF] text-white shadow-lg shadow-[#7C6FFF]/20"
                  : "text-[#A7A7A7] hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              {item}x
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#151515]/80 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-mono text-xl font-black text-white">
            Days and lessons
          </h2>
          <p className="mt-1 text-sm text-[#A7A7A7]">
            Cross out a day when it is cleared, or expand it to mark lessons.
          </p>
        </div>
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
              className={`overflow-hidden rounded-2xl border bg-[#151515]/85 transition ${
                complete
                  ? "border-[#3EE0A0]/35 shadow-lg shadow-[#3EE0A0]/5"
                  : "border-white/10"
              }`}
            >
              <div className="flex flex-col gap-4 p-4 transition hover:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <button
                  type="button"
                  onClick={() => setExpandedDay(isExpanded ? 0 : day)}
                  className="flex min-w-0 flex-1 items-center gap-4 text-left"
                >
                  <div
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border font-mono text-lg font-black"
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
                        className={`font-mono text-lg font-black ${
                          complete
                            ? "text-[#8A8A8A] line-through"
                            : "text-white"
                        }`}
                      >
                        Day {day}: {dayNames[day - 1]}
                      </h2>
                      {complete && (
                        <span className="rounded-full border border-[#3EE0A0]/35 bg-[#3EE0A0]/10 px-2 py-1 text-xs font-semibold text-[#9AF2CD]">
                          Complete
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-[#A7A7A7]">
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
                        ? "border-[#3EE0A0]/50 bg-[#3EE0A0]/15 text-[#3EE0A0]"
                        : "border-white/15 bg-black/25 text-[#696969] hover:border-[#3EE0A0]/50 hover:text-[#3EE0A0]"
                    }`}
                  >
                    <CheckCircle2 size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label="Toggle day lessons"
                    onClick={() => setExpandedDay(isExpanded ? 0 : day)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#A7A7A7] transition hover:bg-white/[0.05] hover:text-white"
                  >
                    <ChevronDown
                      size={22}
                      className={`transition ${isExpanded ? "rotate-180" : ""}`}
                    />
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="border-t border-white/10 p-3 sm:p-5">
                  <div className="space-y-2">
                    {videos.map((video, index) => {
                      const done = dayProgress[index] || false;
                      return (
                        <div
                          key={video.id}
                          className={`group flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                            done
                              ? "border-[#3EE0A0]/25 bg-[#3EE0A0]/10"
                              : "border-white/10 bg-black/20 hover:border-white/20 hover:bg-white/[0.04]"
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
                                ? "border-[#3EE0A0]/50 bg-[#3EE0A0]/15 text-[#3EE0A0]"
                                : "border-white/15 bg-black/25 text-[#696969] group-hover:text-white"
                            }`}
                          >
                            {done ? <CheckCircle2 size={18} /> : <PlayCircle size={17} />}
                          </button>
                          <span className="min-w-0 flex-1">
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
                                  youtubeUrl: video.videoId
                                    ? undefined
                                    : `https://www.youtube.com/results?search_query=${encodeURIComponent(
                                        `${video.title} CampusX 100 Days of Deep Learning`
                                      )}`,
                                })
                              }
                              className={`block w-full text-left text-sm font-medium leading-6 transition hover:text-white ${
                                done
                                  ? "text-[#8A8A8A] line-through"
                                  : "text-[#F0F0F0]"
                              }`}
                            >
                              {video.title}
                            </button>
                          </span>
                          <span className="shrink-0 rounded-full border border-white/10 px-2 py-1 font-mono text-xs text-[#A7A7A7]">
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
                      <p className="mb-1 font-mono text-xs font-bold uppercase tracking-[0.18em]" style={{ color: accent }}>
                        Study note
                      </p>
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
      />
    </div>
  );
}

function BrainMark() {
  return <span className="h-2 w-2 rounded-full bg-[#7C6FFF] shadow-[0_0_16px_#7C6FFF]" />;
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
    <div className="rounded-2xl border border-white/10 bg-[#151515]/85 p-4">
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
