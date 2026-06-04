"use client";

import { useEffect, useState } from "react";
import type { ComponentType } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Layers,
  Target,
} from "lucide-react";
import ProgressBar from "@/components/ProgressBar";
import { calculateSubjectProgress } from "@/lib/progress";
import { defaultTopics, subjects } from "@/lib/data/subjects";

type ProgressState = {
  completed: number;
  total: number;
  percentage: number;
};

export default function SubjectsPage() {
  const [subjectProgress, setSubjectProgress] = useState<Record<string, ProgressState>>({});

  useEffect(() => {
    const progress: Record<string, ProgressState> = {};
    subjects.forEach((subject) => {
      progress[subject.id] = calculateSubjectProgress(subject.id);
    });
    setSubjectProgress(progress);
  }, []);

  const completedSubjects = subjects.filter((subject) => {
    const progress = subjectProgress[subject.id];
    const total = progress?.total || getDefaultTopicCount(subject.id, subject.topicCount);
    return total > 0 && progress?.completed === total;
  }).length;

  const totalTopics = subjects.reduce(
    (sum, subject) => sum + getDefaultTopicCount(subject.id, subject.topicCount),
    0
  );
  const completedTopics = subjects.reduce(
    (sum, subject) => sum + (subjectProgress[subject.id]?.completed ?? 0),
    0
  );
  const overall = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="rounded-2xl border border-white/10 bg-[#151515]/90 p-6 shadow-2xl shadow-black/20 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#3EE0A0]/30 bg-[#3EE0A0]/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#9AF2CD]">
              <BookOpen size={14} />
              Bachelor track
            </div>
            <h1 className="mt-5 font-mono text-4xl font-black text-white sm:text-5xl">
              Subjects dashboard
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-[#D2D2D2]">
              Five syllabus tracks, one focused checklist. Pick a subject,
              mark units as you clear them, and keep notes close to the work.
            </p>
          </div>
          <div className="w-full rounded-xl border border-white/10 bg-black/25 p-4 lg:w-80">
            <ProgressBar
              completed={overall}
              total={100}
              label="Academic completion"
              valueLabel={`${overall}%`}
              percentage={overall}
              accentColor="#3EE0A0"
            />
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Metric label="Subjects" value={subjects.length} suffix="tracks" Icon={Layers} tone="#7C6FFF" />
        <Metric label="Topics done" value={completedTopics} suffix={`/ ${totalTopics}`} Icon={CheckCircle2} tone="#3EE0A0" />
        <Metric label="Subjects cleared" value={completedSubjects} suffix={`/ ${subjects.length}`} Icon={Target} tone="#F5C775" />
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {subjects.map((subject) => {
          const progress = subjectProgress[subject.id] || {
            completed: 0,
            total: 0,
            percentage: 0,
          };
          const total = progress.total || getDefaultTopicCount(subject.id, subject.topicCount);
          const percentage =
            total > 0 ? Math.round((progress.completed / total) * 100) : 0;

          return (
            <Link key={subject.id} href={`/subjects/${subject.id}`}>
              <article className="group flex h-full min-h-64 flex-col rounded-2xl border border-white/10 bg-[#151515]/85 p-5 transition hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.05]">
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-xl border"
                    style={{
                      borderColor: `${subject.accentColor}55`,
                      backgroundColor: `${subject.accentColor}18`,
                      color: subject.accentColor,
                    }}
                  >
                    <BookOpen size={22} />
                  </div>
                  <span className="rounded-full border border-white/10 px-3 py-1 font-mono text-xs text-[#A7A7A7]">
                    {percentage}%
                  </span>
                </div>
                <h2 className="font-mono text-2xl font-black leading-8 text-white">
                  {subject.name}
                </h2>
                <p className="mt-3 text-sm leading-6 text-[#A7A7A7]">
                  {progress.completed}/{total} topics complete across{" "}
                  {getUnitCount(subject.id)} units.
                </p>
                <div className="mt-auto pt-6">
                  <ProgressBar
                    completed={progress.completed}
                    total={total}
                    percentage={percentage}
                    accentColor={subject.accentColor}
                    compact
                  />
                  <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-white">
                    Open subject
                    <ArrowRight
                      size={16}
                      className="transition group-hover:translate-x-1"
                    />
                  </span>
                </div>
              </article>
            </Link>
          );
        })}
      </section>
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

function getDefaultTopicCount(subjectId: string, fallback: number) {
  const topicGroups = (defaultTopics as Record<string, { topics: string[] }[]>)[subjectId];
  return topicGroups?.reduce((sum, unit) => sum + unit.topics.length, 0) || fallback;
}

function getUnitCount(subjectId: string) {
  const topicGroups = (defaultTopics as Record<string, { topics: string[] }[]>)[subjectId];
  return topicGroups?.length || 0;
}
