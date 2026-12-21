"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, CalendarDays } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  aggregateLastNDaysFocus,
  buildConsistencyHeatmap,
  type DailyFocusBucket,
  type HeatmapCell,
} from "@/lib/planner";
import {
  getActivityLog,
  getDailyActivityCounts,
  getFlashcards,
  getFocusSessions,
  KEYS,
} from "@/lib/storage";
import type { ActivityLog, Flashcard, FocusSession } from "@/lib/types";

const RELEVANT_KEYS = new Set<string>([
  KEYS.FOCUS_SESSIONS,
  KEYS.ACTIVITY_LOG,
  KEYS.SRS_FLASHCARDS,
  KEYS.DAILY_ACTIVITY_COUNTS,
]);

const INTENSITY_CLASSES: Record<HeatmapCell["intensity"], string> = {
  0: "surface-inset",
  1: "border-[#3EE0A0]/40 bg-[#3EE0A0]/25",
  2: "border-[#3EE0A0]/55 bg-[#3EE0A0]/45",
  3: "border-[#3EE0A0]/75 bg-[#3EE0A0]/70",
  4: "border-[#3EE0A0] bg-[#3EE0A0]",
};

interface FocusTooltipPayloadItem {
  payload?: DailyFocusBucket;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: FocusTooltipPayloadItem[];
}

function FocusChartTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const bucket = payload[0]?.payload;
  if (!bucket) return null;

  return (
    <div className="surface-card rounded-xl border border-[var(--lj-border)] px-3 py-2 shadow-xl shadow-black/15">
      <p className="text-xs font-bold tabular-nums">
        {bucket.label} · {bucket.dateKey}
      </p>
      <p className="tone-violet mt-1 inline-block rounded border px-1.5 py-0.5 text-xs font-semibold tabular-nums">
        {bucket.focusMinutes} min focus
      </p>
      <p className="mt-1 text-[11px] tabular-nums text-[var(--lj-text-secondary)]">
        {bucket.sessionCount}{" "}
        {bucket.sessionCount === 1 ? "session" : "sessions"}
      </p>
    </div>
  );
}

