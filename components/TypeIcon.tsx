import { Activity, CircleHelp, Shield, TrendingUp, Zap, type LucideIcon } from "lucide-react";
import { INVESTMENT_TYPES } from "@/data/types";
import type { TypeCode } from "@/types/assessment";
import { IconCircle, type Tone } from "./IconCircle";

/** 유형 데이터의 아이콘 이름 → lucide 컴포넌트 (PLAN 4.3) */
const icons: Record<string, LucideIcon> = { TrendingUp, Zap, Shield, Activity };

const tones: Record<string, Tone> = {
  "#3182F6": "blue",
  "#F08C00": "orange",
  "#12A150": "green",
  "#7C5CE6": "purple",
};

export function typeVisual(code: TypeCode): { icon: LucideIcon; tone: Tone; name: string } {
  const t = INVESTMENT_TYPES.find((x) => x.code === code);
  if (!t) return { icon: CircleHelp, tone: "gray", name: code };
  return { icon: icons[t.icon] ?? CircleHelp, tone: tones[t.color.solid] ?? "gray", name: t.name };
}

export function TypeIcon({ code, solid = false, size = 40 }: { code: TypeCode; solid?: boolean; size?: number }) {
  const v = typeVisual(code);
  return <IconCircle icon={v.icon} tone={v.tone} solid={solid} size={size} />;
}
