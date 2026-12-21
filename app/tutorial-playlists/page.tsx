import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import ImportedPlaylists from "@/components/ImportedPlaylists";
import { TUTORIAL_PLAYLIST_SCOPE } from "@/lib/playlistScopes";
import { BrandArt } from "@/components/BrandAssets";

export default function TutorialPlaylistsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex items-center justify-between gap-4 border-b border-[var(--lj-border)] pb-6">
        <h1 className="text-4xl font-semibold tracking-tight text-[var(--lj-text)] sm:text-5xl">Tutorials</h1>
        <BrandArt name="tutorials" className="hidden w-28 sm:block" />
        <Link href="/" className="inline-flex items-center gap-2 rounded-lg border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 py-3 text-sm font-semibold text-[#4D4E46] transition hover:bg-[#F4F2EA]">Dashboard <ArrowUpRight size={16} /></Link>
      </header>
      <ImportedPlaylists
        scopeId={TUTORIAL_PLAYLIST_SCOPE}
        accentColor="#5B4AD8"
        title="Your playlists"
        buttonLabel="Add a playlist"
        emptyTitle="No playlists yet"
      />
    </div>
  );
}