export default function FocusAnalyticsCharts() {
  const [mounted, setMounted] = useState(false);
  const [nowMs, setNowMs] = useState<number>(0);
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [activityLog, setActivityLog] = useState<ActivityLog[]>([]);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [dailyCounts, setDailyCounts] = useState<Record<string, number>>({});
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null);

  const loadAnalyticsData = useCallback(() => {
    setSessions(getFocusSessions());
    setActivityLog(getActivityLog());
    setFlashcards(getFlashcards());
    setDailyCounts(getDailyActivityCounts());
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    setMounted(true);
    loadAnalyticsData();

    const handleHydrated = () => loadAnalyticsData();
    const handleDataUpdated = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key;
      if (key && RELEVANT_KEYS.has(key)) {
        loadAnalyticsData();
      }
    };

    window.addEventListener("learning-storage-hydrated", handleHydrated);
    window.addEventListener("learning-data-updated", handleDataUpdated);

    return () => {
      window.removeEventListener("learning-storage-hydrated", handleHydrated);
      window.removeEventListener("learning-data-updated", handleDataUpdated);
    };
  }, [loadAnalyticsData]);

  const weeklyBuckets = useMemo(() => {
    if (!mounted) return [];
    return aggregateLastNDaysFocus(sessions, 7, nowMs);
  }, [mounted, nowMs, sessions]);

  const heatmapCells = useMemo(() => {
    if (!mounted) return [];
    return buildConsistencyHeatmap({
      sessions,
      activityLog,
      flashcards,
      dailyActivityCounts: dailyCounts,
      weeks: 12,
      nowMs,
    });
  }, [activityLog, dailyCounts, flashcards, mounted, nowMs, sessions]);

  const weeklyTotals = useMemo(() => {
    return weeklyBuckets.reduce(
      (acc, bucket) => {
        acc.minutes += bucket.focusMinutes;
        acc.sessions += bucket.sessionCount;
        return acc;
      },
      { minutes: 0, sessions: 0 }
    );
  }, [weeklyBuckets]);

  const activeDaysCount = useMemo(
    () => heatmapCells.filter((cell) => cell.intensity > 0).length,
    [heatmapCells]
  );

  if (!mounted) {
    return (
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="surface-card h-80 animate-pulse rounded-2xl p-6" />
        <div className="surface-card h-80 animate-pulse rounded-2xl p-6" />
      </section>
    );
  }

  return (
    <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* 7-Day Focus Bar Chart */}
      <article className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--lj-border)] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="tone-violet flex h-9 w-9 items-center justify-center rounded-xl border">
              <BarChart3 size={18} />
            </div>
            <div>
              <h2 className="text-lg font-bold">7-Day Focus Minutes</h2>
              <p className="text-xs text-[var(--lj-text-secondary)]">
                Completed Pomodoro focus time
              </p>
            </div>
          </div>

          <div className="text-right">
            <p className="text-lg font-bold tabular-nums">
              {weeklyTotals.minutes}m
            </p>
            <p className="text-[11px] tabular-nums text-[var(--lj-text-secondary)]">
              {weeklyTotals.sessions} sessions
            </p>
          </div>
        </div>

        <div className="mt-5 h-60 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={weeklyBuckets}
              margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
            >
              <CartesianGrid
                stroke="rgba(128,128,128,0.2)"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: "#85867D", fontSize: 12 }}
                axisLine={{ stroke: "rgba(128,128,128,0.2)" }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "#85867D", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                unit="m"
              />
              <Tooltip
                cursor={{ fill: "rgba(124,111,255,0.08)" }}
                content={<FocusChartTooltip />}
              />
              <Bar
                dataKey="focusMinutes"
                fill="#7C6FFF"
                radius={[6, 6, 0, 0]}
                maxBarSize={42}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </article>

      {/* 12-Week Study Consistency Heatmap */}
      <article className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--lj-border)] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="tone-emerald flex h-9 w-9 items-center justify-center rounded-xl border">
              <CalendarDays size={18} />
            </div>
            <div>
              <h2 className="text-lg font-bold">12-Week Consistency</h2>
              <p className="text-xs text-[var(--lj-text-secondary)]">
                Focus sessions, reviews, notes &amp; completions
              </p>
            </div>
          </div>

          <div className="text-right">
            <span className="tone-emerald inline-block rounded-lg border px-2 py-0.5 text-sm font-bold tabular-nums">
              {activeDaysCount}/84
            </span>
            <p className="mt-0.5 text-[11px] text-[var(--lj-text-secondary)]">active days</p>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto pb-1">
          <div
            className="grid grid-flow-col grid-rows-7 gap-1.5"
            style={{ minWidth: "312px" }}
            role="grid"
            aria-label="12-week study consistency heatmap"
          >
            {heatmapCells.map((cell) => (
              <button
                key={cell.dateKey}
                type="button"
                onMouseEnter={() => setHoveredCell(cell)}
                onFocus={() => setHoveredCell(cell)}
                title={`${cell.dateKey}: ${cell.focusMinutes}m focus, ${cell.activityCount} activities`}
                aria-label={`${cell.dateKey}: ${cell.focusMinutes} minutes focus, ${cell.activityCount} activities`}
                className={`h-5 w-full min-w-[20px] rounded-[5px] border transition hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#3EE0A0]/60 ${INTENSITY_CLASSES[cell.intensity]}`}
              />
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--lj-border)] pt-3 text-xs">
          <p className="tabular-nums text-[var(--lj-text-secondary)]">
            {hoveredCell ? (
              <>
                <span className="font-semibold">{hoveredCell.dateKey}</span> ·{" "}
                {hoveredCell.focusMinutes}m focus · {hoveredCell.activityCount}{" "}
                logged {hoveredCell.activityCount === 1 ? "action" : "actions"}
              </>
            ) : (
              "Hover or focus a day cell to inspect activity"
            )}
          </p>

          <div className="flex items-center gap-1.5 text-[11px] text-[var(--lj-text-secondary)]">
            <span>Less</span>
            {([0, 1, 2, 3, 4] as const).map((level) => (
              <span
                key={level}
                className={`h-3 w-3 rounded-[3px] border ${INTENSITY_CLASSES[level]}`}
              />
            ))}
            <span>More</span>
          </div>
        </div>
      </article>
    </section>
  );
}
