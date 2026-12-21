"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Link as LinkIcon, LoaderCircle, Plus, X } from "lucide-react";
import {
  getImportedPlaylists,
  setImportedPlaylists,
  type ImportedPlaylist,
} from "@/lib/storage";
import { TUTORIAL_PLAYLIST_SCOPE } from "@/lib/playlistScopes";

export default function HomePlaylistImporter() {
  const router = useRouter();
  const [importOpen, setImportOpen] = useState(false);
  const [playlistUrl, setPlaylistUrl] = useState("");
  const [importing, setImporting] = useState(false);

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
      const saved = getImportedPlaylists(TUTORIAL_PLAYLIST_SCOPE);
      const nextPlaylists = [
        ...saved.filter(
          (playlist) => playlist.playlistId !== nextPlaylist.playlistId
        ),
        nextPlaylist,
      ];

      setImportedPlaylists(TUTORIAL_PLAYLIST_SCOPE, nextPlaylists);
      setPlaylistUrl("");
      setImportOpen(false);
      window.showToast?.("Playlist imported", "OK");
      router.push("/tutorial-playlists");
    } catch (error) {
      window.showToast?.(
        error instanceof Error ? error.message : "Playlist import failed",
        "ERR"
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setImportOpen(true)}
        className="inline-flex items-center justify-center gap-2 rounded-full border border-[var(--lj-border)] bg-white/80 px-4 py-3 text-sm font-semibold text-[var(--lj-text)] transition hover:border-[#8C621B]/40 hover:bg-[#F7F0E0] active:scale-95"
      >
        <Plus size={17} />
        Add Tutorial Playlist
      </button>

      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)] p-6 shadow-2xl shadow-black/40">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[var(--lj-text)]">
                Add tutorial playlist
              </h3>
              <button
                type="button"
                aria-label="Close playlist importer"
                onClick={() => setImportOpen(false)}
                className="text-[var(--lj-text-secondary)] transition hover:text-[var(--lj-text)]"
              >
                <X size={21} />
              </button>
            </div>
            <label className="block text-sm font-medium text-[var(--lj-text-secondary)]">
              YouTube Playlist URL
            </label>
            <div className="mt-2 flex items-center gap-2 rounded-lg border border-[var(--lj-border)] bg-[var(--lj-surface)] px-3 py-2 focus-within:border-[#F5C775]/70">
              <LinkIcon size={18} className="text-[var(--lj-text-muted)]" />
              <input
                value={playlistUrl}
                onChange={(event) => setPlaylistUrl(event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-sm text-[var(--lj-text)] outline-none placeholder:text-[var(--lj-text-muted)]"
                placeholder="https://www.youtube.com/playlist?list=..."
              />
            </div>
            <button
              type="button"
              onClick={importPlaylist}
              disabled={importing || !playlistUrl.trim()}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F5C775] px-4 py-3 text-sm font-semibold text-black transition hover:bg-[#E8B85F] active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {importing ? <LoaderCircle size={17} className="animate-spin" /> : <Plus size={17} />}
              {importing ? "Fetching playlist…" : "Import and open library"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

