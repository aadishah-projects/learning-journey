"use client";

import { useEffect } from "react";
import { CheckCircle2, ExternalLink, X } from "lucide-react";

export interface PlayerVideo {
  videoId?: string;
  title: string;
  duration: string;
  completed: boolean;
  youtubeUrl?: string;
}

interface VideoPlayerModalProps {
  video: PlayerVideo | null;
  onClose: () => void;
  onMarkComplete: () => void;
}

export default function VideoPlayerModal({
  video,
  onClose,
  onMarkComplete,
}: VideoPlayerModalProps) {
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
      onMouseDown={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-[960px] flex-col overflow-hidden rounded-xl border border-[#2A2A2A] bg-[#141414] shadow-2xl shadow-black/40 md:w-[80vw]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#2A2A2A] px-4 py-3">
          <p className="truncate font-mono text-sm font-bold text-white">
            Now playing
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A7A7A7] transition hover:bg-white/[0.05] hover:text-white"
          >
            <X size={19} />
          </button>
        </div>

        <div className="aspect-video w-full bg-black">
          {video.videoId ? (
            <iframe
              src={`https://www.youtube.com/embed/${video.videoId}?autoplay=1&rel=0`}
              title={video.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="h-full w-full"
            />
          ) : (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm leading-6 text-[#A7A7A7]">
              This built-in video does not have a saved YouTube ID yet. Use the
              YouTube button below to search for it.
            </div>
          )}
        </div>

        <div className="space-y-4 p-5">
          <div>
            <h2 className="font-mono text-xl font-black leading-7 text-white">
              {video.title}
            </h2>
            <p className="mt-2 text-sm text-[#A7A7A7]">{video.duration}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleComplete}
              disabled={video.completed}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition ${
                video.completed
                  ? "cursor-not-allowed border border-[#3EE0A0]/35 bg-[#3EE0A0]/10 text-[#9AF2CD]"
                  : "bg-[#7C6FFF] text-white hover:bg-[#6B5EF4]"
              }`}
            >
              <CheckCircle2 size={18} />
              {video.completed ? "Completed" : "Mark as Complete"}
            </button>
            <a
              href={watchUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#2A2A2A] bg-[#1A1A1A] px-4 py-3 text-sm font-semibold text-white transition hover:border-[#7C6FFF]/60 hover:bg-[#7C6FFF]/10"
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
