interface ProgressBarProps {
  value: number;
  max: number;
  label: string;
  className?: string;
}

/** 진행률 막대 (aria-valuenow 포함, PLAN 7.3) */
export function ProgressBar({ value, max, label, className = "" }: ProgressBarProps) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={`h-1 w-full overflow-hidden rounded-full bg-surface-sub ${className}`}
    >
      <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${ratio * 100}%` }} />
    </div>
  );
}
