"use client";

import { useEffect, useState } from "react";
import { BadgeArt, BrandArt } from "./BrandAssets";
import { studyAchievements } from "@/lib/achievements";
import { subjectInSemester } from "@/lib/semesters";
import { TUTORIAL_PLAYLIST_SCOPE } from "@/lib/playlistScopes";
import {
  earnBadge, getBadgesEarned, getDLProgress, getFlashcards, getImportedPlaylists,
  getPlaylistCompleted, getStreakData, getSubjectProgress, getUserSemester, getUserSubjects, getVaultNotes,
} from "@/lib/storage";

function awardStudyAchievements() {
  const subjects = getUserSubjects().filter((subject) => subject.id !== "general");
  const semester = getUserSemester();
  const current = semester ? subjects.filter((subject) => subjectInSemester(subject, semester)) : [];
  const playlists = getImportedPlaylists(TUTORIAL_PLAYLIST_SCOPE);
  const streak = getStreakData();
  const complete = (id: string) => {
    const units = getSubjectProgress(id).units;
    const topics = units.flatMap((unit) => unit.topics);
    return topics.length > 0 && topics.every(Boolean);
  };
  const conditions: Record<string, boolean> = {
    path_first_subject: subjects.length > 0,
    path_first_note: getVaultNotes().length > 0,
    path_first_flashcard: getFlashcards().length > 0,
    path_first_playlist: playlists.length > 0,
    path_first_lesson: getDLProgress().some((day) => day.some(Boolean)) ||
      playlists.some((playlist) => getPlaylistCompleted(playlist.playlistId).length > 0) ||
      subjects.some((subject) => getSubjectProgress(subject.id).units.some((unit) => unit.topics.some(Boolean))),
    path_semester: current.length > 0 && current.every((subject) => complete(subject.id)),
    path_streak_7: Math.max(streak.current, streak.longest) >= 7,
    path_streak_30: Math.max(streak.current, streak.longest) >= 30,
  };
  studyAchievements.forEach((badge) => { if (conditions[badge.id]) earnBadge(badge.id); });
}

export function AchievementTracker() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(awardStudyAchievements, 100); };
    refresh();
    window.addEventListener("learning-data-updated", refresh);
    window.addEventListener("learning-storage-hydrated", refresh);
    window.addEventListener("learning-playlists-changed", refresh);
    window.addEventListener("learning-playlist-progress-changed", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("learning-data-updated", refresh);
      window.removeEventListener("learning-storage-hydrated", refresh);
      window.removeEventListener("learning-playlists-changed", refresh);
      window.removeEventListener("learning-playlist-progress-changed", refresh);
    };
  }, []);
  return null;
}

export function AchievementShelf() {
  const [earned, setEarned] = useState<string[]>([]);
  useEffect(() => {
    const refresh = () => setEarned(getBadgesEarned());
    refresh();
    window.addEventListener("learning-data-updated", refresh);
    window.addEventListener("learning-storage-hydrated", refresh);
    return () => {
      window.removeEventListener("learning-data-updated", refresh);
      window.removeEventListener("learning-storage-hydrated", refresh);
    };
  }, []);
  return <section aria-label="Study achievements" className="mb-5">
    <div className="flex items-center justify-between gap-3">
      <h3 className="mb-3 text-sm font-semibold">Study achievements</h3>
      <BrandArt name="progress" className="w-20" />
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      {studyAchievements.map((badge) => <div key={badge.id} className="flex items-center gap-3 rounded-xl border border-[var(--lj-border)] p-3" title={badge.description}>
        <BadgeArt name={badge.art} className={earned.includes(badge.id) ? "" : "opacity-40 grayscale"} />
        <div><p className="text-sm font-semibold">{badge.name}</p><p className="text-xs text-[var(--lj-text-secondary)]">{earned.includes(badge.id) ? "Earned" : badge.description}</p></div>
      </div>)}
    </div>
  </section>;
}
