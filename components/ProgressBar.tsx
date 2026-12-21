"use client";

interface ProgressBarProps {
  completed: number;
  total: number;
  label?: string;
  percentage?: number;
  valueLabel?: string;
  accentColor?: string;
  showAnimation?: boolean;
  compact?: boolean;
}

export default function ProgressBar({
  completed,
  total,
  label,
  percentage,
  valueLabel,
  accentColor = "#7C6FFF",
  showAnimation = true,
  compact = false,
}: ProgressBarProps) {
  const rawPercent = percentage ?? (total > 0 ? (completed / total) * 100 : 0);
  const percent = Math.max(0, Math.min(100, Math.round(rawPercent)));
  const displayValue = valueLabel ?? `${completed}/${total}`;

  return (
    <div className="w-full">
      {(label || valueLabel) && (
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className="text-sm text-[var(--lj-text-secondary)]">
            {label ?? "Progress"}
          </span>
          <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--lj-text)]">
            {displayValue}
          </span>
        </div>
      )}
      <div
        className={`relative w-full overflow-hidden rounded-full border border-[var(--lj-border)] bg-black/45 shadow-inner ${
          compact ? "h-2" : "h-3"
        }`}
      >
        <div
          className={`relative h-full rounded-full ${
            showAnimation ? "transition-all duration-700 ease-out" : ""
          }`}
          style={{
            width: `${percent}%`,
            background: `linear-gradient(90deg, ${accentColor}, #3EE0A0)`,
            boxShadow: percent > 0 ? `0 0 22px ${accentColor}55` : "none",
          }}
        >
          <div className="absolute inset-0 bg-[linear-gradient(110deg,transparent,rgba(255,255,255,0.3),transparent)] opacity-40" />
        </div>
      </div>
      {!label && !valueLabel && !compact && (
        <p className="mt-1 text-center text-xs tabular-nums text-[var(--lj-text-secondary)]">
          {percent}%
        </p>
      )}
    </div>
  );
}
