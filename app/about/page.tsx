"use client";

import { useEffect, useState } from "react";
import { getHoursWatched, calculateDLProgress } from "@/lib/progress";
import { getUserName } from "@/lib/storage";

export default function AboutPage() {
  const [userName, setUserName] = useState("Aditya Kumar Shah");
  const [videosCompleted, setVideosCompleted] = useState(0);
  const [hoursWatched, setHoursWatched] = useState(0);

  useEffect(() => {
    setUserName(getUserName());
    setVideosCompleted(calculateDLProgress().completed);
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
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex items-center gap-5 border-b border-black/10 pb-8">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#7C6FFF]/25 bg-[#7C6FFF]/15 text-xl font-semibold text-[#5B4AD8]">
          {initials || "AS"}
        </div>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-[#24261F] sm:text-4xl">
            {userName}
          </h1>
          <p className="mt-1 text-sm text-[#717269]">Kathmandu</p>
        </div>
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
    <div className="rounded-2xl border border-black/10 bg-white/85 p-5">
      <p className="text-sm text-[#85867D]">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums text-[#24261F]">
        {value}<span className="ml-1 text-base font-normal text-[#717269]">{suffix}</span>
      </p>
    </div>
  );
}
