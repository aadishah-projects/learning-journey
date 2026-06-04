"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Link as LinkIcon,
  PlayCircle,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import ProgressBar from "@/components/ProgressBar";
import VideoPlayerModal, { type PlayerVideo } from "@/components/VideoPlayerModal";
import {
  addActivityLog,
  getImportedPlaylists,
  getPlaylistCompleted,
  setImportedPlaylists,
  setPlaylistCompleted,
  type ImportedPlaylist,
} from "@/lib/storage";

interface ImportedPlaylistsProps {
  scopeId: string;
  accentColor?: string;
  title?: string;
  description?: string;
  buttonLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
}

export default function ImportedPlaylists({
  scopeId,
  accentColor = "#7C6FFF",
  title = "Tutorial playlists",
  description = "Import YouTube playlists and track them beside the main checklist.",
  buttonLabel = "Add Tutorial Playlist",
  emptyTitle = "No playlists yet",
  emptyDescription = "Import a YouTube playlist to start tracking tutorial videos here.",
}: ImportedPlaylistsProps) {
  const [playlists, setPlaylists] = useState<ImportedPlaylist[]>([]);
  const [completedMap, setCompletedMap] = useState<Record<string, string[]>>({});
  const [expandedId, setExpandedId] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [playlistUrl, setPlaylistUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [playerVideo, setPlayerVideo] = useState<
    (PlayerVideo & { playlistId: string; videoId: string }) | null
  >(null);

  useEffect(() => {
    const saved = getImportedPlaylists(scopeId);
    setPlaylists(saved);
    setExpandedId(saved[0]?.playlistId || "");
    setCompletedMap(
      Object.fromEntries(
        saved.map((playlist) => [
          playlist.playlistId,
          getPlaylistCompleted(playlist.playlistId),
        ])
      )
    );
  }, [scopeId]);

  const importPlaylist = async () => {
    if (!playlistUrl.trim()) return;
    setImporting(true);

    try {
      const response = await fetch("/api/youtube-playlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ playlistUrl }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Playlist import failed.");
      }

      const nextPlaylist: ImportedPlaylist = {
        playlistId: data.playlistId,
        playlistTitle: data.playlistTitle,
        videos: data.videos,
        addedAt: Date.now(),
      };
      const withoutDuplicate = playlists.filter(
        (playlist) => playlist.playlistId !== nextPlaylist.playlistId
      );
      const nextPlaylists = [...withoutDuplicate, nextPlaylist];
      setPlaylists(nextPlaylists);
      setImportedPlaylists(scopeId, nextPlaylists);
      setCompletedMap((current) => ({
        ...current,
        [nextPlaylist.playlistId]: current[nextPlaylist.playlistId] || [],
      }));
      setExpandedId(nextPlaylist.playlistId);
      setPlaylistUrl("");
      setImportOpen(false);
      window.showToast?.("Playlist imported", "OK");
    } catch (error) {
      window.showToast?.(
        error instanceof Error ? error.message : "Playlist import failed",
        "ERR"
      );
    } finally {
      setImporting(false);
    }
  };

  const removePlaylist = (playlistId: string) => {
    if (!confirm("Remove this playlist and its progress?")) return;
    const nextPlaylists = playlists.filter(
      (playlist) => playlist.playlistId !== playlistId
    );
    setPlaylists(nextPlaylists);
    setImportedPlaylists(scopeId, nextPlaylists);
    setPlaylistCompleted(playlistId, []);
    setCompletedMap((current) => {
      const next = { ...current };
      delete next[playlistId];
      return next;
    });
  };

  const markVideo = (playlist: ImportedPlaylist, videoId: string) => {
    const current = completedMap[playlist.playlistId] || [];
    const video = playlist.videos.find((item) => item.videoId === videoId);
    const alreadyCompleted = current.includes(videoId);
    const nextCompleted = alreadyCompleted
      ? current.filter((id) => id !== videoId)
      : [...current, videoId];

    setCompletedMap((map) => ({
      ...map,
      [playlist.playlistId]: nextCompleted,
    }));
    setPlaylistCompleted(playlist.playlistId, nextCompleted);

    if (!alreadyCompleted && video) {
      addActivityLog({
        type: "video",
        name: video.title,
        timestamp: Date.now(),
      });
      window.showToast?.(`${video.title} done`, "OK");
    }
  };

  const markPlayerVideoComplete = () => {
    if (!playerVideo) return;
    const playlist = playlists.find(
      (item) => item.playlistId === playerVideo.playlistId
    );
    if (!playlist) return;

    if (!(completedMap[playlist.playlistId] || []).includes(playerVideo.videoId)) {
      markVideo(playlist, playerVideo.videoId);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#151515]/80 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-mono text-xl font-black text-white">
            {title}
          </h2>
          <p className="mt-1 text-sm text-[#A7A7A7]">
            {description}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setImportOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#2A2A2A] bg-white/[0.03] px-4 py-3 text-sm font-semibold text-white transition hover:border-[#7C6FFF]/60 hover:bg-[#7C6FFF]/10"
        >
          <Plus size={17} />
          {buttonLabel}
        </button>
      </div>

      {playlists.length === 0 && (
        <div className="rounded-2xl border border-dashed border-white/15 bg-[#151515]/60 p-8 text-center">
          <PlayCircle size={34} className="mx-auto text-[#F5C775]" />
          <h3 className="mt-4 font-mono text-lg font-black text-white">
            {emptyTitle}
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#A7A7A7]">
            {emptyDescription}
          </p>
        </div>
      )}

      {playlists.map((playlist) => (
        <PlaylistCard
          key={playlist.playlistId}
          playlist={playlist}
          completedIds={completedMap[playlist.playlistId] || []}
          expanded={expandedId === playlist.playlistId}
          accentColor={accentColor}
          onToggleExpanded={() =>
            setExpandedId((current) =>
              current === playlist.playlistId ? "" : playlist.playlistId
            )
          }
          onRemove={() => removePlaylist(playlist.playlistId)}
          onToggleVideo={(videoId) => markVideo(playlist, videoId)}
          onOpenVideo={(video) =>
            setPlayerVideo({
              videoId: video.videoId,
              playlistId: playlist.playlistId,
              title: video.title,
              duration: video.duration,
              completed: (completedMap[playlist.playlistId] || []).includes(
                video.videoId
              ),
            })
          }
        />
      ))}

      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#2A2A2A] bg-[#141414] p-6 shadow-2xl shadow-black/40">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-mono text-lg font-black text-white">
                Import playlist
              </h3>
              <button
                type="button"
                aria-label="Close playlist importer"
                onClick={() => setImportOpen(false)}
                className="text-[#A7A7A7] transition hover:text-white"
              >
                <X size={21} />
              </button>
            </div>
            <label className="block text-sm font-medium text-[#A7A7A7]">
              YouTube Playlist URL
            </label>
            <div className="mt-2 flex items-center gap-2 rounded-lg border border-[#2A2A2A] bg-[#1A1A1A] px-3 py-2 focus-within:border-[#7C6FFF]/70">
              <LinkIcon size={18} className="text-[#6B6B6B]" />
              <input
                value={playlistUrl}
                onChange={(event) => setPlaylistUrl(event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-[#6B6B6B]"
                placeholder="https://www.youtube.com/playlist?list=..."
              />
            </div>
            <button
              type="button"
              onClick={importPlaylist}
              disabled={importing || !playlistUrl.trim()}
              className="mt-5 w-full rounded-lg bg-[#7C6FFF] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#6B5EF4] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {importing ? "Importing..." : "Import"}
            </button>
          </div>
        </div>
      )}

      <VideoPlayerModal
        video={playerVideo}
        onClose={() => setPlayerVideo(null)}
        onMarkComplete={markPlayerVideoComplete}
      />
    </section>
  );
}

function PlaylistCard({
  playlist,
  completedIds,
  expanded,
  accentColor,
  onToggleExpanded,
  onRemove,
  onToggleVideo,
  onOpenVideo,
}: {
  playlist: ImportedPlaylist;
  completedIds: string[];
  expanded: boolean;
  accentColor: string;
  onToggleExpanded: () => void;
  onRemove: () => void;
  onToggleVideo: (videoId: string) => void;
  onOpenVideo: (video: ImportedPlaylist["videos"][number]) => void;
}) {
  const completion = useMemo(() => {
    const completed = completedIds.length;
    const total = playlist.videos.length;
    return {
      completed,
      total,
      percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
    };
  }, [completedIds.length, playlist.videos.length]);

  return (
    <article className="overflow-hidden rounded-2xl border border-white/10 bg-[#151515]/85">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <button
          type="button"
          onClick={onToggleExpanded}
          className="flex min-w-0 flex-1 items-center gap-4 text-left"
        >
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
            style={{
              borderColor: `${accentColor}55`,
              backgroundColor: `${accentColor}18`,
              color: accentColor,
            }}
          >
            <PlayCircle size={21} />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-mono text-lg font-black text-white">
              {playlist.playlistTitle}
            </h3>
            <p className="mt-1 text-sm text-[#A7A7A7]">
              {completion.completed}/{completion.total} videos complete
            </p>
          </div>
        </button>

        <div className="flex items-center gap-3 sm:min-w-80">
          <ProgressBar
            completed={completion.completed}
            total={completion.total}
            percentage={completion.percentage}
            accentColor={accentColor}
            compact
          />
          <button
            type="button"
            aria-label="Remove playlist"
            onClick={onRemove}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#A7A7A7] transition hover:bg-red-500/10 hover:text-red-300"
          >
            <Trash2 size={17} />
          </button>
          <button
            type="button"
            aria-label="Toggle playlist"
            onClick={onToggleExpanded}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#A7A7A7] transition hover:bg-white/[0.05] hover:text-white"
          >
            <ChevronDown
              size={21}
              className={`transition ${expanded ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-2 border-t border-white/10 p-3 sm:p-5">
          {playlist.videos.map((video) => {
            const done = completedIds.includes(video.videoId);
            return (
              <div
                key={video.videoId}
                className={`group flex items-center gap-3 rounded-xl border p-3 transition ${
                  done
                    ? "border-[#3EE0A0]/25 bg-[#3EE0A0]/10"
                    : "border-white/10 bg-black/20 hover:border-white/20 hover:bg-white/[0.04]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggleVideo(video.videoId)}
                  aria-label={done ? "Mark video incomplete" : "Mark video complete"}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                    done
                      ? "border-[#3EE0A0]/50 bg-[#3EE0A0]/15 text-[#3EE0A0]"
                      : "border-white/15 bg-black/25 text-[#696969] group-hover:text-white"
                  }`}
                >
                  {done ? <CheckCircle2 size={18} /> : <PlayCircle size={17} />}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenVideo(video)}
                  className={`min-w-0 flex-1 text-left text-sm font-medium leading-6 transition hover:text-white ${
                    done ? "text-[#8A8A8A] line-through" : "text-[#F0F0F0]"
                  }`}
                >
                  {video.title}
                </button>
                <span className="shrink-0 rounded-full border border-white/10 px-2 py-1 font-mono text-xs text-[#A7A7A7]">
                  {video.duration}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}
