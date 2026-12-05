/**
 * 홈 화면용 요약 (SPEC 5장). 저장된 진단 결과를 표시용 값으로 고른다. 새 점수를 계산하지 않는다.
 */
import briefingsJson from "@/data/mock/briefings.json";
import { INVESTMENT_TYPES } from "@/data/types";
import { generateInsights } from "@/features/assessment";
import type { ConfidenceLevel, TypeCode } from "@/types/assessment";
import { BriefingListSchema, type Briefing } from "@/types/briefing";
import type { DiagnosisRecord } from "@/types/session";
import { pickByDaySerial } from "@/utils/date";

export const CONFIDENCE_LABEL: Record<ConfidenceLevel, string> = { LOW: "낮음", MEDIUM: "보통", HIGH: "높음" };

const typeOrder = new Map(INVESTMENT_TYPES.map((t, i) => [t.code, i]));
const byTypeNumber = (a: TypeCode, b: TypeCode) => (typeOrder.get(a) ?? 99) - (typeOrder.get(b) ?? 99);

export type RepresentativeSummary =
  | { state: "NONE" }
  | { state: "NO_REPRESENTATIVE"; diagnosisId: string; completedAt: string }
  | {
      state: "DIAGNOSED";
      diagnosisId: string;
      completedAt: string;
      /** 공동 대표면 여러 개, 유형 번호 순 (PLAN D-5) */
      types: TypeCode[];
      displayScore: number;
      confidence: ConfidenceLevel | null;
      strengthLine: string;
    };

export function summarizeRepresentative(latest: DiagnosisRecord | null): RepresentativeSummary {
  if (!latest) return { state: "NONE" };
  const { result } = latest;
  if (result.representativeTypes.length === 0) {
    return { state: "NO_REPRESENTATIVE", diagnosisId: latest.id, completedAt: latest.completedAt };
  }
  const types = [...result.representativeTypes].sort(byTypeNumber);
  const top = result.ranking[0];
  const insights = generateInsights(result, { strengths: 1 });
  const fallback = INVESTMENT_TYPES.find((t) => t.code === types[0])?.description ?? "";
  return {
    state: "DIAGNOSED",
    diagnosisId: latest.id,
    completedAt: latest.completedAt,
    types,
    displayScore: top?.displayScore ?? 0,
    confidence: result.confidence?.level ?? null,
    strengthLine: insights.strengths[0]?.text ?? fallback,
  };
}

export interface HistoryEntry {
  id: string;
  completedAt: string;
  types: TypeCode[];
  /** 1위 표시 점수. 점수가 계산된 유형이 없으면 null */
  topScore: number | null;
}

export interface TypeChange {
  typeCode: TypeCode;
  name: string;
  /** 최근 진단 표시 점수 (점수 없음이면 null) */
  latest: number | null;
  /** 직전 진단 대비 표시 점수 변화 (둘 중 하나라도 없으면 null) */
  delta: number | null;
}

export interface GrowthSummary {
  totalPlays: number;
  completedChallenges: number;
  latestScore: number | null;
  /** 최신순 */
  entries: HistoryEntry[];
  /** 진단 2회 이상일 때만 */
  typeChanges: TypeChange[] | null;
}

const displayOf = (record: DiagnosisRecord | undefined, code: TypeCode): number | null =>
  record?.result.ranking.find((r) => r.typeCode === code)?.displayScore ?? null;

export function summarizeGrowth(diagnoses: readonly DiagnosisRecord[], completedChallenges = 0): GrowthSummary {
  const latest = diagnoses[diagnoses.length - 1];
  const previous = diagnoses[diagnoses.length - 2];
  return {
    totalPlays: diagnoses.length,
    completedChallenges,
    latestScore: latest?.result.ranking[0]?.displayScore ?? null,
    entries: [...diagnoses].reverse().map((d) => ({
      id: d.id,
      completedAt: d.completedAt,
      types: [...d.result.representativeTypes].sort(byTypeNumber),
      topScore: d.result.ranking[0]?.displayScore ?? null,
    })),
    typeChanges:
      diagnoses.length < 2
        ? null
        : INVESTMENT_TYPES.map((t) => {
            const now = displayOf(latest, t.code);
            const before = displayOf(previous, t.code);
            return { typeCode: t.code, name: t.name, latest: now, delta: now !== null && before !== null ? now - before : null };
          }),
  };
}

const briefings = BriefingListSchema.safeParse(briefingsJson);

/** 날짜(KST 일련번호) 기반 가상 시장 브리핑 1개. 데이터가 잘못되었으면 null */
export function pickBriefing(daySerial: number): Briefing | null {
  if (!briefings.success) return null;
  return pickByDaySerial(briefings.data, daySerial);
}
