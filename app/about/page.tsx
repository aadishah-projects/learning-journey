"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Brain, ExternalLink, MapPin, Rocket } from "lucide-react";
import ProgressBar from "@/components/ProgressBar";
import {
  calculateDLProgress,
  calculateTotalProgress,
  getHoursWatched,
} from "@/lib/progress";
import { getUserName } from "@/lib/storage";

export default function AboutPage() {
  const [userName, setUserName] = useState("Aditya Kumar Shah");
  const [dlProgress, setDlProgress] = useState({
    completed: 0,
    total: 84,
    percentage: 0,
  });
  const [totalProgress, setTotalProgress] = useState({
    dlPercentage: 0,
    subjectPercentage: 0,
    overallPercentage: 0,
  });
  const [hoursWatched, setHoursWatched] = useState(0);

  useEffect(() => {
    setUserName(getUserName());
    setDlProgress(calculateDLProgress());
    setTotalProgress(calculateTotalProgress());
    setHoursWatched(getHoursWatched());
  }, []);

  const initials = userName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="rounded-2xl border border-white/10 bg-[#151515]/90 p-6 shadow-2xl shadow-black/20 sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center">
          <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl border border-[#7C6FFF]/40 bg-[radial-gradient(circle_at_30%_20%,#7C6FFF,#141414_70%)] font-mono text-4xl font-black text-white shadow-xl shadow-[#7C6FFF]/15">
            {initials || "AS"}
          </div>
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#A7A7A7]">
              <MapPin size={14} />
              Kathmandu based student
            </div>
            <h1 className="mt-4 font-mono text-4xl font-black text-white sm:text-5xl">
              {userName}
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-[#D2D2D2]">
              I am a Bachelor&apos;s student documenting the work in public:
              deep learning, core CS subjects, notes, streaks, and progress
              that survives in the browser.
            </p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Metric label="Overall" value={totalProgress.overallPercentage} suffix="%" tone="#7C6FFF" />
        <Metric label="Videos" value={dlProgress.completed} suffix={`/ ${dlProgress.total}`} tone="#3EE0A0" />
        <Metric label="Watch time" value={hoursWatched} suffix="hrs" tone="#60BFFF" />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-2xl border border-white/10 bg-[#151515]/85 p-5">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#7C6FFF]/40 bg-[#7C6FFF]/10 text-[#B8B1FF]">
              <Brain size={22} />
            </div>
            <div>
              <h2 className="font-mono text-xl font-black text-white">
                Deep learning track
              </h2>
              <p className="text-sm text-[#A7A7A7]">CampusX 100 Days playlist</p>
            </div>
          </div>
          <ProgressBar
            completed={dlProgress.completed}
            total={dlProgress.total}
            label="Videos"
            percentage={dlProgress.percentage}
            accentColor="#7C6FFF"
          />
          <p className="mt-4 text-sm leading-6 text-[#A7A7A7]">
            Neural networks, backpropagation, CNNs, RNNs, LSTMs, transformers,
            and attention.
          </p>
        </article>

        <article className="rounded-2xl border border-white/10 bg-[#151515]/85 p-5">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#3EE0A0]/40 bg-[#3EE0A0]/10 text-[#3EE0A0]">
              <BookOpen size={22} />
            </div>
            <div>
              <h2 className="font-mono text-xl font-black text-white">
                Academic subjects
              </h2>
              <p className="text-sm text-[#A7A7A7]">Five syllabus checklists</p>
            </div>
          </div>
          <ProgressBar
            completed={totalProgress.subjectPercentage}
            total={100}
            label="Topics"
            valueLabel={`${totalProgress.subjectPercentage}%`}
            percentage={totalProgress.subjectPercentage}
            accentColor="#3EE0A0"
          />
          <p className="mt-4 text-sm leading-6 text-[#A7A7A7]">
            Engineering Economics, AI, Software Engineering, Simulation and
            Modelling, and Analysis of Algorithm.
          </p>
        </article>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#151515]/85 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-mono text-xl font-black text-white">
              Built for self-hosting
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#A7A7A7]">
              Next.js on Vercel. No backend, no login, no database. Progress is
              stored locally in your browser and can be exported from settings.
            </p>
          </div>
          <Rocket className="shrink-0 text-[#F5C775]" size={34} />
        </div>
      </section>

      <section className="flex flex-wrap gap-3">
        <a
          href="https://github.com"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-semibold text-white transition hover:border-[#7C6FFF]/60 hover:bg-[#7C6FFF]/10"
        >
          <ExternalLink size={17} />
          GitHub
        </a>
        <a
          href="https://linkedin.com"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-semibold text-white transition hover:border-[#60BFFF]/60 hover:bg-[#60BFFF]/10"
        >
          <ExternalLink size={17} />
          LinkedIn
        </a>
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg bg-[#7C6FFF] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#6B5EF4]"
        >
          Back to dashboard
          <ArrowRight size={17} />
        </Link>
      </section>
    </div>
  );
}

function Metric({
  label,
  value,
  suffix,
  tone,
}: {
  label: string;
  value: number;
  suffix: string;
  tone: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#151515]/85 p-4">
      <p className="text-xs uppercase tracking-[0.18em] text-[#8A8A8A]">
        {label}
      </p>
      <p className="mt-2 font-mono text-3xl font-black text-white">
        <span style={{ color: tone }}>{value}</span>
        <span className="ml-1 text-sm font-medium text-[#A7A7A7]">{suffix}</span>
      </p>
    </div>
  );
}
