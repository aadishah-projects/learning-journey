"use client";

import Link from "next/link";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, ListVideo, LoaderCircle, Plus, Search, Trash2, X } from "lucide-react";
import ProgressBar from "@/components/ProgressBar";
import {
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
  buttonLabel?: string;
  emptyTitle?: string;
}

export default function ImportedPlaylists({
  scopeId,
  accentColor = "#7C6FFF",
  title = "Tutorial playlists",
  buttonLabel = "Add playlist",
  emptyTitle = "Nothing in your library yet",
}: ImportedPlaylistsProps) {
  const [playlists, setPlaylists] = useState<ImportedPlaylist[]>([]);
  const [completedMap, setCompletedMap] = useState<Record<string, string[]>>({});
  const [importOpen, setImportOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [playlistUrl, setPlaylistUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [ready, setReady] = useState(false);
  const [holdingId, setHoldingId] = useState("");
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const saved = getImportedPlaylists(scopeId);
    setPlaylists(saved);
    const refreshProgress = () => setCompletedMap(Object.fromEntries(
      getImportedPlaylists(scopeId).map((playlist) => [
        playlist.playlistId,
        getPlaylistCompleted(playlist.playlistId),
      ])
    ));
    refreshProgress();
    window.addEventListener("learning-playlist-progress-changed", refreshProgress);
    window.addEventListener("storage", refreshProgress);
    setReady(true);
    return () => {
      window.removeEventListener("learning-playlist-progress-changed", refreshProgress);
      window.removeEventListener("storage", refreshProgress);
    };
  }, [scopeId]);

  const visiblePlaylists = useMemo(() => playlists.filter((playlist) =>
    playlist.playlistTitle.toLowerCase().includes(search.trim().toLowerCase())
  ), [playlists, search]);
  const completedPlaylists = visiblePlaylists.filter((playlist) => isPlaylistComplete(playlist, completedMap));
  const separatePagePlaylists = visiblePlaylists.filter((playlist) =>
    playlist.separatePage && !isPlaylistComplete(playlist, completedMap)
  );
  const pendingPlaylists = visiblePlaylists.filter((playlist) =>
    !playlist.separatePage && !isPlaylistComplete(playlist, completedMap)
  );

  const stopHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    setHoldingId("");
  };

  const removePlaylist = (playlistId: string) => {
    const next = playlists.filter((playlist) => playlist.playlistId !== playlistId);
    setPlaylists(next);
    setImportedPlaylists(scopeId, next);
    setPlaylistCompleted(playlistId, []);
    setCompletedMap((current) => {
      const result = { ...current };
      delete result[playlistId];
      return result;
    });
    window.showToast?.("Playlist removed", "OK");
  };

  const startHold = (playlistId: string) => {
    stopHold();
    setHoldingId(playlistId);
    holdTimer.current = setTimeout(() => removePlaylist(playlistId), 1100);
  };

  const toggleSeparatePage = (playlistId: string) => {
    const next = playlists.map((playlist) => playlist.playlistId === playlistId
      ? { ...playlist, separatePage: !playlist.separatePage }
      : playlist
    );
    setPlaylists(next);
    setImportedPlaylists(scopeId, next);
  };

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
      if (!response.ok) throw new Error(data.error || "Playlist import failed.");

      const imported: ImportedPlaylist = {
        playlistId: data.playlistId,
        playlistTitle: data.playlistTitle,
        videos: data.videos,
        addedAt: Date.now(),
        separatePage: false,
      };
      const next = [...playlists.filter((item) => item.playlistId !== imported.playlistId), imported];
      setPlaylists(next);
      setImportedPlaylists(scopeId, next);
      setCompletedMap((current) => ({ ...current, [imported.playlistId]: current[imported.playlistId] || [] }));
      setPlaylistUrl("");
      setImportOpen(false);
      window.showToast?.("Playlist ready to study", "OK");
    } catch (error) {
      window.showToast?.(error instanceof Error ? error.message : "Playlist import failed", "ERR");
    } finally {
      setImporting(false);
    }
  };

  useEffect(() => () => { if (holdTimer.current) clearTimeout(holdTimer.current); }, []);

  const renderCompactPlaylist = (playlist: ImportedPlaylist, complete: boolean) => {
    const completed = completedMap[playlist.playlistId] || [];
    const holding = holdingId === playlist.playlistId;
    return (
      <article key={playlist.playlistId} className="flex items-center gap-3 border-b border-[var(--lj-border)] py-3 last:border-0">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${complete ? "bg-[#3EE0A0]/10 text-[#208563]" : "bg-[#F3F1EB] text-[var(--lj-text-secondary)]"}`}>
          {complete ? <CheckCircle2 size={17} /> : <ListVideo size={17} />}
        </span>
        <div className="min-w-0 flex-1">
          {playlist.separatePage ? (
            <Link href={playlistPath(playlist.playlistId)} className="block truncate text-sm font-semibold text-[var(--lj-text)] hover:text-[var(--lj-primary-text)]">
              {playlist.playlistTitle}
            </Link>
          ) : (
            <p className="truncate text-sm font-semibold text-[var(--lj-text)]">{playlist.playlistTitle}</p>
          )}
          <p className="mt-0.5 text-xs text-[var(--lj-text-secondary)]">
            {complete ? `${playlist.videos.length} lessons complete` : `${playlist.videos.length} lessons`}
          </p>
        </div>
        {complete && playlist.separatePage && (
          <Link href={playlistPath(playlist.playlistId)} className="hidden text-xs font-semibold text-[var(--lj-primary-text)] sm:inline">Review</Link>
        )}
        <PlaylistPageToggle playlist={playlist} onToggle={toggleSeparatePage} />
        <button type="button" title="Press and hold to remove" aria-label={holding ? "Keep holding to remove playlist" : "Hold to remove playlist"} onPointerDown={() => startHold(playlist.playlistId)} onPointerUp={stopHold} onPointerLeave={stopHold} onKeyDown={(event) => { if (!event.repeat && (event.key === " " || event.key === "Enter")) startHold(playlist.playlistId); }} onKeyUp={(event) => { if (event.key === " " || event.key === "Enter") stopHold(); }} className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-[#8C8D84] transition hover:bg-red-50 hover:text-red-600 active:scale-95"><span className="absolute inset-y-0 left-0 bg-red-100 transition-[width] duration-[1100ms] ease-linear" style={{ width: holding ? "100%" : "0%" }} /><Trash2 size={15} className="relative" /></button>
      </article>
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)] p-5 shadow-[0_14px_45px_rgba(35,32,22,.05)] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[var(--lj-text)]">{title}</h2>
        </div>
        <div className="flex gap-2">
          <button type="button" aria-label="Search playlists" onClick={() => setSearchOpen((open) => !open)} className="rounded-full border border-[var(--lj-border)] p-3 text-[#53554D] transition hover:bg-[#F1EFE8] active:scale-95"><Search size={18} /></button>
          <MagneticButton onClick={() => setImportOpen(true)} accentColor={accentColor}><Plus size={17} />{buttonLabel}</MagneticButton>
        </div>
      </div>

      {searchOpen && <input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a playlist…" className="w-full rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 py-3 text-[var(--lj-text)] outline-none placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]" />}

      {!ready ? <div className="grid gap-3 md:grid-cols-2">{[0, 1].map((item) => <div key={item} className="h-32 animate-pulse rounded-2xl border border-[var(--lj-border)] bg-white/80" />)}</div> : visiblePlaylists.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/15 bg-white/60 px-6 py-14 text-center">
          <ListVideo size={30} className="mx-auto text-[#5B4AD8]" />
          <h3 className="mt-4 text-lg font-semibold text-[var(--lj-text)]">{search ? "No matching playlists" : emptyTitle}</h3>
        </div>
      ) : (
        <div className="space-y-7">
          {separatePagePlaylists.length > 0 && <section>
            <h3 className="mb-2 text-sm font-semibold text-[var(--lj-text-secondary)]">Separate pages</h3>
            <div className="grid gap-3 md:grid-cols-2">
              {separatePagePlaylists.map((playlist) => {
            const completed = completedMap[playlist.playlistId] || [];
            const percent = playlist.videos.length ? Math.round(completed.length / playlist.videos.length * 100) : 0;
            const holding = holdingId === playlist.playlistId;
            return <article key={playlist.playlistId} className="rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)] p-5">
              <div className="flex items-start justify-between gap-3">
                <Link href={playlistPath(playlist.playlistId)} className="min-w-0 flex-1 text-lg font-semibold text-[var(--lj-text)] hover:text-[var(--lj-primary-text)]">{playlist.playlistTitle}</Link>
                <div className="flex shrink-0 items-center gap-2"><PlaylistPageToggle playlist={playlist} onToggle={toggleSeparatePage} /><RemovePlaylistButton holding={holding} onPointerDown={() => startHold(playlist.playlistId)} onPointerUp={stopHold} onPointerLeave={stopHold} onKeyDown={(event) => { if (!event.repeat && (event.key === " " || event.key === "Enter")) startHold(playlist.playlistId); }} onKeyUp={(event) => { if (event.key === " " || event.key === "Enter") stopHold(); }} /></div>
              </div>
              <div className="mt-3 flex items-center justify-between text-sm text-[#696A62]"><span>{playlist.videos.length} lessons</span><span className="tabular-nums">{completed.length}/{playlist.videos.length}</span></div>
              <div className="mt-3">
                <ProgressBar completed={completed.length} total={playlist.videos.length} percentage={percent} accentColor={accentColor} compact />
              </div>
              <Link href={playlistPath(playlist.playlistId)} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[var(--lj-primary-text)]">Open page <ArrowRight size={16} /></Link>
            </article>;
              })}
            </div>
          </section>}

          {pendingPlaylists.length > 0 && <section className="rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 py-2 sm:px-5">
            <h3 className="pt-2 text-sm font-semibold text-[var(--lj-text-secondary)]">Pending</h3>
            {pendingPlaylists.map((playlist) => renderCompactPlaylist(playlist, false))}
          </section>}

          {completedPlaylists.length > 0 && <section className="rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 py-2 sm:px-5">
            <h3 className="pt-2 text-sm font-semibold text-[var(--lj-text-secondary)]">Completed</h3>
            {completedPlaylists.map((playlist) => renderCompactPlaylist(playlist, true))}
          </section>}
        </div>
      )}

      {importOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#22231F]/55 p-4 backdrop-blur-sm" onMouseDown={() => setImportOpen(false)}><form onSubmit={(event) => { event.preventDefault(); void importPlaylist(); }} onMouseDown={(event) => event.stopPropagation()} className="w-full max-w-md rounded-3xl border border-[var(--lj-border)] bg-[var(--lj-surface)] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between"><h3 className="text-2xl font-semibold text-[var(--lj-text)]">Add a playlist</h3><button type="button" aria-label="Close importer" onClick={() => setImportOpen(false)} className="rounded-full p-2 text-[#66675F] hover:bg-black/5"><X size={19} /></button></div>
        <label htmlFor="playlist-url" className="text-sm font-medium text-[#55564F]">YouTube playlist URL</label><input id="playlist-url" type="url" required value={playlistUrl} onChange={(event) => setPlaylistUrl(event.target.value)} placeholder="https://youtube.com/playlist?list=…" className="mt-2 w-full rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 py-3 text-sm text-[var(--lj-text)] outline-none focus:border-[#7C6FFF]" />
        <button type="submit" disabled={importing || !playlistUrl.trim()} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--lj-primary-deep)] px-4 py-3 font-semibold text-white transition hover:bg-[#4939C3] active:scale-[.98] disabled:cursor-wait disabled:opacity-70">{importing ? <LoaderCircle size={17} className="animate-spin" /> : <Plus size={17} />}{importing ? "Fetching playlist…" : "Import playlist"}</button>
      </form></div>}
    </section>
  );
}

function MagneticButton({ children, onClick, accentColor }: { children: ReactNode; onClick: () => void; accentColor: string }) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  return <button type="button" onClick={onClick} onPointerMove={(event) => {
    if (event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    setOffset({ x: (event.clientX - rect.left - rect.width / 2) * .12, y: (event.clientY - rect.top - rect.height / 2) * .12 });
  }} onPointerLeave={() => setOffset({ x: 0, y: 0 })} style={{ transform: `translate(${offset.x}px, ${offset.y}px)`, backgroundColor: accentColor }} className="inline-flex items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-900/10 transition duration-200 hover:brightness-105 active:scale-95">{children}</button>;
}

function isPlaylistComplete(playlist: ImportedPlaylist, completedMap: Record<string, string[]>) {
  const completed = completedMap[playlist.playlistId] || [];
  return playlist.videos.length > 0 && playlist.videos.every((video) => completed.includes(video.videoId));
}

function playlistPath(playlistId: string) {
  return `/tutorial-playlists/${encodeURIComponent(playlistId)}`;
}

function PlaylistPageToggle({ playlist, onToggle }: { playlist: ImportedPlaylist; onToggle: (playlistId: string) => void }) {
  const enabled = Boolean(playlist.separatePage);
  return (
    <button type="button" role="switch" aria-checked={enabled} aria-label={`Separate page for ${playlist.playlistTitle}`} title={enabled ? "Separate page enabled" : "Enable separate page"} onClick={() => onToggle(playlist.playlistId)} className="inline-flex shrink-0 items-center gap-2 rounded-full px-2 py-1 text-xs font-medium text-[#66675F] transition hover:bg-[#F3F1EA]">
      <span className={`relative flex h-5 w-9 items-center rounded-full px-0.5 transition-colors ${enabled ? "justify-end bg-[var(--lj-primary-deep)]" : "justify-start bg-[#C9C9C1]"}`}><span className="h-4 w-4 rounded-full bg-[var(--lj-surface)] shadow-sm" /></span>
      <span className="whitespace-nowrap">Separate page</span>
    </button>
  );
}

function RemovePlaylistButton({
  holding,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  onKeyDown,
  onKeyUp,
}: {
  holding: boolean;
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerLeave: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
  onKeyUp: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button type="button" title="Press and hold to remove" aria-label={holding ? "Keep holding to remove playlist" : "Hold to remove playlist"} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerLeave={onPointerLeave} onKeyDown={onKeyDown} onKeyUp={onKeyUp} className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-[#8C8D84] transition hover:bg-red-50 hover:text-red-600 active:scale-95">
      <span className="absolute inset-y-0 left-0 bg-red-100 transition-[width] duration-[1100ms] ease-linear" style={{ width: holding ? "100%" : "0%" }} />
      <Trash2 size={15} className="relative" />
    </button>
  );
}
