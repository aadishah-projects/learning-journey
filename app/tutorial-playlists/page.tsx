import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import ImportedPlaylists from "@/components/ImportedPlaylists";
import { TUTORIAL_PLAYLIST_SCOPE } from "@/lib/playlistScopes";

export default function TutorialPlaylistsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex items-center justify-between gap-4 border-b border-black/10 pb-6">
        <h1 className="text-4xl font-semibold tracking-tight text-[#24261F] sm:text-5xl">Tutorials</h1>
        <Link href="/" className="inline-flex items-center gap-2 rounded-lg border border-black/10 bg-white px-4 py-3 text-sm font-semibold text-[#4D4E46] transition hover:bg-[#F4F2EA]">Dashboard <ArrowUpRight size={16} /></Link>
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
