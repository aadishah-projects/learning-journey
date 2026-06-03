"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, ComponentType } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Edit3,
  FileText,
  ListChecks,
  Loader2,
  NotebookPen,
  Target,
  UploadCloud,
} from "lucide-react";
import ProgressBar from "@/components/ProgressBar";
import ImportedPlaylists from "@/components/ImportedPlaylists";
import StudyAssistantDrawer from "@/components/StudyAssistantDrawer";
import {
  defaultTopics,
  subjects,
  SYLLABUS_DATA_VERSION,
  type SubjectTopicGroup,
} from "@/lib/data/subjects";
import {
  addActivityLog,
  getSubjectSyllabusVersion,
  getSubjectNotes,
  getSubjectProgress,
  setSubjectSyllabusVersion,
  setSubjectNotes,
  setSubjectProgress,
} from "@/lib/storage";
import { calculateSubjectProgress } from "@/lib/progress";
import { useParams } from "next/navigation";

interface Unit {
  name: string;
  topics: boolean[];
  topicNames?: string[];
}

interface PdfTextItem {
  str?: string;
}

interface PdfPage {
  getTextContent: () => Promise<{ items: PdfTextItem[] }>;
}

interface PdfDocument {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
}

interface PdfJsLib {
  GlobalWorkerOptions: {
    workerSrc: string;
  };
  getDocument: (source: { data: ArrayBuffer }) => {
    promise: Promise<PdfDocument>;
  };
}

declare global {
  interface Window {
    pdfjsLib?: PdfJsLib;
  }
}

const PDF_JS_URL =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const PDF_WORKER_URL =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

