import { deepLearningVideos } from "./data/deep-learning";
import {
  getSubjectTrack,
  type Assignment,
  type ChecklistItem,
  type Flashcard,
  type SearchResult,
  type SearchResultType,
  type SubjectTrack,
  type VaultNote,
} from "./types";

export interface SearchWorkspaceData {
  assignments?: Assignment[];
  flashcards?: Flashcard[];
  notes?: VaultNote[];
  checklistItems?: ChecklistItem[];
  subjects?: SubjectTrack[];
}

interface SearchCandidate {
  id: string;
  type: SearchResultType;
  title: string;
  subtitle: string;
  href: string;
  badge?: string;
  extraText?: string;
  tags?: string[];
}

const STATIC_ROUTES: SearchCandidate[] = [
  {
    id: "route-home",
    type: "route",
    title: "Dashboard",
    subtitle: "Overview, streaks & today focus",
    href: "/",
    badge: "Page",
    extraText: "home overview progress dashboard",
  },
  {
    id: "route-planner",
    type: "route",
    title: "Planner & Pomodoro",
    subtitle: "Assignments, deadlines & focus timer",
    href: "/planner",
    badge: "Page",
    extraText: "planner assignments deadlines pomodoro timer analytics heatmap",
  },
  {
    id: "route-review",
    type: "route",
    title: "Active Recall Review",
    subtitle: "SM-2 flashcards & spaced repetition",
    href: "/review",
    badge: "Page",
    extraText: "flashcards srs cloze active recall spaced repetition",
  },
  {
    id: "route-notes",
    type: "route",
    title: "Notes Vault",
    subtitle: "Markdown notes, wiki-links & backlinks",
    href: "/notes",
    badge: "Page",
    extraText: "notes markdown vault wikilinks backlinks",
  },
  {
    id: "route-dl",
    type: "route",
    title: "Deep Learning Roadmap",
    subtitle: "84-video 7-day deep learning curriculum",
    href: "/deep-learning",
    badge: "Page",
    extraText: "deep learning videos roadmap neural networks",
  },
  {
    id: "route-tutorials",
    type: "route",
    title: "Tutorial Playlists",
    subtitle: "Imported YouTube tutorial playlists",
    href: "/tutorial-playlists",
    badge: "Page",
    extraText: "youtube tutorial playlists",
  },
  {
    id: "route-checklist",
    type: "route",
    title: "Study list",
    subtitle: "Tasks, readings & PDF attachments",
    href: "/checklist",
    badge: "Page",
    extraText: "checklist tasks readings pdf study list",
  },
  {
    id: "route-profile",
    type: "route",
    title: "Profile",
    subtitle: "Account, login & custom subjects",
    href: "/profile",
    badge: "Page",
    extraText: "profile account login logout semester custom subjects",
  },
  {
    id: "route-about",
    type: "route",
    title: "About",
    subtitle: "App overview, keyboard shortcuts & backup info",
    href: "/about",
    badge: "Page",
    extraText: "about help info",
  },
];

function scoreCandidate(candidate: SearchCandidate, queryLower: string): number {
  const titleLower = candidate.title.toLowerCase();
  const subtitleLower = candidate.subtitle.toLowerCase();
  const extraLower = (candidate.extraText ?? "").toLowerCase();
  const tagsLower = (candidate.tags ?? []).map((t) => t.toLowerCase());

  if (titleLower === queryLower) return 100;
  if (titleLower.startsWith(queryLower)) return 85;

  let score = 0;
  if (titleLower.includes(queryLower)) {
    const wordBoundary = new RegExp(
      `(?:^|\\s)${queryLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`
    );
    score += wordBoundary.test(titleLower) ? 70 : 55;
  }

  if (tagsLower.some((t) => t === queryLower)) {
    score += 45;
  } else if (tagsLower.some((t) => t.includes(queryLower))) {
    score += 30;
  }

  if (subtitleLower.includes(queryLower)) {
    score += 25;
  }

  if (extraLower.includes(queryLower)) {
    score += 15;
  }

  if (score === 0) {
    const tokens = queryLower.split(/\s+/).filter(Boolean);
    if (tokens.length > 1) {
      const haystack = `${titleLower} ${subtitleLower} ${tagsLower.join(" ")} ${extraLower}`;
      if (tokens.every((token) => haystack.includes(token))) {
        score = 35;
      }
    }
  }

  return score;
}

