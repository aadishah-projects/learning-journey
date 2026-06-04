import Link from "next/link";
import { ArrowRight, ListVideo, PlayCircle } from "lucide-react";
import ImportedPlaylists from "@/components/ImportedPlaylists";
import { TUTORIAL_PLAYLIST_SCOPE } from "@/lib/playlistScopes";

export default function TutorialPlaylistsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="rounded-2xl border border-white/10 bg-[#151515]/90 p-6 shadow-2xl shadow-black/20 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#F5C775]/30 bg-[#F5C775]/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#F9E5B7]">
              <ListVideo size={14} />
              Tutorial library
            </div>
            <h1 className="mt-5 font-mono text-4xl font-black leading-tight text-white sm:text-5xl">
              Tutorial Playlists
            </h1>
            <p className="mt-3 text-base leading-7 text-[#D2D2D2]">
              Imported YouTube playlists live here as their own study track,
              separate from Deep Learning and the fixed subject syllabus pages.
            </p>
          </div>

          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-semibold text-white transition hover:border-[#7C6FFF]/50 hover:bg-[#7C6FFF]/10"
          >
            Back to dashboard
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-[#151515]/85 p-5">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-[#F5C775]/35 bg-[#F5C775]/10 text-[#F5C775]">
            <PlayCircle size={20} />
          </div>
          <p className="text-xs uppercase tracking-[0.18em] text-[#8A8A8A]">
            Flow
          </p>
          <p className="mt-3 font-mono text-xl font-black text-white">
            Add on Home
          </p>
          <p className="mt-2 text-sm leading-6 text-[#A7A7A7]">
            Use the dashboard button to import a playlist, then land here to
            study it.
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#151515]/85 p-5">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-[#7C6FFF]/35 bg-[#7C6FFF]/10 text-[#B8B1FF]">
            <ListVideo size={20} />
          </div>
          <p className="text-xs uppercase tracking-[0.18em] text-[#8A8A8A]">
            Workspace
          </p>
          <p className="mt-3 font-mono text-xl font-black text-white">
            Track here
          </p>
          <p className="mt-2 text-sm leading-6 text-[#A7A7A7]">
            Expand any playlist, open videos, and check off lessons as you go.
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#151515]/85 p-5">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-[#3EE0A0]/35 bg-[#3EE0A0]/10 text-[#3EE0A0]">
            <ArrowRight size={20} />
          </div>
          <p className="text-xs uppercase tracking-[0.18em] text-[#8A8A8A]">
            Storage
          </p>
          <p className="mt-3 font-mono text-xl font-black text-white">
            Synced progress
          </p>
          <p className="mt-2 text-sm leading-6 text-[#A7A7A7]">
            Playlist progress uses the same local and account sync path as the
            rest of the tracker.
          </p>
        </div>
      </section>

      <ImportedPlaylists
        scopeId={TUTORIAL_PLAYLIST_SCOPE}
        accentColor="#F5C775"
        title="Playlist library"
        description="Your added tutorial playlists appear here."
        buttonLabel="Add another playlist"
        emptyTitle="No tutorial playlists yet"
        emptyDescription="Add one from the dashboard, or use the button here when you already have a YouTube playlist URL ready."
      />
    </div>
  );
}

