import { defaultTopics } from "./data/subjects";
import type { SubjectChapter, SubjectTrack } from "./types";

export interface SubjectChapterOption extends SubjectChapter {
  unit: string;
}

export function getSubjectChapterOptions(
  subjectId: string,
  tracks: readonly SubjectTrack[]
): SubjectChapterOption[] {
  const syllabus = (defaultTopics[subjectId] || []).flatMap((unit) =>
    unit.topics.map((title) => ({ id: chapterId(title), title, unit: unit.unit }))
  );
  const custom = (tracks.find((track) => track.id === subjectId)?.chapters || []).map(
    (chapter) => ({ ...chapter, unit: "My chapters" })
  );
  const seen = new Set(syllabus.map((chapter) => chapter.id));
  return [...syllabus, ...custom.filter((chapter) => !seen.has(chapter.id))];
}

export function chapterId(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 100);
}