export function searchWorkspace(
  query: string,
  data: SearchWorkspaceData = {},
  limit: number = 20
): SearchResult[] {
  const safeLimit = Math.max(1, Math.floor(limit));
  const queryLower = query.trim().toLowerCase();

  if (!queryLower) {
    return STATIC_ROUTES.slice(0, safeLimit).map((route, idx) => ({
      id: route.id,
      type: route.type,
      title: route.title,
      subtitle: route.subtitle,
      href: route.href,
      badge: route.badge,
      score: 100 - idx,
    }));
  }

  const candidates: SearchCandidate[] = [...STATIC_ROUTES];

  for (const video of deepLearningVideos) {
    candidates.push({
      id: `video-${video.id}`,
      type: "video",
      title: video.title,
      subtitle: `Deep Learning • Day ${video.day} • ${video.duration}m`,
      href: "/deep-learning",
      badge: `Day ${video.day}`,
      extraText: video.tip ?? "",
    });
  }

  for (const assignment of data.assignments ?? []) {
    const track = getSubjectTrack(assignment.subjectId, data.subjects);
    candidates.push({
      id: `assignment-${assignment.id}`,
      type: "assignment",
      title: assignment.title,
      subtitle: `${track.name} • ${assignment.kind} • ${
        assignment.dueDate || "No due date"
      }`,
      href: "/planner",
      badge: assignment.status === "done" ? "Done" : assignment.priority,
      extraText: assignment.notes ?? "",
    });
  }

  for (const card of data.flashcards ?? []) {
    const track = getSubjectTrack(card.subjectId, data.subjects);
    candidates.push({
      id: `flashcard-${card.id}`,
      type: "flashcard",
      title: card.front,
      subtitle: `${track.name} • ${card.type.toUpperCase()}${
        card.tags.length > 0 ? ` • #${card.tags.join(" #")}` : ""
      }`,
      href: "/review",
      badge: "Card",
      extraText: card.back,
      tags: card.tags,
    });
  }

  for (const note of data.notes ?? []) {
    const track = getSubjectTrack(note.subjectId, data.subjects);
    candidates.push({
      id: `note-${note.id}`,
      type: "note",
      title: note.title,
      subtitle: `${track.name}${
        note.tags.length > 0 ? ` • #${note.tags.join(" #")}` : ""
      }`,
      href: `/notes?note=${encodeURIComponent(note.id)}`,
      badge: "Note",
      extraText: note.content,
      tags: note.tags,
    });
  }

  for (const item of data.checklistItems ?? []) {
    const kindLabel = item.kind === "read" ? "Reading" : "Task";
    candidates.push({
      id: `checklist-${item.id}`,
      type: "checklist",
      title: item.title,
      subtitle: `${kindLabel}${item.completed ? " • Done" : ""}${
        item.description ? ` • ${item.description}` : ""
      }`,
      href: "/checklist",
      badge: item.completed ? "Done" : kindLabel,
      extraText: [item.description ?? "", item.resourceUrl ?? ""]
        .filter(Boolean)
        .join(" "),
    });
  }

  const results: SearchResult[] = [];
  for (const candidate of candidates) {
    const score = scoreCandidate(candidate, queryLower);
    if (score <= 0) continue;

    results.push({
      id: candidate.id,
      type: candidate.type,
      title: candidate.title,
      subtitle: candidate.subtitle,
      href: candidate.href,
      badge: candidate.badge,
      score,
    });
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.title.localeCompare(b.title);
  });

  return results.slice(0, safeLimit);
}
