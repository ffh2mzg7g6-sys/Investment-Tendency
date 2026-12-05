/**
 * 진단 데이터 판정·순위·대표 성향·신뢰도 (SPEC 9장, PLAN 6.3, D-5·D-12·D-22).
 */
import { assessmentConfig, type AssessmentConfig } from "@/config/assessment";
import { INVESTMENT_TYPES } from "@/data/types";
import type {
  Confidence,
  ConfidenceLevel,
  CumulativeScore,
  PriorAssessment,
  RankedType,
  RoundStatus,
  TypeCode,
} from "@/types/assessment";

/** 매수 0회 → WATCH, 평균 비중 < 20% → INSUFFICIENT, 그 외 SCORED */
export function judgeRoundStatus(
  buyCount: number,
  avgWeight: number,
  config: AssessmentConfig = assessmentConfig,
): RoundStatus {
  if (buyCount === 0) return "WATCH";
  if (avgWeight < config.insufficientDataAvgWeight) return "INSUFFICIENT";
  return "SCORED";
}

/** 유형 번호 순서 (데이터에 없는 유형은 뒤로) */
function typeOrder(code: TypeCode): number {
  const i = INVESTMENT_TYPES.findIndex((t) => t.code === code);
  return i === -1 ? Number.MAX_SAFE_INTEGER : i;
}

/**
 * 정수로 반올림한 점수 기준 공동 순위 (1, 1, 3 …).
 * 같은 순위 안에서는 유형 번호 순서로 나열한다.
 */
export function rankTypes(entries: readonly { typeCode: TypeCode; strengthScore: number }[]): RankedType[] {
  const sorted = entries
    .map((e) => ({ typeCode: e.typeCode, strengthScore: e.strengthScore, displayScore: Math.round(e.strengthScore) }))
    .sort((a, b) => b.displayScore - a.displayScore || typeOrder(a.typeCode) - typeOrder(b.typeCode));
  return sorted.map((e) => ({
    ...e,
    rank: 1 + sorted.filter((o) => o.displayScore > e.displayScore).length,
  }));
}

/** SCORED 유형이 2개 미만이면 대표 성향 없음. 1위 동점이면 모두 공동 대표 */
export function pickRepresentatives(
  ranking: readonly RankedType[],
  config: AssessmentConfig = assessmentConfig,
): TypeCode[] {
  if (ranking.length < config.minScoredTypesForRepresentative) return [];
  return ranking.filter((r) => r.rank === 1).map((r) => r.typeCode);
}

const LEVELS: ConfidenceLevel[] = ["LOW", "MEDIUM", "HIGH"];

export function levelFromGap(gap: number, config: AssessmentConfig = assessmentConfig): ConfidenceLevel {
  if (gap > config.confidence.highAbove) return "HIGH";
  if (gap >= config.confidence.mediumFrom) return "MEDIUM";
  return "LOW";
}

/**
 * 진단 신뢰도. gap = 1위 − 2위 표시 점수.
 * 이번 진단 포함 누적 3회 이상이고 같은 유형이 1위를 2회 이상 했으면 한 단계 올린다.
 * 공동 1위였던 이전 회차는 해당 유형들이 각각 1위를 1회 한 것으로 센다.
 * 이번 회차가 1위 동점이면 "낮음"으로 둔다.
 */
export function computeConfidence(
  ranking: readonly RankedType[],
  representativeTypes: readonly TypeCode[],
  priors: readonly PriorAssessment[] = [],
  config: AssessmentConfig = assessmentConfig,
): Confidence | null {
  if (representativeTypes.length === 0) return null;
  const diagnosisCount = priors.length + 1;
  if (representativeTypes.length > 1) {
    return { level: "LOW", baseLevel: "LOW", gap: 0, boosted: false, diagnosisCount, topCount: 0 };
  }
  const top = representativeTypes[0]!;
  const gap = ranking[0]!.displayScore - ranking[1]!.displayScore;
  const baseLevel = levelFromGap(gap, config);
  const topCount = 1 + priors.filter((p) => p.representativeTypes.includes(top)).length;
  const { minDiagnoses, minTopCount } = config.confidence.boost;
  const boosted = diagnosisCount >= minDiagnoses && topCount >= minTopCount && baseLevel !== "HIGH";
  const level = boosted ? LEVELS[LEVELS.indexOf(baseLevel) + 1]! : baseLevel;
  return { level, baseLevel, gap, boosted, diagnosisCount, topCount };
}

/** 유형별 누적 평균 (SCORED 회차만). 이전 진단 순서대로, 이번 진단은 마지막 */
export function computeCumulative(
  scoreHistory: readonly Readonly<Record<TypeCode, number>>[],
): Record<TypeCode, CumulativeScore> {
  const out: Record<TypeCode, CumulativeScore> = {};
  for (const scores of scoreHistory) {
    for (const [code, score] of Object.entries(scores)) {
      const acc = (out[code] ??= { count: 0, sum: 0, mean: 0 });
      acc.count += 1;
      acc.sum += score;
      acc.mean = acc.sum / acc.count;
    }
  }
  return out;
}
