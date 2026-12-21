"use client";

import Link from "next/link";
import { ArrowUpRight, BookOpen, Library, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { subjects as syllabusSubjects, defaultTopics } from "@/lib/data/subjects";
import { useUserSemester, useUserSubjects } from "@/lib/useUserSubjects";
import { availableSemesters, subjectInSemester } from "@/lib/semesters";
import { BrandArt } from "@/components/BrandAssets";
import { GENERAL_SUBJECT_TRACK } from "@/lib/types";

export default function SubjectIndex() {
  const { subjects } = useUserSubjects();
  const activeSemester = useUserSemester();
  const [selection, setSelection] = useState<{ active: string; value: string } | null>(null);
  const selectedSemester = selection?.active === activeSemester ? selection.value : activeSemester || "__unassigned__";
  const semesterOptions = availableSemesters(subjects, activeSemester);
  const library = useMemo(() => {
    return subjects.filter((subject) => subject.id !== GENERAL_SUBJECT_TRACK.id && subjectInSemester(subject, selectedSemester))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [subjects, selectedSemester]);
  const groups = useMemo(() => {
    const grouped = new Map<string, typeof library>();
    for (const subject of library) {
      const label = subject.kind === "elective"
        ? subject.semester ? `Electives · ${subject.semester}` : "Electives"
        : subject.semester || "Unassigned subjects";
      grouped.set(label, [...(grouped.get(label) || []), subject]);
    }
    return [...grouped.entries()].sort(([a], [b]) => {
      if (a === "Unassigned subjects") return 1;
      if (b === "Unassigned subjects") return -1;
      const semesterA = Number(a.match(/\d+/)?.[0] || 0);
      const semesterB = Number(b.match(/\d+/)?.[0] || 0);
      if (semesterA && semesterB && semesterA !== semesterB) return semesterB - semesterA;
      return a.localeCompare(b, undefined, { numeric: true });
    });
  }, [library]);

  return (
    <div className="mx-auto max-w-6xl space-y-9 pb-10">
      <header className="flex flex-col gap-5 border-b border-[var(--lj-border)] pb-7 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-[var(--lj-text-secondary)] transition hover:text-[var(--lj-primary-text)]">
            <Library size={16} /> Learning Journey
          </Link>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-[var(--lj-text)] sm:text-5xl">Your subjects</h1>
          <p className="mt-3 max-w-xl text-base leading-7 text-[var(--lj-text-secondary)]">
            Each subject has its own syllabus, saved materials and study tools.
          </p>
        </div>
        <BrandArt name="subjects" className="hidden w-32 sm:block" />
        <Link href="/profile" className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 py-3 text-sm font-semibold text-[var(--lj-text-secondary)] transition hover:border-[#7C6FFF]/40 hover:text-[var(--lj-primary-text)] sm:self-auto">
          <Plus size={17} /> Manage subjects
        </Link>
      </header>

      <label className="flex flex-wrap items-center gap-3 text-sm font-semibold">
        View semester
        <select value={selectedSemester} onChange={(event) => setSelection({ active: activeSemester, value: event.target.value })}
          className="surface-inset rounded-xl px-3 py-2 font-normal">
          {semesterOptions.map((semester) => <option key={semester} value={semester}>{semester}{semester === activeSemester ? " · Current" : ""}</option>)}
          <option value="__unassigned__">Unassigned subjects</option>
        </select>
      </label>
      {!library.length && <section className="surface-card rounded-2xl p-6">
        <h2 className="text-xl font-semibold">No subjects in this semester</h2>
        <p className="mt-2 text-sm text-[var(--lj-text-secondary)]">Choose your semester in the setup guide to add your courses.</p>
        <button type="button" onClick={() => window.dispatchEvent(new Event("learning-open-onboarding"))}
          className="mt-4 rounded-xl bg-[#6655df] px-4 py-3 text-sm font-semibold text-white">Open setup guide</button>
      </section>}
      {groups.map(([group, groupSubjects]) => {
        const subjectCards = <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {groupSubjects.map((subject, index) => {
          const topicCount = (defaultTopics[subject.id]?.reduce((sum, unit) => sum + unit.topics.length, 0) ?? 0) + (subject.chapters?.length || 0);
          const subjectMeta = [subject.kind === "elective" ? "Elective" : subject.semester, subject.courseCode].filter(Boolean).join(" · ") || "Subject portal";
          return (
            <Link
              key={subject.id}
              href={`/subjects/${encodeURIComponent(subject.id)}`}
              className="group relative flex min-h-64 flex-col overflow-hidden rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)] p-6 transition duration-200 hover:-translate-y-0.5 hover:border-black/20 hover:shadow-[0_18px_46px_rgba(35,32,22,.08)] focus-visible:outline-none"
            >
              <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: subject.accentColor }} />
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border" style={{ color: subject.accentColor, borderColor: `${subject.accentColor}40`, backgroundColor: `${subject.accentColor}14` }}>
                  <BookOpen size={21} />
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-full text-[#8A8B82] transition group-hover:bg-[#F1EFE8] group-hover:text-[var(--lj-primary-text)]">
                  <ArrowUpRight size={18} />
                </span>
              </div>
              <h2 className="mt-8 text-xl font-semibold leading-7 tracking-tight text-[var(--lj-text)]">{subject.name}</h2>
              <p className="mt-2 text-sm text-[var(--lj-text-secondary)]">
                {topicCount ? `${topicCount} syllabus topics` : "Your subject workspace"}
              </p>
              <span className="mt-2 w-fit rounded-full border border-[var(--lj-border)] bg-[var(--lj-surface-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--lj-text-secondary)]">{subjectMeta}</span>
              <div className="mt-auto flex items-center gap-2 pt-8 text-sm font-semibold text-[var(--lj-primary-text)]">
                Open subject portal <span className="sr-only">for {subject.name}</span>
              </div>
              <span className="sr-only">Subject {index + 1} of {groupSubjects.length}</span>
            </Link>
          );
        })}
        </div>;
        return <section key={group} className="space-y-3" aria-label={`${group} subject portals`}>
        <h2 className="text-lg font-semibold text-[var(--lj-text)]">{group}</h2>
        {group === "Unassigned subjects" && <p className="text-sm text-[var(--lj-text-secondary)]">These saved subjects have no semester. Use Manage subjects to assign one.</p>}
        {subjectCards}
      </section>;
      })}
      <details className="rounded-2xl border border-[var(--lj-border)] p-4">
        <summary className="cursor-pointer text-sm font-semibold text-[var(--lj-text-secondary)]">Previous course library</summary>
        <p className="mt-3 text-sm text-[var(--lj-text-secondary)]">Older study portals remain available here.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {syllabusSubjects.filter((subject) => !library.some((item) => item.id === subject.id)).map((subject) =>
            <Link key={subject.id} href={`/subjects/${encodeURIComponent(subject.id)}`}
              className="rounded-lg border border-[var(--lj-border)] px-3 py-2 text-sm text-[#bcb1ff]">{subject.name}</Link>)}
        </div>
      </details>
    </div>
  );
}
