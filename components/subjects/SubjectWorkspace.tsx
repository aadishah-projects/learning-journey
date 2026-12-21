"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  LoaderCircle,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { defaultTopics } from "@/lib/data/subjects";
import { getSubjectResources, removeSubjectResource, saveSubjectResource } from "@/lib/subject-resources";
import { GENERAL_SUBJECT_TRACK, getSubjectTrack, type SubjectChapter, type SubjectResource, type SubjectResourceType } from "@/lib/types";
import { useUserSubjects } from "@/lib/useUserSubjects";
import { getPdfAttachment, removePdfAttachment, savePdfAttachment } from "@/lib/pdfAttachments";
import { chapterId, getSubjectChapterOptions } from "@/lib/subjectChapters";
import MarkdownRenderer from "@/components/notes/MarkdownRenderer";
import { BrandArt } from "@/components/BrandAssets";

type WorkspaceTab = "overview" | "syllabus" | "materials";
type MaterialFilter = "pdf" | "slides" | "documents" | "media" | "links";
type AddKind = "link" | "file";
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const EMPTY_UNITS: never[] = [];

async function readApiResponse<T extends { error?: string }>(response: Response): Promise<T> {
  try {
    return await response.json() as T;
  } catch {
    throw new Error(`The server returned an invalid response (HTTP ${response.status}). Please retry.`);
  }
}

