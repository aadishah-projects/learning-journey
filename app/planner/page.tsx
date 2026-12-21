"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ComponentType } from "react";
import {
  AlertTriangle,
  CheckSquare,
  Flame,
  Timer,
} from "lucide-react";
import AssignmentTracker from "@/components/planner/AssignmentTracker";
import FocusAnalyticsCharts from "@/components/planner/FocusAnalyticsCharts";
import { BrandArt, BadgeArt } from "@/components/BrandAssets";
import { getPlannerSummary, getTodayFocusStats } from "@/lib/planner";
import {
  getAssignments,
  getFocusSessions,
  getStreakData,
  KEYS,
} from "@/lib/storage";

interface PlannerKpis {
  todayFocusMinutes: number;
  todaySessions: number;
  activeAssignments: number;
  urgentCount: number;
  hoursRemaining: number;
  streakDays: number;
}

const DEFAULT_KPIS: PlannerKpis = {
  todayFocusMinutes: 0,
  todaySessions: 0,
  activeAssignments: 0,
  urgentCount: 0,
  hoursRemaining: 0,
  streakDays: 0,
};

const RELEVANT_KPI_KEYS = new Set<string>([
  KEYS.PLANNER_ASSIGNMENTS,
  KEYS.FOCUS_SESSIONS,
  KEYS.STREAK_DATA,
]);

export default function PlannerPage() {
  const searchParams = useSearchParams();
  const focusedSubjectId = searchParams.get("subject") || "all";
  const [mounted, setMounted] = useState(false);
  const [kpis, setKpis] = useState<PlannerKpis>(DEFAULT_KPIS);

  const refreshKpis = useCallback(() => {
    const nowMs = Date.now();
    const summary = getPlannerSummary(getAssignments(), nowMs);
    const todayFocus = getTodayFocusStats(getFocusSessions(), nowMs);
    const streak = getStreakData();

    setKpis({
      todayFocusMinutes: todayFocus.focusMinutes,
      todaySessions: todayFocus.sessionCount,
      activeAssignments: summary.active,
      urgentCount: summary.urgentCount,
      hoursRemaining: summary.totalEstimatedHoursRemaining,
      streakDays: streak.current,
    });
  }, []);

  useEffect(() => {
    setMounted(true);
    refreshKpis();

    const handleHydrated = () => refreshKpis();
    const handleDataUpdated = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key;
      if (key && RELEVANT_KPI_KEYS.has(key)) {
        refreshKpis();
      }
    };

    window.addEventListener("learning-storage-hydrated", handleHydrated);
    window.addEventListener("learning-data-updated", handleDataUpdated);

    return () => {
      window.removeEventListener("learning-storage-hydrated", handleHydrated);
      window.removeEventListener("learning-data-updated", handleDataUpdated);
    };
  }, [refreshKpis]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="surface-card rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <BrandArt name="focus" className="order-last hidden w-28 sm:block" />
          <div className="max-w-3xl">
            <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Planner &amp; Focus
            </h1>
            <p className="mt-2.5 text-sm leading-6 text-[var(--lj-text-secondary)] sm:text-base">
              Track deadlines by urgency, run Pomodoro focus sessions linked to
              your tasks, and monitor 12-week study consistency.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("open-focus-timer"))}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--lj-primary-deep)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#4939C3] active:scale-[0.98]"
          >
            <Timer size={17} />
            Open focus timer
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Today focus"
          value={mounted ? kpis.todayFocusMinutes : 0}
          suffix={`min (${mounted ? kpis.todaySessions : 0})`}
          Icon={Timer}
          toneClass="tone-violet"
        />
        <KpiCard
          label="Active tasks"
          value={mounted ? kpis.activeAssignments : 0}
          suffix={`${mounted ? kpis.hoursRemaining : 0}h est`}
          Icon={CheckSquare}
          toneClass="tone-sky"
        />
        <KpiCard
          label="Urgent / due"
          value={mounted ? kpis.urgentCount : 0}
          suffix="< 24h & overdue"
          Icon={AlertTriangle}
          toneClass={mounted && kpis.urgentCount > 0 ? "tone-rose" : "tone-emerald"}
        />
        <KpiCard
          label="Study streak"
          value={mounted ? kpis.streakDays : 0}
          suffix="days"
          Icon={Flame}
          toneClass="tone-amber"
        />
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-start">
        <div className="xl:col-span-7">
          <AssignmentTracker key={focusedSubjectId} initialSubjectFilter={focusedSubjectId} />
        </div>
        <div id="focus-timer-panel-slot" className="min-w-0 xl:col-span-5" />
      </section>

      <FocusAnalyticsCharts />
    </div>
  );
}

interface KpiCardProps {
  label: string;
  value: number;
  suffix: string;
  Icon: ComponentType<{ size?: number; className?: string }>;
  toneClass: string;
}

function KpiCard({ label, value, suffix, Icon, toneClass }: KpiCardProps) {
  return (
    <div className="surface-card rounded-2xl p-4">
      <div
        className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl border ${toneClass}`}
      >
        {suffix === "days" && value >= 7
          ? <BadgeArt name={value >= 30 ? "streak_30" : "streak_7"} className="h-8 w-8" />
          : <Icon size={20} />}
      </div>
      <p className="text-xs font-medium text-[var(--lj-text-secondary)]">{label}</p>
      <div className="mt-2 flex items-end gap-1.5">
        <span className="text-3xl font-bold tabular-nums">{value}</span>
        <span className="pb-1 text-xs tabular-nums text-[var(--lj-text-secondary)]">
          {suffix}
        </span>
      </div>
    </div>
  );
}
