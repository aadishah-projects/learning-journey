"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, ExternalLink, Play, Search } from "lucide-react";
import ProgressBar from "@/components/ProgressBar";
import VideoPlayerModal, { type PlayerVideo } from "@/components/VideoPlayerModal";
import { getImportedPlaylists, getPlaybackSpeed, getPlaylistCompleted, getVideoWatchProgress, setPlaybackSpeed, setPlaylistCompleted, setVideoWatchProgress, type ImportedPlaylist, type VideoWatchProgress } from "@/lib/storage";

export default function PlaylistStudyPage() {
  const params = useParams<{ playlistId: string }>();
  const playlistId = decodeURIComponent(params.playlistId);
  const [playlist, setPlaylist] = useState<ImportedPlaylist | null>(null);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [playerVideo, setPlayerVideo] = useState<PlayerVideo | null>(null);
  const [playbackSpeed, setSpeed] = useState(1);
  const [watchProgress, setWatchProgress] = useState<Record<string, VideoWatchProgress>>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const found = getImportedPlaylists("tutorials").find((item) => item.playlistId === playlistId && item.separatePage) || null;
    setPlaylist(found);
    setCompletedIds(getPlaylistCompleted(playlistId));
    setSpeed(getPlaybackSpeed());
    setWatchProgress(Object.fromEntries((found?.videos || []).map((video) => {
      const key = `playlist:${playlistId}:${video.videoId}`;
      return [key, getVideoWatchProgress(key)];
    })));
    setReady(true);
  }, [playlistId]);

  const videos = useMemo(() => playlist?.videos.filter((video) => video.title.toLowerCase().includes(search.trim().toLowerCase())) || [], [playlist, search]);

  const toggleVideo = (videoId: string) => {
    const next = completedIds.includes(videoId) ? completedIds.filter((id) => id !== videoId) : [...completedIds, videoId];
    setCompletedIds(next);
    setPlaylistCompleted(playlistId, next);
  };

  const saveWatchProgress = (key: string, seconds: number, duration: number) => {
    setVideoWatchProgress(key, seconds, duration);
    setWatchProgress((current) => ({ ...current, [key]: { seconds, duration } }));
  };

  if (!ready) return <div className="mx-auto max-w-5xl animate-pulse rounded-3xl bg-[var(--lj-surface)] p-8"><div className="h-8 w-2/3 rounded-lg bg-[#E9E6DE]" /><div className="mt-6 h-40 rounded-2xl bg-[#E9E6DE]" /></div>;
  if (!playlist) return <div className="mx-auto max-w-4xl rounded-3xl border border-[var(--lj-border)] bg-[var(--lj-surface)] p-8 text-center"><h1 className="text-2xl font-semibold text-[var(--lj-text)]">Playlist not found</h1><Link href="/tutorial-playlists" className="mt-5 inline-flex items-center gap-2 font-semibold text-[var(--lj-primary-text)]"><ArrowLeft size={17} />Back to your library</Link></div>;

  const total = playlist.videos.length;
  const percent = total ? Math.round(completedIds.length / total * 100) : 0;
  return <div className="mx-auto max-w-5xl space-y-5">
    <Link href="/tutorial-playlists" className="inline-flex items-center gap-2 text-sm font-semibold text-[#63645B] transition hover:text-[var(--lj-primary-text)]"><ArrowLeft size={16} />Your playlists</Link>
    <header className="overflow-hidden rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)]">
      <div className="grid gap-6 p-6 sm:p-8 md:grid-cols-[1fr_auto] md:items-end">
        <div><h1 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight text-[var(--lj-text)] sm:text-5xl">{playlist.playlistTitle}</h1></div>
        <div className="w-full rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface)] p-4 md:w-64"><div className="mb-3 flex justify-between text-sm text-[#66675F]"><span>Lessons</span><span className="tabular-nums text-[var(--lj-text)]">{completedIds.length}/{total}</span></div><ProgressBar completed={completedIds.length} total={total} percentage={percent} accentColor="#5B4AD8" /></div>
      </div>
    </header>
    <section className="rounded-3xl border border-[var(--lj-border)] bg-[var(--lj-surface)] p-4 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><h2 className="text-xl font-semibold text-[var(--lj-text)]">Lessons</h2><label className="flex items-center gap-2 rounded-full border border-[var(--lj-border)] bg-[var(--lj-surface)] px-3 py-2"><Search size={16} className="text-[#7B7C73]" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a lesson" className="w-36 bg-transparent text-sm text-[var(--lj-text)] outline-none placeholder:text-[#999A91]" /></label></div>
      <div className="space-y-2">{videos.map((video) => {
        const done = completedIds.includes(video.videoId);
        const watchKey = `playlist:${playlistId}:${video.videoId}`;
        const watched = watchProgress[watchKey]?.seconds || 0;
        const durationSeconds = watchProgress[watchKey]?.duration || video.durationSeconds;
        const watchPercent = durationSeconds > 0 ? Math.min(100, watched / durationSeconds * 100) : 0;
        const openVideo = () => setPlayerVideo({ videoId: video.videoId, title: video.title, duration: video.duration, completed: done, watchProgressKey: watchKey, resumeAtSeconds: watched });
        return <article key={video.videoId} className={`flex items-center gap-3 rounded-2xl border p-3 transition sm:p-4 ${done ? "border-[#208563]/20 bg-[#ECF7F0]" : "border-[var(--lj-border)] bg-[#FCFBF8] hover:border-[#BDB5F0]"}`}>
          <button type="button" aria-label={done ? "Mark lesson incomplete" : "Mark lesson complete"} aria-pressed={done} onClick={() => toggleVideo(video.videoId)} className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition active:scale-90 ${done ? "border-[#208563]/30 bg-[#D8F0E3] text-[#16714F]" : "border-[var(--lj-border)] bg-[var(--lj-surface)] text-[#7A7B72] hover:text-[var(--lj-primary-text)]"}`}>{done ? <Check size={18} /> : <span className="text-xs tabular-nums">{playlist.videos.findIndex((item) => item.videoId === video.videoId) + 1}</span>}</button>
          <div className="min-w-0 flex-1"><button type="button" onClick={openVideo} className={`block w-full text-left text-sm font-semibold leading-6 transition hover:text-[var(--lj-primary-text)] ${done ? "text-[var(--lj-text-secondary)] line-through" : "text-[#292A25]"}`}>{video.title}</button><div className="mt-2 flex items-center gap-2"><div className="h-1 min-w-12 flex-1 overflow-hidden rounded-full bg-black/10"><div className="h-full rounded-full bg-[var(--lj-primary-deep)] transition-[width] duration-500" style={{ width: `${watchPercent}%` }} /></div><span className="shrink-0 text-[10px] tabular-nums text-[var(--lj-text-secondary)]">{formatWatchTime(watched)} / {formatWatchTime(durationSeconds)}</span></div></div>
          <span className="hidden shrink-0 rounded-full bg-[#F1EFE8] px-3 py-1 text-xs tabular-nums text-[#66675F] sm:inline">{video.duration}</span><a href={`https://www.youtube.com/watch?v=${video.videoId}`} target="_blank" rel="noreferrer" aria-label={`Open ${video.title} in a new browser tab`} className="rounded-full p-2 text-[var(--lj-text-secondary)] transition hover:bg-[#EEEAFD] hover:text-[var(--lj-primary-text)]"><ExternalLink size={16} /></a><button type="button" aria-label={`Play ${video.title}`} onClick={openVideo} className="rounded-full bg-[var(--lj-primary-deep)] p-2 text-white transition hover:bg-[#4939C3] active:scale-95"><Play size={15} fill="currentColor" /></button>
        </article>;
      })}</div>
      {videos.length === 0 && <p className="rounded-2xl bg-[var(--lj-surface)] p-8 text-center text-sm text-[#66675F]">No lessons match that search.</p>}
    </section>
    <VideoPlayerModal video={playerVideo} onClose={() => setPlayerVideo(null)} onMarkComplete={() => { if (playerVideo?.videoId) toggleVideo(playerVideo.videoId); }} playbackSpeed={playbackSpeed} onPlaybackSpeedChange={(rate) => { setSpeed(rate); setPlaybackSpeed(rate); }} onWatchProgress={saveWatchProgress} />
  </div>;
}

function formatWatchTime(seconds: number): string {
  const total = Math.floor(Math.max(0, seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
