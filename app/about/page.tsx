"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { getHoursWatched, calculateDLProgress } from "@/lib/progress";
import { getStoredUserName, getUserName, getUserSemester } from "@/lib/storage";

export default function AboutPage() {
  const { user } = useAuth();
  const [userName, setUserName] = useState("Aditya Kumar Shah");
  const [semester, setSemester] = useState("");
  const [videosCompleted, setVideosCompleted] = useState(0);
  const [hoursWatched, setHoursWatched] = useState(0);

  useEffect(() => {
    setUserName(getStoredUserName() || user?.displayName || getUserName());
    setSemester(getUserSemester());
    setVideosCompleted(calculateDLProgress().completed);
    setHoursWatched(getHoursWatched());
  }, [user?.displayName]);

  const initials = userName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-5 border-b border-[var(--lj-border)] pb-8">
        <div className="flex items-center gap-5">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#7C6FFF]/25 bg-[#7C6FFF]/15 text-xl font-semibold text-[#5B4AD8]">
            {initials || "AS"}
          </div>
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-[var(--lj-text)] sm:text-4xl">
              {userName}
            </h1>
            <p className="mt-1 text-sm text-[var(--lj-text-secondary)]">
              {semester || "Kathmandu"}
            </p>
          </div>
        </div>

        <Link
          href="/profile"
          className="surface-card inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition hover:border-[#7C6FFF]/50"
        >
          Manage profile &amp; subjects
          <ArrowRight size={15} />
        </Link>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        <Metric label="Videos" value={videosCompleted} suffix="/ 84" />
        <Metric label="Watch time" value={hoursWatched} suffix="hrs" />
      </section>
    </div>
  );
}

function Metric({ label, value, suffix }: { label: string; value: number; suffix: string }) {
  return (
    <div className="rounded-2xl border border-[var(--lj-border)] bg-white/85 p-5">
      <p className="text-sm text-[var(--lj-text-muted)]">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums text-[var(--lj-text)]">
        {value}<span className="ml-1 text-base font-normal text-[var(--lj-text-secondary)]">{suffix}</span>
      </p>
    </div>
  );
}
