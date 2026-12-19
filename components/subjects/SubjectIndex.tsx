"use client";

import Link from "next/link";
import { ArrowUpRight, BookOpen, Library, Plus } from "lucide-react";
import { useEffect, useMemo } from "react";
import { subjects as syllabusSubjects, defaultTopics } from "@/lib/data/subjects";
import { useUserSubjects } from "@/lib/useUserSubjects";
import { GENERAL_SUBJECT_TRACK, type SubjectTrack } from "@/lib/types";
import { getUserSemester, getUserSubjects, setUserSemester } from "@/lib/storage";
import { semesterNumber } from "@/lib/semesters";
import { getIoEComputerEngineeringCourses } from "@/lib/data/ioeComputerEngineering";

export default function SubjectIndex() {
  const { subjects, saveSubjects } = useUserSubjects();

  useEffect(() => {
    const semester = getUserSemester() || "7th semester";
    if (!getUserSemester()) setUserSemester(semester);
    const semesterIndex = semesterNumber(semester);
    if (!semesterIndex) return;
    const storedSubjects = getUserSubjects();
    const existingIds = new Set(storedSubjects.map((subject) => subject.id));
    const missingCourses = getIoEComputerEngineeringCourses(semesterIndex).filter((course) => !existingIds.has(course.id));
    if (!missingCourses.length) return;
    const generalSubject = storedSubjects.find((subject) => subject.id === GENERAL_SUBJECT_TRACK.id);
    saveSubjects([
      ...storedSubjects.filter((subject) => subject.id !== GENERAL_SUBJECT_TRACK.id),
      ...missingCourses,
      ...(generalSubject ? [generalSubject] : []),
    ]);
  }, [saveSubjects]);
  const library = useMemo(() => {
    const items = new Map<string, SubjectTrack>(
      syllabusSubjects.map((subject) => [subject.id, {
        id: subject.id,
        name: subject.name,
        accentColor: subject.accentColor,
      }])
    );
    subjects.forEach((subject) => {
      if (subject.id !== GENERAL_SUBJECT_TRACK.id) items.set(subject.id, subject);
    });
    return [...items.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [subjects]);
  const groups = useMemo(() => {
    const grouped = new Map<string, typeof library>();
    for (const subject of library) {
      const label = subject.kind === "elective"
        ? subject.semester ? `Electives · ${subject.semester}` : "Electives"
        : subject.semester || "Other subjects";
      grouped.set(label, [...(grouped.get(label) || []), subject]);
    }
    return [...grouped.entries()].sort(([a], [b]) => {
      if (a === "Other subjects") return 1;
      if (b === "Other subjects") return -1;
      const semesterA = Number(a.match(/\d+/)?.[0] || 0);
      const semesterB = Number(b.match(/\d+/)?.[0] || 0);
      if (semesterA && semesterB && semesterA !== semesterB) return semesterB - semesterA;
      return a.localeCompare(b, undefined, { numeric: true });
    });
  }, [library]);

  return (
    <div className="mx-auto max-w-6xl space-y-9 pb-10">
      <header className="flex flex-col gap-5 border-b border-black/10 pb-7 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-[#717269] transition hover:text-[#5140C8]">
            <Library size={16} /> Learning Journey
          </Link>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-[#24261F] sm:text-5xl">Your subjects</h1>
          <p className="mt-3 max-w-xl text-base leading-7 text-[#717269]">
            Each subject has its own syllabus, saved materials and study tools.
          </p>
        </div>
        <Link href="/profile" className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-semibold text-[#57584F] transition hover:border-[#7C6FFF]/40 hover:text-[#5140C8] sm:self-auto">
          <Plus size={17} /> Manage subjects
        </Link>
      </header>

      {groups.map(([group, groupSubjects]) => {
        const subjectCards = <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {groupSubjects.map((subject, index) => {
          const topicCount = (defaultTopics[subject.id]?.reduce((sum, unit) => sum + unit.topics.length, 0) ?? 0) + (subject.chapters?.length || 0);
          const subjectMeta = [subject.kind === "elective" ? "Elective" : subject.semester, subject.courseCode].filter(Boolean).join(" · ") || "Subject portal";
          return (
            <Link
              key={subject.id}
              href={`/subjects/${encodeURIComponent(subject.id)}`}
              className="group relative flex min-h-64 flex-col overflow-hidden rounded-2xl border border-black/10 bg-white p-6 transition duration-200 hover:-translate-y-0.5 hover:border-black/20 hover:shadow-[0_18px_46px_rgba(35,32,22,.08)] focus-visible:outline-none"
            >
              <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: subject.accentColor }} />
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border" style={{ color: subject.accentColor, borderColor: `${subject.accentColor}40`, backgroundColor: `${subject.accentColor}14` }}>
                  <BookOpen size={21} />
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-full text-[#8A8B82] transition group-hover:bg-[#F1EFE8] group-hover:text-[#5140C8]">
                  <ArrowUpRight size={18} />
                </span>
              </div>
              <h2 className="mt-8 text-xl font-semibold leading-7 tracking-tight text-[#24261F]">{subject.name}</h2>
              <p className="mt-2 text-sm text-[#77786F]">
                {topicCount ? `${topicCount} syllabus topics` : "Your subject workspace"}
              </p>
              <span className="mt-2 w-fit rounded-full border border-black/10 bg-[#F5F3EC] px-2.5 py-1 text-[11px] font-medium text-[#717269]">{subjectMeta}</span>
              <div className="mt-auto flex items-center gap-2 pt-8 text-sm font-semibold text-[#5140C8]">
                Open subject portal <span className="sr-only">for {subject.name}</span>
              </div>
              <span className="sr-only">Subject {index + 1} of {groupSubjects.length}</span>
            </Link>
          );
        })}
        </div>;
        if (group === "Other subjects") return <details key={group} className="space-y-3 rounded-2xl border border-black/10 bg-black/[.015] p-4" aria-label={`${group} subject portals`}>
          <summary className="cursor-pointer list-none text-lg font-semibold text-[#45463F]">Other subjects <span className="ml-1 text-sm font-normal text-[#77786F]">({groupSubjects.length})</span></summary>
          <div className="pt-3">{subjectCards}</div>
        </details>;
        return <section key={group} className="space-y-3" aria-label={`${group} subject portals`}>
        <h2 className="text-lg font-semibold text-[#45463F]">{group}</h2>
        {subjectCards}
      </section>;
      })}
    </div>
  );
}
