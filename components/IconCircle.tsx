import type { LucideIcon } from "lucide-react";

export type Tone = "blue" | "orange" | "green" | "purple" | "red" | "gray";

const tintClass: Record<Tone, string> = {
  blue: "bg-blue-tint text-blue",
  orange: "bg-orange-tint text-orange",
  green: "bg-green-tint text-green",
  purple: "bg-purple-tint text-purple",
  red: "bg-red-tint text-red",
  gray: "bg-surface-sub text-fg-sub",
};

const solidClass: Record<Tone, string> = {
  blue: "bg-blue text-white",
  orange: "bg-orange text-white",
  green: "bg-green text-white",
  purple: "bg-purple text-white",
  red: "bg-red text-white",
  gray: "bg-fg-sub text-white",
};

/** 연한 원 + 진한 아이콘. 대표 유형처럼 강조할 때만 solid (SPEC 3장) */
export function IconCircle({
  icon: Icon,
  tone,
  solid = false,
  size = 40,
}: {
  icon: LucideIcon;
  tone: Tone;
  solid?: boolean;
  size?: number;
}) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full ${solid ? solidClass[tone] : tintClass[tone]}`}
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={2.2} />
    </span>
  );
}

/** 작은 라벨 배지 */
export function Badge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[12px] leading-5 font-semibold ${tintClass[tone]}`}>
      {children}
    </span>
  );
}
