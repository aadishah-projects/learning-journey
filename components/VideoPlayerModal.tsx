"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ExternalLink, Gauge, X } from "lucide-react";

export interface PlayerVideo {
  videoId?: string;
  title: string;
  duration: string;
  completed: boolean;
  youtubeUrl?: string;
  watchProgressKey?: string;
  resumeAtSeconds?: number;
}

interface VideoPlayerModalProps {
  video: PlayerVideo | null;
  onClose: () => void;
  onMarkComplete: () => void;
  playbackSpeed?: number;
  onPlaybackSpeedChange?: (speed: number) => void;
  onWatchProgress?: (key: string, seconds: number, duration: number) => void;
}

interface YouTubePlayer {
  setPlaybackRate: (rate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  destroy: () => void;
}

interface YouTubeApi {
  Player: new (element: HTMLIFrameElement, options: { events: { onReady: (event: { target: YouTubePlayer }) => void; onStateChange: (event: { data: number; target: YouTubePlayer }) => void } }) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export default function VideoPlayerModal({
  video,
  onClose,
  onMarkComplete,
  playbackSpeed = 1,
  onPlaybackSpeedChange,
  onWatchProgress,
}: VideoPlayerModalProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const [supportedRates, setSupportedRates] = useState<number[]>([1, 1.25, 1.5]);

  useEffect(() => {
    playerRef.current?.setPlaybackRate(playbackSpeed);
  }, [playbackSpeed]);

  useEffect(() => {
    if (!video?.videoId || !iframeRef.current) return;
    let cancelled = false;
    let isPlaying = false;
    let lastSavedAt = 0;
    let progressTimer: ReturnType<typeof setInterval> | null = null;
    const persistProgress = (force = false) => {
      const player = playerRef.current;
      if (!player || !video.watchProgressKey) return;
      try {
        const now = Date.now();
        if (!force && now - lastSavedAt < 5000) return;
        const seconds = player.getCurrentTime();
        const duration = player.getDuration();
        if (!Number.isFinite(seconds) || !Number.isFinite(duration) || duration <= 0) return;
        onWatchProgress?.(video.watchProgressKey, seconds, duration);
        lastSavedAt = now;
      } catch {
        // The player may not expose its time until YouTube finishes loading.
      }
    };
    const mountPlayer = () => {
      if (cancelled || !window.YT || !iframeRef.current) return;
      playerRef.current = new window.YT.Player(iframeRef.current, {
        events: {
          onReady: (event) => {
            playerRef.current = event.target;
            try {
              const rates = (playerRef.current as YouTubePlayer & { getAvailablePlaybackRates?: () => number[] }).getAvailablePlaybackRates?.();
              if (rates?.length) setSupportedRates(rates);
              playerRef.current.setPlaybackRate(playbackSpeed);
              const duration = playerRef.current.getDuration();
              if (video.resumeAtSeconds && video.resumeAtSeconds > 2 && video.resumeAtSeconds < duration - 5) {
                playerRef.current.seekTo(video.resumeAtSeconds, true);
              }
              progressTimer = setInterval(() => {
                if (isPlaying) persistProgress();
              }, 1000);
            } catch {
              // Some YouTube videos do not expose alternate rates.
            }
          },
          onStateChange: (event) => {
            isPlaying = event.data === 1;
            if (!isPlaying) persistProgress(true);
          },
        },
      });
    };

    if (window.YT?.Player) {
      mountPlayer();
    } else {
      const existing = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
      if (!existing) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(script);
      }
      const previousReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previousReady?.();
        mountPlayer();
      };
    }

    return () => {
      persistProgress(true);
      if (progressTimer) clearInterval(progressTimer);
      cancelled = true;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [video?.videoId]);

  useEffect(() => {
    if (!video) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, video]);

  if (!video) return null;

  const watchUrl =
    video.youtubeUrl ||
    (video.videoId
      ? `https://www.youtube.com/watch?v=${video.videoId}`
      : `https://www.youtube.com/results?search_query=${encodeURIComponent(
          video.title
        )}`);

  const handleComplete = () => {
    onMarkComplete();
    window.setTimeout(onClose, 500);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4"
      onMouseDown={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-[960px] flex-col overflow-hidden rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface)] shadow-2xl shadow-black/40 md:w-[80vw]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--lj-border)] px-4 py-3">
          <p className="truncate text-sm font-semibold text-[var(--lj-text)]">
            Now playing
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--lj-text-secondary)] transition hover:bg-black/[0.04] hover:text-[var(--lj-text)]"
          >
            <X size={19} />
          </button>
        </div>

        <div className="aspect-video w-full bg-black">
          {video.videoId ? (
            <iframe
              ref={iframeRef}
              src={`https://www.youtube.com/embed/${video.videoId}?autoplay=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
              title={video.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="h-full w-full"
            />
          ) : (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm leading-6 text-[var(--lj-text-secondary)]">
              Open this lesson on YouTube from the button below.
            </div>
          )}
        </div>

        <div className="space-y-4 p-5">
          <div>
            <h2 className="text-xl font-semibold leading-7 text-[var(--lj-text)]">
              {video.title}
            </h2>
            <p className="mt-2 text-sm text-[var(--lj-text-secondary)]">{video.duration}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface-elevated)] p-3">
            <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--lj-text-secondary)]"><Gauge size={16} />Playback speed</span>
            <div className="ml-auto flex gap-1 rounded-lg bg-[var(--lj-surface-elevated)] p-1" role="group" aria-label="Video playback speed">
              {supportedRates.map((rate) => <button key={rate} type="button" aria-pressed={playbackSpeed === rate} onClick={() => onPlaybackSpeedChange?.(rate)} className={`rounded-md px-3 py-1.5 text-xs font-semibold tabular-nums transition active:scale-95 ${playbackSpeed === rate ? "bg-[var(--lj-primary-deep)] text-white" : "text-[var(--lj-text-secondary)] hover:bg-black/5 hover:text-[var(--lj-text)]"}`}>{rate}x</button>)}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleComplete}
              disabled={video.completed}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition ${
                video.completed
                  ? "cursor-not-allowed border border-[#3EE0A0]/35 bg-[#3EE0A0]/10 text-[#24724E]"
                  : "bg-[var(--lj-primary-deep)] text-white hover:bg-[#4939C3]"
              }`}
            >
              <CheckCircle2 size={18} />
              {video.completed ? "Completed" : "Mark as Complete"}
            </button>
            <a
              href={watchUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 py-3 text-sm font-semibold text-[var(--lj-text)] transition hover:border-[#7C6FFF]/60 hover:bg-[#7C6FFF]/10"
            >
              Watch on YouTube
              <ExternalLink size={17} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