export default function SubjectDetail() {
  const params = useParams();
  const subjectId = params.slug as string;
  const subject = subjects.find((item) => item.id === subjectId);

  const [units, setUnits] = useState<Unit[]>([]);
  const [notes, setNotes] = useState("");
  const [expandedUnit, setExpandedUnit] = useState(0);
  const [progress, setProgress] = useState({ completed: 0, total: 0, percentage: 0 });
  const [editingTopics, setEditingTopics] = useState(false);
  const [editingText, setEditingText] = useState("");
  const [parsingSyllabus, setParsingSyllabus] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!subject) return;

    const savedProgress = getSubjectProgress(subjectId);
    const defaultTopicData = getDefaultTopicData(subjectId);
    const savedVersion = getSubjectSyllabusVersion(subjectId);

    if (
      savedProgress.units.length === 0 ||
      savedVersion !== SYLLABUS_DATA_VERSION
    ) {
      const nextUnits = buildDefaultUnits(defaultTopicData, savedProgress.units);
      setUnits(nextUnits);
      setSubjectProgress(subjectId, { units: nextUnits });
      setSubjectSyllabusVersion(subjectId, SYLLABUS_DATA_VERSION);
    } else {
      setUnits(savedProgress.units);
    }

    setNotes(getSubjectNotes(subjectId));
    setProgress(calculateSubjectProgress(subjectId));
  }, [subject, subjectId]);

  const handleToggleTopic = (unitIndex: number, topicIndex: number) => {
    const nextUnits = units.map((unit) => ({
      ...unit,
      topics: [...unit.topics],
      topicNames: unit.topicNames ? [...unit.topicNames] : undefined,
    }));
    nextUnits[unitIndex].topics[topicIndex] = !nextUnits[unitIndex].topics[topicIndex];
    setUnits(nextUnits);
    setSubjectProgress(subjectId, { units: nextUnits });
    setProgress(calculateSubjectProgress(subjectId));

    if (nextUnits[unitIndex].topics[topicIndex]) {
      const topicName = getTopicName(nextUnits[unitIndex], unitIndex, topicIndex, subjectId);
      addActivityLog({
        type: "topic",
        name: topicName,
        subject: subject?.name,
        timestamp: Date.now(),
      });
      window.showToast?.("Topic done", "OK");
    }
  };

  const handleNotesChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    const value = event.target.value;
    setNotes(value);
    setSubjectNotes(subjectId, value);
  };

  const flattenedTopics = useMemo(() => {
    return units.flatMap((unit, unitIndex) =>
      unit.topics.map((_, topicIndex) =>
        getTopicName(unit, unitIndex, topicIndex, subjectId)
      )
    );
  }, [subjectId, units]);

  const handleMarkAllUnit = (unitIndex: number) => {
    const nextUnits = units.map((unit) => ({
      ...unit,
      topics: [...unit.topics],
      topicNames: unit.topicNames ? [...unit.topicNames] : undefined,
    }));
    const allCompleted = nextUnits[unitIndex].topics.every(Boolean);
    nextUnits[unitIndex].topics = nextUnits[unitIndex].topics.map(() => !allCompleted);
    setUnits(nextUnits);
    setSubjectProgress(subjectId, { units: nextUnits });
    setProgress(calculateSubjectProgress(subjectId));
  };

  const openTopicEditor = () => {
    const editableUnits = units.map((unit, index) => ({
      unit: unit.name,
      topics: unit.topics.map((_, topicIndex) =>
        getTopicName(unit, index, topicIndex, subjectId)
      ),
    }));
    setEditingText(JSON.stringify(editableUnits, null, 2));
    setEditingTopics(true);
  };

  const saveTopicEditor = () => {
    try {
      const parsed = JSON.parse(editingText);
      if (!Array.isArray(parsed)) throw new Error("Expected an array");

      const nextUnits = parsed.map((unit) => {
        if (!unit.unit || !Array.isArray(unit.topics)) {
          throw new Error("Invalid unit shape");
        }

        return {
          name: String(unit.unit),
          topicNames: unit.topics.map((topic: unknown) => String(topic)),
          topics: new Array(unit.topics.length).fill(false),
        };
      });

      setUnits(nextUnits);
      setSubjectProgress(subjectId, { units: nextUnits });
      setSubjectSyllabusVersion(subjectId, SYLLABUS_DATA_VERSION);
      setProgress(calculateSubjectProgress(subjectId));
      setEditingTopics(false);
    } catch {
      alert("Invalid JSON. Use an array of { unit, topics } objects.");
    }
  };

  const handleSyllabusUpload = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file || !subject) return;

    setParsingSyllabus(true);
    try {
      const pdfjsLib = await loadPdfJs();
      const pdf = await pdfjsLib.getDocument({
        data: await file.arrayBuffer(),
      }).promise;
      const pageTexts: string[] = [];

      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        pageTexts.push(
          content.items
            .map((item) => item.str || "")
            .filter(Boolean)
            .join(" ")
        );
      }

      let text = pageTexts.join("\n\n").trim();
      if (text.length > 12000) {
        text = `${text.slice(0, 12000)}\n[truncated for processing]`;
      }

      const response = await fetch("/api/parse-syllabus", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text,
          subjectName: subject.name,
        }),
      });
      const parsed = await response.json();

      if (!response.ok) {
        throw new Error(parsed.error || "Parsing failed.");
      }

      const topicCount = parsed.reduce(
        (sum: number, unit: { topics?: unknown[] }) =>
          sum + (Array.isArray(unit.topics) ? unit.topics.length : 0),
        0
      );
      setEditingText(JSON.stringify(parsed, null, 2));
      setEditingTopics(true);
      window.showToast?.(
        `Syllabus parsed - ${topicCount} topics across ${parsed.length} units`,
        "OK"
      );
    } catch {
      window.showToast?.(
        "Parsing failed - you can enter topics manually",
        "ERR"
      );
    } finally {
      setParsingSyllabus(false);
      event.target.value = "";
    }
  };

  if (!subject) {
    return (
      <div className="mx-auto max-w-4xl rounded-2xl border border-white/10 bg-[#151515]/85 p-8 text-white">
        Subject not found.
      </div>
    );
  }

  const accent = subject.accentColor;
  const completedUnits = units.filter(
    (unit) => unit.topics.length > 0 && unit.topics.every(Boolean)
  ).length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="rounded-2xl border border-white/10 bg-[#151515]/90 p-6 shadow-2xl shadow-black/20 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div
              className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em]"
              style={{
                borderColor: `${accent}55`,
                backgroundColor: `${accent}18`,
                color: accent,
              }}
            >
              <FileText size={14} />
              Syllabus tracker
            </div>
            <h1 className="mt-5 font-mono text-4xl font-black leading-tight text-white sm:text-5xl">
              {subject.name}
            </h1>
            <p className="mt-3 text-base leading-7 text-[#D2D2D2]">
              {progress.completed}/{progress.total || getDefaultTopicCount(subjectId)} topics
              complete. Keep the checklist and notes in the same flow.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={parsingSyllabus}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#2A2A2A] bg-white/[0.03] px-4 py-3 text-sm font-semibold text-white transition hover:border-[#7C6FFF]/60 hover:bg-[#7C6FFF]/10 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {parsingSyllabus ? (
                  <Loader2 size={17} className="animate-spin text-[#F5C775]" />
                ) : (
                  <UploadCloud size={17} />
                )}
                {parsingSyllabus
                  ? "Parsing your syllabus with AI..."
                  : "Upload Syllabus PDF"}
              </button>
              <button
                type="button"
                onClick={openTopicEditor}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-semibold text-white transition hover:border-[#7C6FFF]/60 hover:bg-[#7C6FFF]/10"
              >
                <Edit3 size={17} />
                Edit topics
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                onChange={handleSyllabusUpload}
                className="hidden"
              />
            </div>
          </div>

          <div className="w-full rounded-xl border border-white/10 bg-black/25 p-4 lg:w-80">
            <ProgressBar
              completed={progress.completed}
              total={progress.total || getDefaultTopicCount(subjectId)}
              label="Subject progress"
              percentage={progress.percentage}
              accentColor={accent}
            />
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Metric label="Topics done" value={progress.completed} suffix={`/ ${progress.total || getDefaultTopicCount(subjectId)}`} Icon={CheckCircle2} tone={accent} />
        <Metric label="Units cleared" value={completedUnits} suffix={`/ ${units.length}`} Icon={ListChecks} tone="#3EE0A0" />
        <Metric label="Progress" value={progress.percentage} suffix="%" Icon={Target} tone="#F5C775" />
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#151515]/80 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-mono text-xl font-black text-white">
            Units and topics
          </h2>
          <p className="mt-1 text-sm text-[#A7A7A7]">
            Expand a unit, check off topics, or customize the syllabus JSON.
          </p>
        </div>
      </section>

      <ImportedPlaylists scopeId={`subject-${subjectId}`} accentColor={accent} />

      {editingTopics && (
        <section className="rounded-2xl border border-[#7C6FFF]/30 bg-[#151515] p-5 shadow-2xl shadow-black/30">
          <div className="mb-4">
            <h3 className="font-mono text-lg font-black text-white">
              Edit topics JSON
            </h3>
            <p className="mt-1 text-sm text-[#A7A7A7]">
              Use an array of objects with a unit string and topics array.
            </p>
          </div>
          <textarea
            value={editingText}
            onChange={(event) => setEditingText(event.target.value)}
            className="h-72 w-full resize-y rounded-xl border border-white/10 bg-black/35 p-4 font-mono text-xs leading-6 text-white outline-none transition focus:border-[#7C6FFF]/70"
            spellCheck={false}
          />
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setEditingTopics(false)}
              className="rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveTopicEditor}
              className="rounded-lg bg-[#7C6FFF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#6B5EF4]"
            >
              Save topics
            </button>
          </div>
        </section>
      )}

      <section className="space-y-4">
        {units.length > 0 ? (
          units.map((unit, unitIndex) => {
            const unitCompleted = unit.topics.filter(Boolean).length;
            const unitTotal = unit.topics.length;
            const unitPercentage =
              unitTotal > 0 ? Math.round((unitCompleted / unitTotal) * 100) : 0;
            const isExpanded = expandedUnit === unitIndex;
            const unitDone = unitTotal > 0 && unitCompleted === unitTotal;

            return (
              <article
                key={`${unit.name}-${unitIndex}`}
                className={`overflow-hidden rounded-2xl border bg-[#151515]/85 transition ${
                  unitDone ? "border-[#3EE0A0]/35" : "border-white/10"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedUnit(isExpanded ? -1 : unitIndex)}
                  className="flex w-full flex-col gap-4 p-4 text-left transition hover:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between sm:p-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-mono text-lg font-black text-white">
                        {unit.name}
                      </h3>
                      {unitDone && (
                        <span className="rounded-full border border-[#3EE0A0]/35 bg-[#3EE0A0]/10 px-2 py-1 text-xs font-semibold text-[#9AF2CD]">
                          Complete
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-[#A7A7A7]">
                      {unitCompleted}/{unitTotal} topics
                    </p>
                  </div>
                  <div className="flex items-center gap-4 sm:min-w-72">
                    <ProgressBar
                      completed={unitCompleted}
                      total={unitTotal}
                      percentage={unitPercentage}
                      accentColor={accent}
                      compact
                    />
                    <ChevronDown
                      size={22}
                      className={`shrink-0 text-[#A7A7A7] transition ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-white/10 p-3 sm:p-5">
                    <div className="space-y-2">
                      {unit.topics.map((completed, topicIndex) => (
                        <label
                          key={topicIndex}
                          className={`group flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                            completed
                              ? "border-[#3EE0A0]/25 bg-[#3EE0A0]/10"
                              : "border-white/10 bg-black/20 hover:border-white/20 hover:bg-white/[0.04]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={completed}
                            onChange={() => handleToggleTopic(unitIndex, topicIndex)}
                            className="sr-only"
                          />
                          <span
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                              completed
                                ? "border-[#3EE0A0]/50 bg-[#3EE0A0]/15 text-[#3EE0A0]"
                                : "border-white/15 bg-black/25 text-[#696969] group-hover:text-white"
                            }`}
                          >
                            <CheckCircle2 size={18} />
                          </span>
                          <span
                            className={`text-sm font-medium leading-6 ${
                              completed
                                ? "text-[#8A8A8A] line-through"
                                : "text-[#F0F0F0]"
                            }`}
                          >
                            {getTopicName(unit, unitIndex, topicIndex, subjectId)}
                          </span>
                        </label>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleMarkAllUnit(unitIndex)}
                      className="mt-4 w-full rounded-lg border border-white/10 bg-black/25 px-3 py-3 text-sm font-semibold text-[#D7D7D7] transition hover:border-[#3EE0A0]/50 hover:bg-[#3EE0A0]/10 hover:text-white"
                    >
                      {unitDone ? "Unmark unit" : "Mark unit complete"}
                    </button>
                  </div>
                )}
              </article>
            );
          })
        ) : (
          <div className="rounded-2xl border border-white/10 bg-[#151515]/85 p-8 text-center">
            <ListChecks size={34} className="mx-auto text-[#7C6FFF]" />
            <h3 className="mt-4 font-mono text-lg font-black text-white">
              No topics yet
            </h3>
            <p className="mt-2 text-sm text-[#A7A7A7]">
              Use Edit topics to paste the subject syllabus.
            </p>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#151515]/85 p-5">
        <div className="mb-4 flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl border"
            style={{
              borderColor: `${accent}55`,
              backgroundColor: `${accent}18`,
              color: accent,
            }}
          >
            <NotebookPen size={20} />
          </div>
          <div>
            <h2 className="font-mono text-xl font-black text-white">
              Study notes
            </h2>
            <p className="text-sm text-[#A7A7A7]">
              Autosaved in this browser.
            </p>
          </div>
        </div>
        <textarea
          value={notes}
          onChange={handleNotesChange}
          placeholder="Write the summary, formulas, weak spots, or next revision plan here..."
          className="min-h-48 w-full resize-y rounded-xl border border-white/10 bg-black/35 p-4 text-sm leading-7 text-white outline-none transition placeholder:text-[#6B6B6B] focus:border-[#7C6FFF]/70"
        />
        <p className="mt-2 text-xs text-[#8A8A8A]">{notes.length} characters</p>
      </section>

      <StudyAssistantDrawer
        subjectName={subject.name}
        topics={flattenedTopics}
        accentColor={accent}
      />
    </div>
  );
}

function Metric({
  label,
  value,
  suffix,
  Icon,
  tone,
}: {
  label: string;
  value: number;
  suffix: string;
  Icon: ComponentType<{ size?: number; className?: string }>;
  tone: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#151515]/85 p-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-[#8A8A8A]">
            {label}
          </p>
          <p className="mt-2 font-mono text-3xl font-black text-white">
            {value}
            <span className="ml-1 text-sm font-medium text-[#A7A7A7]">
              {suffix}
            </span>
          </p>
        </div>
        <div
          className="flex h-11 w-11 items-center justify-center rounded-xl border"
          style={{
            borderColor: `${tone}55`,
            backgroundColor: `${tone}18`,
            color: tone,
          }}
        >
          <Icon size={21} />
        </div>
      </div>
    </div>
  );
}

function getDefaultTopicData(subjectId: string): SubjectTopicGroup[] {
  return defaultTopics[subjectId] || [];
}

function getDefaultTopicCount(subjectId: string) {
  return getDefaultTopicData(subjectId).reduce(
    (sum, unit) => sum + unit.topics.length,
    0
  );
}

function getTopicName(
  unit: Unit,
  unitIndex: number,
  topicIndex: number,
  subjectId: string
) {
  return (
    unit.topicNames?.[topicIndex] ||
    getDefaultTopicData(subjectId)[unitIndex]?.topics[topicIndex] ||
    `Topic ${topicIndex + 1}`
  );
}

function buildDefaultUnits(
  defaultTopicData: SubjectTopicGroup[],
  savedUnits: Unit[]
): Unit[] {
  const completedTopics = new Map<string, boolean>();

  savedUnits.forEach((unit) => {
    unit.topics.forEach((completed, topicIndex) => {
      const topicName = unit.topicNames?.[topicIndex];
      if (topicName) {
        completedTopics.set(normalizeTopicName(topicName), completed);
      }
    });
  });

  return defaultTopicData.map((unit) => ({
    name: unit.unit,
    topicNames: unit.topics,
    topics: unit.topics.map(
      (topic) => completedTopics.get(normalizeTopicName(topic)) ?? false
    ),
  }));
}

function normalizeTopicName(topic: string) {
  return topic.trim().toLowerCase().replace(/\s+/g, " ");
}

function loadPdfJs(): Promise<PdfJsLib> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("PDF.js only runs in the browser."));
  }

  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
    return Promise.resolve(window.pdfjsLib);
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${PDF_JS_URL}"]`
    );

    const finish = () => {
      if (!window.pdfjsLib) {
        reject(new Error("PDF.js failed to load."));
        return;
      }
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
      resolve(window.pdfjsLib);
    };

    if (existing) {
      existing.addEventListener("load", finish, { once: true });
      existing.addEventListener(
        "error",
        () => reject(new Error("PDF.js failed to load.")),
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.src = PDF_JS_URL;
    script.async = true;
    script.onload = finish;
    script.onerror = () => reject(new Error("PDF.js failed to load."));
    document.head.appendChild(script);
  });
}