export default function SubjectWorkspace({ subjectId }: { subjectId: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const userId = user?.uid || null;
  const { subjects, saveSubjects } = useUserSubjects();
  const subject = getSubjectTrack(subjectId, subjects);
  const baseUnits = defaultTopics[subjectId] || EMPTY_UNITS;
  const units = subject.chapters?.length
    ? [...baseUnits, { unit: "My chapters", topics: subject.chapters.map((chapter) => chapter.title) }]
    : baseUnits;
  const topics = useMemo(() => getSubjectChapterOptions(subjectId, subjects), [subjectId, subjects]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [resources, setResources] = useState<SubjectResource[]>([]);
  const [ready, setReady] = useState(false);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [addKind, setAddKind] = useState<AddKind>("link");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [topicSelection, setTopicSelection] = useState("");
  const [lessonSelection, setLessonSelection] = useState("");
  const [customLesson, setCustomLesson] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [lessonFilter, setLessonFilter] = useState("");
  const [saving, setSaving] = useState(false);
  const [workingLabel, setWorkingLabel] = useState("");
  const [playingVideo, setPlayingVideo] = useState<SubjectResource | null>(null);
  const [openedMaterial, setOpenedMaterial] = useState<{ resource: SubjectResource; url: string } | null>(null);
  const [chapterDraft, setChapterDraft] = useState("");

  const changeTab = useCallback((tab: WorkspaceTab) => {
    setActiveTab(tab);
    router.replace(`${pathname}?view=${tab}`, { scroll: false });
  }, [pathname, router]);

  useEffect(() => {
    const view = searchParams.get("view");
    if (view === "overview" || view === "syllabus" || view === "materials") {
      setActiveTab(view);
      const type = searchParams.get("type");
      if (view !== "materials" || openedMaterial && type && resourceCategory(openedMaterial.resource) !== type) {
        setOpenedMaterial(null);
      }
    }
  }, [openedMaterial, searchParams]);

  useEffect(() => () => {
    if (openedMaterial?.url.startsWith("blob:")) URL.revokeObjectURL(openedMaterial.url);
  }, [openedMaterial?.url]);

  useEffect(() => {
    setSearch("");
    setLessonFilter("");
  }, [subjectId]);

  const refreshResources = useCallback(async () => {
    setReady(false);
    try {
      setResources(await getSubjectResources(subjectId, userId));
    } catch {
      window.showToast?.("Could not load this subject's materials", "ERR");
      setResources([]);
    } finally {
      setReady(true);
    }
  }, [subjectId, userId]);

  useEffect(() => {
    void refreshResources();
  }, [refreshResources]);

  useEffect(() => {
    const handleChange = (event: Event) => {
      const changedSubject = (event as CustomEvent<{ subjectId?: string }>).detail?.subjectId;
      if (!changedSubject || changedSubject === subjectId) void refreshResources();
    };
    window.addEventListener("learning-subject-resources-changed", handleChange);
    return () => window.removeEventListener("learning-subject-resources-changed", handleChange);
  }, [refreshResources, subjectId]);

  const topicNameById = useMemo(
    () => new Map(topics.map((topic) => [topic.id, topic.title])),
    [topics]
  );
  const lessonOptions = useMemo(
    () => [...new Set(resources.flatMap((resource) => resource.tags).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    [resources]
  );
  const visibleResources = useMemo(() => {
    const query = search.trim().toLowerCase();
    const type = searchParams.get("type") as MaterialFilter | null;
    return resources.filter((resource) => {
      if (type && resourceCategory(resource) !== type) return false;
      if (lessonFilter && !resource.tags.includes(lessonFilter)) return false;
      if (!query) return true;
      return [resource.title, resource.url, ...resource.tags, ...resource.topicIds.map((id) => topicNameById.get(id) || "")]
        .some((value) => value?.toLowerCase().includes(query));
    });
  }, [resources, search, searchParams, topicNameById, lessonFilter]);
  const inboxCount = resources.filter((resource) => resource.topicIds.length === 0).length;

  const resetForm = () => {
    setUrl("");
    setTitle("");
    setTopicSelection("");
    setLessonSelection("");
    setCustomLesson("");
    setSelectedFiles([]);
    setAddOpen(false);
    setSaving(false);
    setWorkingLabel("");
  };

  const createResource = async (input: {
    id?: string;
    type: SubjectResourceType;
    title: string;
    url?: string;
    videoId?: string;
    tags?: string[];
    file?: SubjectResource["file"];
    status?: SubjectResource["status"];
  }) => {
    const timestamp = Date.now();
    const resource: SubjectResource = {
      id: input.id || crypto.randomUUID(),
      subjectId,
      type: input.type,
      title: input.title.trim().slice(0, 160),
      topicIds: topicSelection ? [topicSelection] : [],
      tags: input.tags || [],
      addedAt: timestamp,
      updatedAt: timestamp,
      ...(input.url ? { url: input.url } : {}),
      ...(input.videoId ? { videoId: input.videoId } : {}),
      ...(input.file ? { file: input.file } : {}),
      ...(input.status ? { status: input.status } : {}),
    };
    await saveSubjectResource(resource, user?.uid || null);
    setResources((current) => [resource, ...current.filter((item) => item.id !== resource.id)]);
    return resource;
  };

  const selectedLessonTag = lessonSelection === "custom" ? customLesson.trim() : lessonSelection;
  const selectedMaterialTags = selectedLessonTag ? [selectedLessonTag] : [];

  const addChapter = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = chapterDraft.trim().slice(0, 120);
    if (!name) return;
    if (topics.some((topic) => topic.title.toLowerCase() === name.toLowerCase())) {
      window.showToast?.("That chapter is already in this syllabus", "INFO");
      return;
    }
    const chapter: SubjectChapter = { id: chapterId(name), title: name };
    const updated = { ...subject, chapters: [...(subject.chapters || []), chapter] };
    saveSubjects([
      ...subjects.filter((track) => track.id !== subjectId && track.id !== GENERAL_SUBJECT_TRACK.id),
      updated,
      GENERAL_SUBJECT_TRACK,
    ]);
    setChapterDraft("");
    window.showToast?.("Chapter added to this subject", "OK");
  };

  const addLink = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = normalizeUrl(url);
    if (!parsed) {
      window.showToast?.("Enter a valid http or https link", "INFO");
      return;
    }
    setSaving(true);
    try {
      if (parsed.playlistId && !parsed.videoId) {
        setWorkingLabel("Importing playlist…");
        const response = await fetch("/api/youtube-playlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playlistUrl: parsed.url }),
        });
        const result = await response.json() as {
          error?: string;
          playlistTitle?: string;
          playlistId?: string;
          videos?: { videoId: string; title: string }[];
        };
        if (!response.ok || !result.videos?.length) {
          throw new Error(result.error || "No videos were found in that playlist.");
        }
        for (const video of result.videos) {
          await createResource({
            type: "youtube_video",
            title: video.title || result.playlistTitle || "Saved YouTube video",
            videoId: video.videoId,
            url: `https://www.youtube.com/watch?v=${video.videoId}&list=${result.playlistId}`,
            tags: selectedMaterialTags,
          });
        }
        window.showToast?.(`Added ${result.videos.length} playlist videos`, "OK");
      } else if (parsed.videoId) {
        await createResource({
          type: "youtube_video",
          title: title.trim() || `YouTube video ${parsed.videoId}`,
          videoId: parsed.videoId,
          url: parsed.url,
          tags: selectedMaterialTags,
        });
        window.showToast?.("Video saved to this subject", "OK");
      } else {
        await createResource({
          type: "link",
          title: title.trim() || parsed.host,
          url: parsed.url,
          tags: selectedMaterialTags,
        });
        window.showToast?.("Link saved to this subject", "OK");
      }
      resetForm();
    } catch (error) {
      window.showToast?.(error instanceof Error ? error.message : "Could not save this link", "ERR");
      setSaving(false);
    }
  };

  const uploadFiles = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedFiles.length) return;
    const invalid = selectedFiles.find((file) => file.size > MAX_FILE_BYTES || file.size === 0);
    if (invalid) {
      window.showToast?.(`${invalid.name} is empty or larger than 50 MB`, "INFO");
      return;
    }

    setSaving(true);
    try {
      for (let index = 0; index < selectedFiles.length; index += 1) {
        const file = selectedFiles[index];
        setWorkingLabel(`Saving ${index + 1} of ${selectedFiles.length}: ${file.name}`);
        let id = crypto.randomUUID();
        let metadata: SubjectResource["file"];

        if (user) {
          const token = await user.getIdToken();
          const signed = await fetch("/api/storage/upload-url", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ subjectId, fileName: file.name, mimeType: file.type || mimeFromName(file.name), sizeBytes: file.size }),
          });
          const signedData = await readApiResponse<{ error?: string; resourceId?: string; objectKey?: string; uploadUrl?: string }>(signed);
          if (!signed.ok || !signedData.resourceId || !signedData.objectKey || !signedData.uploadUrl) {
            throw new Error(signedData.error || "Could not prepare file upload.");
          }
          id = signedData.resourceId;
          await createResource({
            id: signedData.resourceId,
            type: "file",
            title: file.name,
            tags: selectedMaterialTags,
            file: {
              storage: "r2",
              objectKey: signedData.objectKey,
              originalName: file.name,
              mimeType: file.type || mimeFromName(file.name),
              sizeBytes: file.size,
            },
            status: "uploading",
          });
          try {
            await uploadToSignedUrl(signedData.uploadUrl, file, file.type || mimeFromName(file.name));
          } catch (error) {
            await fetch("/api/storage/delete", {
              method: "DELETE",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
              body: JSON.stringify({ subjectId, resourceId: id }),
            });
            throw error;
          }
          metadata = {
            storage: "r2",
            objectKey: signedData.objectKey,
            originalName: file.name,
            mimeType: file.type || mimeFromName(file.name),
            sizeBytes: file.size,
          };
        } else {
          await savePdfAttachment(id, file);
          metadata = {
            storage: "local",
            attachmentId: id,
            originalName: file.name,
            mimeType: file.type || mimeFromName(file.name),
            sizeBytes: file.size,
          };
        }
        await createResource({ id, type: "file", title: file.name, tags: selectedMaterialTags, file: metadata, status: "ready" });
        setSelectedFiles((current) => current.filter((item) => item !== file));
      }
      window.showToast?.("Materials added to this subject", "OK");
      resetForm();
    } catch (error) {
      window.showToast?.(error instanceof Error ? error.message : "Upload failed. Try again.", "ERR");
      setSaving(false);
      await refreshResources();
    }
  };

  const openResource = async (resource: SubjectResource) => {
    if (resource.type === "youtube_video" && resource.videoId) {
      setPlayingVideo(resource);
      return;
    }
    if (resource.type === "link" && resource.url) {
      window.open(resource.url, "_blank", "noopener,noreferrer");
      return;
    }
    if (resource.type === "file" && resource.file) {
      try {
        let url: string;
        if (resource.file.storage === "local" && resource.file.attachmentId) {
          const blob = await getPdfAttachment(resource.file.attachmentId);
          if (!blob) throw new Error("This browser no longer has the local file.");
          url = URL.createObjectURL(blob);
        } else if (resource.file.storage === "r2" && user) {
          const token = await user.getIdToken();
          const response = await fetch("/api/storage/read-url", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ subjectId, resourceId: resource.id }),
          });
          const data = await readApiResponse<{ readUrl?: string; error?: string }>(response);
          if (!response.ok || !data.readUrl) throw new Error(data.error || "Could not open this file.");
          url = data.readUrl;
        } else {
          throw new Error("Sign in to open this cloud file.");
        }
        setOpenedMaterial({ resource, url });
        changeTab("materials");
      } catch (error) {
        window.showToast?.(error instanceof Error ? error.message : "Could not open this material", "ERR");
      }
    }
  };

  const deleteResource = async (resource: SubjectResource) => {
    if (!window.confirm(`Remove “${resource.title}” from this subject?`)) return;
    try {
      if (resource.file?.storage === "r2" && user) {
        const token = await user.getIdToken();
        const response = await fetch("/api/storage/delete", {
          method: "DELETE",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ subjectId, resourceId: resource.id }),
        });
        const data = await readApiResponse<{ error?: string }>(response);
        if (!response.ok) throw new Error(data.error || "Could not remove this file.");
      } else {
        if (resource.file?.attachmentId) await removePdfAttachment(resource.file.attachmentId);
        await removeSubjectResource(resource, user?.uid || null);
      }
      setResources((current) => current.filter((item) => item.id !== resource.id));
      window.showToast?.("Material removed", "OK");
    } catch (error) {
      window.showToast?.(error instanceof Error ? error.message : "Could not remove this material", "ERR");
    }
  };

  const accent = subject.accentColor;
  const tabs: { id: WorkspaceTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "syllabus", label: "Syllabus" },
    { id: "materials", label: `Materials${resources.length ? ` (${resources.length})` : ""}` },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-7 pb-12">
      <header className="border-b border-[var(--lj-border)] pb-6">
        <Link href="/subjects" className="inline-flex items-center gap-2 text-sm font-medium text-[var(--lj-text-secondary)] transition hover:text-[var(--lj-primary-text)]">
          <ArrowLeft size={16} /> All subjects
        </Link>
        <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: accent }} />
              <span className="text-sm font-medium text-[var(--lj-text-secondary)]">Subject portal</span>
            </div>
            <h1 className="mt-2 text-4xl font-semibold tracking-tight text-[var(--lj-text)] sm:text-5xl">{subject.name}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--lj-text-secondary)]">
              Your syllabus and study materials, gathered in one place.
            </p>
          </div>
          <BrandArt name={activeTab === "materials" ? "materials" : "subjects"} className="hidden w-28 sm:block" />
          <button type="button" onClick={() => { setAddKind("link"); setAddOpen(true); }} className="inline-flex items-center justify-center gap-2 self-start rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:brightness-105 active:scale-[.98] sm:self-auto" style={{ backgroundColor: accent }}>
            <Plus size={17} /> Add materials
          </button>
        </div>
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b border-[var(--lj-border)]" aria-label={`${subject.name} sections`}>
        {tabs.map((tab) => (
          <button key={tab.id} type="button" onClick={() => changeTab(tab.id)} className={`relative shrink-0 px-4 py-3 text-sm font-medium transition ${activeTab === tab.id ? "text-[var(--lj-text)]" : "text-[var(--lj-text-muted)] hover:text-[var(--lj-text-secondary)]"}`}>
            {tab.label}
            {activeTab === tab.id && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full" style={{ backgroundColor: accent }} />}
          </button>
        ))}
      </nav>

      {activeTab === "overview" && (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.55fr)_minmax(16rem,.75fr)]">
          <section>
            <div className="mb-4 flex items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-[var(--lj-text)]">Syllabus</h2>
                <p className="mt-1 text-sm text-[var(--lj-text-secondary)]">Choose a topic to see its study materials.</p>
              </div>
              {units.length > 0 && <button type="button" onClick={() => changeTab("syllabus")} className="shrink-0 text-sm font-semibold text-[var(--lj-primary-text)] hover:underline">Browse all</button>}
            </div>
            {units.length ? <div className="space-y-3">
              {units.slice(0, 3).map((unit) => (
                <section key={unit.unit} className="overflow-hidden rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)]">
                  <h3 className="border-b border-black/[.06] px-5 py-4 text-sm font-semibold text-[var(--lj-text)]">{unit.unit}</h3>
                  <ul className="divide-y divide-black/[.05]">
                    {unit.topics.slice(0, 4).map((topic) => {
                      const id = topicId(topic);
                      const count = resources.filter((resource) => resource.topicIds.includes(id)).length;
                      return <li key={id}><button type="button" onClick={() => { changeTab("syllabus"); window.setTimeout(() => document.getElementById(`topic-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50); }} className="flex w-full items-center justify-between gap-4 px-5 py-3 text-left text-sm text-[var(--lj-text-secondary)] transition hover:bg-[var(--lj-surface)]"><span>{topic}</span><span className="shrink-0 text-xs tabular-nums text-[var(--lj-text-muted)]">{count || ""}</span></button></li>;
                    })}
                  </ul>
                </section>
              ))}
              {units.length > 3 && <button type="button" onClick={() => changeTab("syllabus")} className="inline-flex items-center gap-2 px-1 py-2 text-sm font-semibold text-[var(--lj-primary-text)]">See {units.length - 3} more units <ArrowUpRight size={15} /></button>}
            </div> : <div className="rounded-2xl border border-dashed border-black/15 bg-white/60 p-7 text-sm leading-6 text-[var(--lj-text-secondary)]">No syllabus has been added for this subject yet. You can still save links, videos and files here.</div>}
          </section>

          <aside className="space-y-6">
            <section className="rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)] p-5">
              <div className="flex items-start justify-between gap-4">
                <div><h2 className="text-lg font-semibold text-[var(--lj-text)]">Subject inbox</h2><p className="mt-1 text-sm leading-5 text-[var(--lj-text-secondary)]">Materials you haven’t linked to a topic yet.</p></div>
                <FolderOpen size={19} className="mt-1 shrink-0" style={{ color: accent }} />
              </div>
              <p className="mt-6 text-3xl font-semibold tabular-nums text-[var(--lj-text)]">{inboxCount}</p>
              <button type="button" onClick={() => { changeTab("materials"); setSearch(""); }} className="mt-3 text-sm font-semibold text-[var(--lj-primary-text)] hover:underline">Review materials</button>
            </section>

            <section className="rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface-elevated)] p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--lj-text)]"><BookOpen size={16} style={{ color: accent }} /> Quick start</div>
              <p className="mt-3 text-sm leading-6 text-[var(--lj-text-secondary)]">Drop in a pile of slides or save a video now. You can organize each item by topic later.</p>
              <button type="button" onClick={() => { setAddKind("file"); setAddOpen(true); }} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[var(--lj-surface)] px-3 py-2.5 text-sm font-semibold text-[var(--lj-text-secondary)] transition hover:text-[var(--lj-primary-text)]"><Upload size={15} /> Upload files</button>
            </section>

            {subjectId === "deep-learning" && <section className="rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)] p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--lj-text)]"><Play size={15} style={{ color: accent }} /> Guided course</div>
              <p className="mt-2 text-sm leading-6 text-[var(--lj-text-secondary)]">Continue the original day-by-day video path and progress tracking.</p>
              <Link href="/deep-learning?subject=deep-learning" className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[var(--lj-primary-text)]">Open Deep Learning course <ArrowUpRight size={15} /></Link>
            </section>}

            <section>
              <h2 className="mb-3 text-sm font-semibold text-[var(--lj-text)]">Recently added</h2>
              {!ready ? <LoadingLine /> : resources.length ? <div className="space-y-1">
                {resources.slice(0, 4).map((resource) => <ResourceRow key={resource.id} resource={resource} topicNameById={topicNameById} onOpen={() => void openResource(resource)} onDelete={() => void deleteResource(resource)} />)}
              </div> : <p className="rounded-xl border border-dashed border-black/15 px-4 py-5 text-sm text-[var(--lj-text-muted)]">Your saved links, videos and files will show here.</p>}
            </section>
          </aside>
        </div>
      )}

      {activeTab === "syllabus" && (
        <section className="space-y-4">
          {subject.syllabusUrl && <section className="overflow-hidden rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[.06] px-5 py-4">
              <div><h2 className="font-semibold text-[var(--lj-text)]">Official course syllabus</h2><p className="mt-1 text-xs text-[var(--lj-text-secondary)]">{subject.courseCode ? `${subject.courseCode} · ` : ""}{subject.name}</p></div>
              <a href={subject.syllabusUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-[var(--lj-border)] px-3 py-2 text-xs font-semibold text-[var(--lj-text-secondary)] transition hover:bg-black/[.03]"><Download size={14} /> Open or download PDF</a>
            </div>
            <iframe title={`${subject.name} official syllabus PDF`} src={subject.syllabusUrl} className="h-[min(72vh,850px)] w-full bg-[#20211D]" />
          </section>}
          <div className="flex flex-col gap-4 border-b border-[var(--lj-border)] pb-4 sm:flex-row sm:items-end sm:justify-between">
            <div><h2 className="text-2xl font-semibold tracking-tight text-[var(--lj-text)]">Syllabus chapters</h2><p className="mt-1 text-sm text-[var(--lj-text-secondary)]">Add your own chapter labels and attach study materials to them.</p></div>
            <form onSubmit={addChapter} className="flex w-full gap-2 sm:max-w-md">
              <input value={chapterDraft} onChange={(event) => setChapterDraft(event.target.value)} placeholder="Add a chapter" aria-label="New chapter name" maxLength={120} className="min-w-0 flex-1 rounded-lg border border-[var(--lj-border)] bg-[var(--lj-surface)] px-3 py-2 text-sm outline-none focus:border-[#7C6FFF]" />
              <button type="submit" disabled={!chapterDraft.trim()} className="rounded-lg bg-[var(--lj-primary-deep)] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#4939C3] disabled:opacity-45">Add chapter</button>
            </form>
          </div>
          {units.length ? units.map((unit) => (
            <section key={unit.unit} className="overflow-hidden rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)]">
              <h3 className="border-b border-black/[.06] px-5 py-4 font-semibold text-[var(--lj-text)]">{unit.unit}</h3>
              <ul className="divide-y divide-black/[.05]">
                {unit.topics.map((topic) => {
                  const id = topicId(topic);
                  const linked = resources.filter((resource) => resource.topicIds.includes(id));
                  return <li id={`topic-${id}`} key={id} className="scroll-mt-8 px-5 py-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-sm leading-6 text-[var(--lj-text)]">{topic}</span>
                      <button type="button" onClick={() => { setTopicSelection(id); setAddKind("link"); setAddOpen(true); }} className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--lj-primary-text)] transition hover:bg-[#F2F0FF]"><Plus size={13} /> Add material</button>
                    </div>
                    {linked.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{linked.map((resource) => <button key={resource.id} type="button" onClick={() => void openResource(resource)} className="inline-flex max-w-full items-center gap-2 rounded-lg border border-black/[.08] bg-[var(--lj-surface)] px-3 py-2 text-left text-xs font-medium text-[var(--lj-text-secondary)] hover:border-black/20"><ResourceIcon type={resource.type} /><span className="truncate">{resource.title}</span></button>)}</div>}
                  </li>;
                })}
              </ul>
            </section>
          )) : !subject.syllabusUrl && <div className="rounded-2xl border border-dashed border-black/15 bg-white/60 p-7 text-sm text-[var(--lj-text-secondary)]">This subject has no syllabus yet. Add materials to its inbox while you gather the course outline.</div>}
        </section>
      )}

      {activeTab === "materials" && (
        <section className="space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div><h2 className="text-2xl font-semibold tracking-tight text-[var(--lj-text)]">{materialFilterLabel(searchParams.get("type"))}</h2><p className="mt-1 text-sm text-[var(--lj-text-secondary)]">PDFs and PowerPoint files have separate shelves. Filter any shelf by lesson.</p></div>
            <div className="grid w-full gap-2 sm:max-w-lg sm:grid-cols-[minmax(0,1fr)_minmax(9rem,.7fr)]">
              <label className="relative block"><span className="sr-only">Search materials</span><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--lj-text-muted)]" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title or lesson" className="w-full rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface)] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#7C6FFF]" /></label>
              <label className="relative block"><span className="sr-only">Filter by lesson</span><select value={lessonFilter} onChange={(event) => setLessonFilter(event.target.value)} className="w-full appearance-none rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface)] px-3 py-2.5 pr-9 text-sm outline-none focus:border-[#7C6FFF]"><option value="">All lessons</option>{lessonOptions.map((lesson) => <option key={lesson} value={lesson}>{lesson}</option>)}</select><ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--lj-text-muted)]" /></label>
            </div>
          </div>
          {openedMaterial ? <section className="overflow-hidden rounded-2xl border border-[var(--lj-border)] bg-[#1D1E1B]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
              <div className="min-w-0"><p className="text-xs text-white/55">{materialKindLabel(openedMaterial.resource)}</p><h3 className="truncate text-sm font-semibold text-white">{openedMaterial.resource.title}</h3></div>
              <div className="flex shrink-0 items-center gap-2">
                <a href={openedMaterial.url} download={openedMaterial.resource.file?.originalName || openedMaterial.resource.title} target={openedMaterial.url.startsWith("blob:") ? undefined : "_blank"} rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/80 transition hover:bg-white/10 hover:text-white"><Download size={14} /> Download</a>
                <button type="button" onClick={() => setOpenedMaterial(null)} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/80 transition hover:bg-white/10 hover:text-white"><ArrowLeft size={14} /> Back to materials</button>
              </div>
            </div>
            <MaterialContent resource={openedMaterial.resource} url={openedMaterial.url} />
          </section> : !ready ? <div className="space-y-2"><LoadingLine /><LoadingLine /><LoadingLine /></div> : visibleResources.length ? <div className="divide-y divide-black/[.06] rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 sm:px-5">
            {visibleResources.map((resource) => <ResourceRow key={resource.id} resource={resource} topicNameById={topicNameById} onOpen={() => void openResource(resource)} onDelete={() => void deleteResource(resource)} />)}
          </div> : <div className="rounded-2xl border border-dashed border-black/15 bg-white/60 px-6 py-14 text-center"><FolderOpen size={27} className="mx-auto text-[var(--lj-text-muted)]" /><h3 className="mt-4 text-lg font-semibold text-[var(--lj-text)]">{search || lessonFilter ? "No matching materials" : "This shelf is empty"}</h3><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[var(--lj-text-secondary)]">{search || lessonFilter ? "Try another lesson or search term." : "Save a video or link, or upload the PDFs and PowerPoints you need for this course."}</p><button type="button" onClick={() => { setAddKind("file"); setAddOpen(true); }} className="mt-5 inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white" style={{ backgroundColor: accent }}><Plus size={16} /> Upload materials</button></div>}
        </section>
      )}

      {addOpen && <AddMaterialsModal
        kind={addKind}
        setKind={setAddKind}
        url={url}
        setUrl={setUrl}
        title={title}
        setTitle={setTitle}
        topicSelection={topicSelection}
        setTopicSelection={setTopicSelection}
        lessonSelection={lessonSelection}
        setLessonSelection={(value) => { setLessonSelection(value); if (value !== "custom") setCustomLesson(""); }}
        customLesson={customLesson}
        setCustomLesson={setCustomLesson}
        topics={topics}
        files={selectedFiles}
        setFiles={setSelectedFiles}
        saving={saving}
        workingLabel={workingLabel}
        accent={accent}
        onClose={resetForm}
        onSubmit={addKind === "link" ? addLink : uploadFiles}
      />}

      {playingVideo?.videoId && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#20211D]/80 p-4 backdrop-blur-sm" onMouseDown={() => setPlayingVideo(null)}><section role="dialog" aria-modal="true" aria-label={playingVideo.title} onMouseDown={(event) => event.stopPropagation()} className="w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-[#171815] shadow-2xl"><div className="flex items-center justify-between gap-4 px-4 py-3 text-white"><div className="min-w-0"><p className="text-xs text-white/55">YouTube video</p><h2 className="truncate text-sm font-semibold">{playingVideo.title}</h2></div><button type="button" aria-label="Close video" onClick={() => setPlayingVideo(null)} className="rounded-full p-2 text-white/65 hover:bg-white/10 hover:text-white"><X size={19} /></button></div><div className="aspect-video bg-black"><iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(playingVideo.videoId)}?autoplay=1&rel=0`} title={playingVideo.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /></div><div className="flex justify-end px-4 py-3"><a href={playingVideo.url || `https://www.youtube.com/watch?v=${playingVideo.videoId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-medium text-white/70 hover:text-white">Watch on YouTube <ExternalLink size={14} /></a></div></section></div>}
    </div>
  );
}

function AddMaterialsModal({
  kind, setKind, url, setUrl, title, setTitle, topicSelection, setTopicSelection,
  lessonSelection, setLessonSelection, customLesson, setCustomLesson,
  topics, files, setFiles, saving, workingLabel, accent, onClose, onSubmit,
}: {
  kind: AddKind; setKind: (kind: AddKind) => void;
  url: string; setUrl: (value: string) => void; title: string; setTitle: (value: string) => void;
  topicSelection: string; setTopicSelection: (value: string) => void;
  lessonSelection: string; setLessonSelection: (value: string) => void;
  customLesson: string; setCustomLesson: (value: string) => void;
  topics: { id: string; title: string; unit: string }[];
  files: File[]; setFiles: (files: File[]) => void;
  saving: boolean; workingLabel: string; accent: string;
  onClose: () => void; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}) {
  return <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-[#20211D]/55 p-4 backdrop-blur-sm" onMouseDown={onClose}>
    <form onSubmit={onSubmit} onMouseDown={(event) => event.stopPropagation()} className="my-auto w-full max-w-lg rounded-3xl border border-[var(--lj-border)] bg-[var(--lj-surface)] p-5 shadow-2xl sm:p-7">
      <div className="flex items-start justify-between gap-4"><div><h2 className="text-2xl font-semibold tracking-tight text-[var(--lj-text)]">Add materials</h2><p className="mt-1 text-sm text-[var(--lj-text-secondary)]">Tag a lesson, choose a syllabus topic, or both.</p></div><button type="button" aria-label="Close" disabled={saving} onClick={onClose} className="rounded-full p-2 text-[var(--lj-text-secondary)] hover:bg-black/5"><X size={19} /></button></div>
      <div className="mt-6 grid grid-cols-2 rounded-xl border border-white/[.07] bg-[#151714] p-1">
        <button type="button" aria-pressed={kind === "link"} onClick={() => setKind("link")} className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C6FFF] ${kind === "link" ? "bg-[#30322D] text-[#F0EFE8] shadow-sm" : "text-[#9B9D94] hover:bg-white/[.04] hover:text-[#E3E2DA]"}`}><Link2 size={15} /> Link or video</button>
        <button type="button" aria-pressed={kind === "file"} onClick={() => setKind("file")} className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C6FFF] ${kind === "file" ? "bg-[#30322D] text-[#F0EFE8] shadow-sm" : "text-[#9B9D94] hover:bg-white/[.04] hover:text-[#E3E2DA]"}`}><Upload size={15} /> Files</button>
      </div>
      {kind === "link" ? <div className="mt-5 space-y-4">
        <label className="block text-sm font-medium text-[var(--lj-text)]">Link<input autoFocus required type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="Paste a video, ChatGPT, AI or web link" className="mt-2 w-full rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 py-3 text-sm outline-none focus:border-[#7C6FFF]" /></label>
        <label className="block text-sm font-medium text-[var(--lj-text)]">Title <span className="font-normal text-[var(--lj-text-muted)]">(optional)</span><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Use the title you’ll recognize" className="mt-2 w-full rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 py-3 text-sm outline-none focus:border-[#7C6FFF]" /></label>
      </div> : <div className="mt-5">
        <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-black/20 bg-[var(--lj-surface)] px-5 py-6 text-center transition hover:border-[#7C6FFF]/60 hover:bg-[#7C6FFF]/[.03]"><Upload size={22} className="text-[var(--lj-text-secondary)]" /><span className="mt-3 text-sm font-semibold text-[var(--lj-text)]">Choose multiple study files</span><span className="mt-1 text-xs leading-5 text-[var(--lj-text-muted)]">PDFs, PowerPoints, notes, code, audio, video, images and more · up to 50 MB each</span><input multiple type="file" className="sr-only" onChange={(event) => setFiles(Array.from(event.target.files || []))} /></label>
        {files.length > 0 && <div className="mt-3 rounded-xl border border-black/[.06] bg-[var(--lj-surface)] p-3"><p className="mb-2 text-xs font-semibold text-[var(--lj-text-secondary)]">{files.length} file{files.length === 1 ? "" : "s"} selected</p><div className="max-h-36 space-y-1 overflow-y-auto">{files.map((file, index) => <p key={`${file.name}:${file.size}:${file.lastModified}:${index}`} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-xs text-[var(--lj-text-secondary)]"><span className="truncate">{file.name}</span><span className="shrink-0 text-[var(--lj-text-muted)]">{formatBytes(file.size)}</span></p>)}</div></div>}
      </div>}
      <label className="mt-5 block text-sm font-medium text-[var(--lj-text)]">Syllabus topic <span className="font-normal text-[var(--lj-text-muted)]">(optional)</span><span className="relative mt-2 block"><select value={topicSelection} onChange={(event) => setTopicSelection(event.target.value)} className="w-full appearance-none rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 py-3 pr-10 text-sm outline-none focus:border-[#7C6FFF]"><option value="">Leave in the subject inbox</option>{topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.unit} · {topic.title}</option>)}</select><ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--lj-text-muted)]" /></span></label>
      <label className="mt-4 block text-sm font-medium text-[var(--lj-text)]">Lesson tag <span className="font-normal text-[var(--lj-text-muted)]">(optional)</span><span className="relative mt-2 block"><select value={lessonSelection} onChange={(event) => setLessonSelection(event.target.value)} className="w-full appearance-none rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 py-3 pr-10 text-sm outline-none focus:border-[#7C6FFF]"><option value="">No lesson tag</option>{Array.from({ length: 20 }, (_, index) => `Lesson ${index + 1}`).map((lesson) => <option key={lesson} value={lesson}>{lesson}</option>)}<option value="custom">Add a custom lesson…</option></select><ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--lj-text-muted)]" /></span></label>
      {lessonSelection === "custom" && <label className="mt-2 block text-sm font-medium text-[var(--lj-text)]">Custom lesson name<input autoFocus value={customLesson} onChange={(event) => setCustomLesson(event.target.value)} maxLength={60} placeholder="For example, Lesson 21: Graph algorithms" className="mt-2 w-full rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 py-3 text-sm outline-none focus:border-[#7C6FFF]" /></label>}
      {kind === "file" && files.length > 1 && <p className="mt-2 text-xs text-[var(--lj-text-muted)]">The selected lesson and syllabus topic will be applied to all {files.length} files.</p>}
      {workingLabel && <p className="mt-4 flex items-center gap-2 text-xs text-[var(--lj-text-secondary)]"><LoaderCircle size={14} className="animate-spin" /> {workingLabel}</p>}
      <button type="submit" disabled={saving || (kind === "file" && files.length === 0) || (lessonSelection === "custom" && !customLesson.trim())} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white transition hover:brightness-105 disabled:cursor-wait disabled:opacity-60" style={{ backgroundColor: accent }}>{saving ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />}{saving ? "Adding materials…" : kind === "file" ? `Upload ${files.length || "files"}` : "Save to subject"}</button>
    </form>
  </div>;
}

function ResourceRow({ resource, topicNameById, onOpen, onDelete }: {
  resource: SubjectResource; topicNameById: Map<string, string>; onOpen: () => void; onDelete: () => void;
}) {
  const resourceTopics = resource.topicIds.map((id) => topicNameById.get(id)).filter(Boolean);
  const categoryLabel = resource.type === "youtube_video" ? "YouTube" : resource.type === "file" ? resourceCategory(resource) === "pdf" ? "PDF" : resourceCategory(resource) === "slides" ? "PowerPoint" : resource.file?.originalName : safeHost(resource.url);
  return <article className="flex items-center gap-3 py-3.5">
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--lj-surface-elevated)] text-[#696A62]"><ResourceIcon type={resource.type} /></span>
    <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
      <span className="block truncate text-sm font-semibold text-[var(--lj-text)] transition hover:text-[var(--lj-primary-text)]">{resource.title}</span>
      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--lj-text-muted)]">
        <span>{categoryLabel}</span>
        <span aria-hidden="true">·</span><span>{resourceTopics.length ? resourceTopics.join(", ") : "Subject inbox"}</span>
        {resource.tags.map((tag) => <span key={tag} className="rounded-full border border-[#7C6FFF]/20 bg-[#F2F0FF] px-2 py-0.5 font-medium text-[var(--lj-primary-text)]">{tag}</span>)}
        {resource.status === "uploading" && <span className="text-amber-700">Uploading</span>}
        {resource.status === "failed" && <span className="text-red-700">Upload failed</span>}
      </span>
    </button>
    <button type="button" onClick={onOpen} aria-label={`Open ${resource.title}`} className="rounded-lg p-2 text-[var(--lj-text-muted)] transition hover:bg-[#F1EFE8] hover:text-[var(--lj-primary-text)]">{resource.type === "youtube_video" ? <Play size={16} /> : resource.type === "file" ? <FileText size={17} /> : <ExternalLink size={16} />}</button>
    <button type="button" onClick={onDelete} aria-label={`Remove ${resource.title}`} className="rounded-lg p-2 text-[#A1A197] transition hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button>
  </article>;
}

function ResourceIcon({ type }: { type: SubjectResourceType }) {
  if (type === "youtube_video") return <Video size={17} />;
  if (type === "file") return <FileText size={17} />;
  return <Link2 size={17} />;
}

function resourceCategory(resource: SubjectResource): MaterialFilter {
  if (resource.type === "youtube_video") return "media";
  if (resource.type === "link") return "links";
  const name = resource.file?.originalName || resource.title;
  const mime = resource.file?.mimeType || "";
  if (mime === "application/pdf" || /\.pdf$/i.test(name)) return "pdf";
  if (mime.includes("presentation") || /\.(ppt|pptx)$/i.test(name)) return "slides";
  if (/\.(png|jpe?g|webp|gif|svg|avif|bmp|mp3|wav|m4a|ogg|aac|flac|mp4|webm|mov|m4v|ogv)$/i.test(name) || /^(image|audio|video)\//.test(mime)) return "media";
  return "documents";
}

function materialFilterLabel(type: string | null): string {
  const labels: Record<string, string> = {
    pdf: "PDFs",
    slides: "PowerPoint files",
    documents: "Documents",
    media: "Media",
    links: "Web links",
  };
  return type && labels[type] ? labels[type] : "Study materials";
}

function LoadingLine() {
  return <div className="h-14 animate-pulse rounded-xl bg-black/[.045]" />;
}

function materialExtension(resource: SubjectResource) {
  const name = resource.file?.originalName || resource.title;
  return name.split(".").pop()?.toLowerCase() || "";
}

function materialKindLabel(resource: SubjectResource) {
  const extension = materialExtension(resource);
  const labels: Record<string, string> = {
    pdf: "PDF reader", pptx: "Slide viewer", md: "Markdown notes", markdown: "Markdown notes",
    txt: "Text file", csv: "CSV file", png: "Image viewer", jpg: "Image viewer", jpeg: "Image viewer",
    webp: "Image viewer", gif: "Image viewer", svg: "Image viewer", mp3: "Audio player", wav: "Audio player",
    m4a: "Audio player", ogg: "Audio player", mp4: "Video player", webm: "Video player", mov: "Video player",
  };
  return labels[extension] || "Material preview";
}

function MaterialContent({ resource, url }: { resource: SubjectResource; url: string }) {
  const extension = materialExtension(resource);
  const name = resource.file?.originalName || resource.title;
  if (extension === "pdf") return <iframe src={url} title={resource.title} className="h-[72vh] min-h-[480px] w-full bg-[var(--lj-surface)]" />;
  if (extension === "pptx") return <PptxMaterialPreview url={url} />;
  if (["md", "markdown", "txt", "text", "csv", "tsv", "json", "xml", "yaml", "yml", "html", "htm", "py", "ipynb", "js", "jsx", "ts", "tsx", "java", "c", "cpp", "h", "css", "sql", "r", "tex", "bib", "log"].includes(extension)) {
    return <TextMaterialPreview url={url} markdown={extension === "md" || extension === "markdown"} />;
  }
  if (["png", "jpg", "jpeg", "webp", "gif", "svg", "avif", "bmp"].includes(extension)) {
    // User supplied image dimensions are unknown; support local blob URLs without a server optimizer.
    // eslint-disable-next-line @next/next/no-img-element
    return <div className="flex max-h-[72vh] min-h-80 items-center justify-center overflow-auto bg-[#11120F] p-5"><img src={url} alt={name} className="max-h-[68vh] max-w-full object-contain" /></div>;
  }
  if (["mp3", "wav", "m4a", "ogg", "aac", "flac"].includes(extension)) return <div className="flex min-h-80 items-center justify-center bg-[#11120F] p-6"><audio controls preload="metadata" src={url} className="w-full max-w-2xl" /></div>;
  if (["mp4", "webm", "mov", "m4v", "ogv"].includes(extension)) return <div className="flex min-h-80 items-center justify-center bg-black p-4"><video controls preload="metadata" src={url} className="max-h-[72vh] max-w-full" /></div>;
  const office = ["ppt", "doc", "docx", "xls", "xlsx", "odt", "ods", "odp", "rtf"].includes(extension);
  return <div className="flex min-h-80 flex-col items-center justify-center gap-3 bg-[#151714] px-6 py-12 text-center text-white">
    <FileText size={32} className="text-white/50" />
    <p className="max-w-lg text-sm leading-6 text-white/75">{office ? "This format is stored with your subject. Download it to open it in PowerPoint, Word, Excel, or a compatible app." : "This file is stored with your subject. Download it to open with an app that supports this format."}</p>
    <a href={url} download={name} target={url.startsWith("blob:") ? undefined : "_blank"} rel="noreferrer" className="mt-2 inline-flex items-center gap-2 rounded-xl bg-[var(--lj-surface)] px-4 py-2.5 text-sm font-semibold text-[#20211D]"><Download size={15} /> Download file</a>
  </div>;
}

function TextMaterialPreview({ url, markdown }: { url: string; markdown: boolean }) {
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    setContent(null);
    setError("");
    fetch(url).then((response) => {
      if (!response.ok) throw new Error("Could not load this file for preview.");
      return response.text();
    }).then((text) => { if (!cancelled) setContent(text); }).catch((reason: unknown) => {
      if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load this file for preview.");
    });
    return () => { cancelled = true; };
  }, [url]);
  if (error) return <p className="p-6 text-sm text-white/70">{error}</p>;
  if (content === null) return <p className="p-6 text-sm text-white/60">Loading preview…</p>;
  if (markdown) return <div className="max-h-[72vh] overflow-auto bg-[#171815] px-6 py-5 text-[#E8E7DF]"><MarkdownRenderer content={content} className="prose prose-invert max-w-none text-sm leading-7" /></div>;
  return <pre className="max-h-[72vh] overflow-auto whitespace-pre-wrap break-words bg-[#171815] p-6 font-mono text-sm leading-6 text-[#E8E7DF]">{content}</pre>;
}

function PptxMaterialPreview({ url }: { url: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let viewer: { destroy: () => void } | null = null;
    setError("");
    container.replaceChildren();
    fetch(url).then(async (response) => {
      if (!response.ok) throw new Error("Could not download this presentation for preview.");
      const buffer = await response.arrayBuffer();
      const { PptxViewer, RECOMMENDED_ZIP_LIMITS } = await import("@aiden0z/pptx-renderer");
      if (cancelled) return;
      const rendered = await PptxViewer.open(buffer, container, {
        zipLimits: RECOMMENDED_ZIP_LIMITS,
        lazySlides: true,
        lazyMedia: true,
        listOptions: { windowed: true, initialSlides: 4, batchSize: 4 },
      });
      if (cancelled) rendered.destroy();
      else viewer = rendered;
    }).catch((reason: unknown) => {
      if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not preview this presentation.");
    });
    return () => { cancelled = true; viewer?.destroy(); container.replaceChildren(); };
  }, [url]);
  return <div className="max-h-[72vh] min-h-[480px] overflow-auto bg-[#22241F] p-4 sm:p-6">
    {error ? <div className="flex min-h-80 flex-col items-center justify-center gap-3 text-center text-white/75"><p className="text-sm">{error}</p><p className="text-xs text-white/50">You can still download the original presentation above.</p></div> : <div ref={containerRef} className="mx-auto max-w-5xl" />}
  </div>;
}

function normalizeUrl(value: string): { url: string; host: string; videoId?: string; playlistId?: string } | null {
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    let videoId: string | undefined;
    if (host === "youtu.be") videoId = parsed.pathname.split("/").filter(Boolean)[0];
    if (host.endsWith("youtube.com")) {
      videoId = parsed.searchParams.get("v") || parsed.pathname.match(/^\/(?:shorts|embed|live)\/([^/?]+)/)?.[1] || undefined;
    }
    if (videoId && !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) videoId = undefined;
    return { url: parsed.toString(), host, videoId, playlistId: parsed.searchParams.get("list") || undefined };
  } catch {
    return null;
  }
}

function mimeFromName(name: string) {
  const extension = name.split(".").pop()?.toLowerCase();
  const types: Record<string, string> = {
    pdf: "application/pdf",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    csv: "text/csv", tsv: "text/tab-separated-values", md: "text/markdown", markdown: "text/markdown", txt: "text/plain",
    json: "application/json", xml: "application/xml", html: "text/html", htm: "text/html", rtf: "application/rtf",
    odt: "application/vnd.oasis.opendocument.text", ods: "application/vnd.oasis.opendocument.spreadsheet", odp: "application/vnd.oasis.opendocument.presentation",
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", avif: "image/avif",
    mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", ogg: "audio/ogg", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime",
    zip: "application/zip", epub: "application/epub+zip", py: "text/x-python", js: "text/javascript", ts: "text/plain", sql: "text/plain",
  };
  return types[extension || ""] || "application/octet-stream";
}

function uploadToSignedUrl(url: string, file: File, mimeType: string) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", mimeType);
    request.onload = () => request.status >= 200 && request.status < 300 ? resolve() : reject(new Error("File upload failed. Check the R2 bucket CORS settings and try again."));
    request.onerror = () => reject(new Error("Network error during upload. Try again."));
    request.onabort = () => reject(new Error("Upload cancelled."));
    request.send(file);
  });
}

function topicId(title: string) {
  return title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
}

function safeHost(url?: string) {
  try { return url ? new URL(url).hostname.replace(/^www\./, "") : "Web link"; }
  catch { return "Web link"; }
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
