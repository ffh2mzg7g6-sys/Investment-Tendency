/**
 * 점수 R·K·T와 강점 점수 (SPEC 9장 "점수 3종", PLAN 6.2).
 */
import { assessmentConfig, type AssessmentConfig } from "@/config/assessment";
import type { PathSet, PathStats, RoundScores } from "@/types/assessment";

/** 실수 비교 허용 오차 */
const EPS = 1e-9;

/**
 * 중간 순위 백분위: 100 × (나쁜 쪽 개수 + 0.5 × 같은 개수) ÷ N.
 * higherIsBetter=false면 값이 낮을수록 좋은 것으로 센다.
 */
export function midrankPercentile(value: number, values: readonly number[], higherIsBetter = true): number {
  if (values.length === 0) throw new Error("비교할 값이 없어요");
  let worse = 0;
  let same = 0;
  for (const v of values) {
    if (Math.abs(v - value) < EPS) same += 1;
    else if (higherIsBetter ? v < value : v > value) worse += 1;
  }
  return (100 * (worse + 0.5 * same)) / values.length;
}

/** 방향 대응 지수 T_raw = Σ (w_t − 0.5) × sign(r_t). sign(0) = 0 */
export function timingRaw(weights: readonly number[], priceReturns: readonly number[]): number {
  let sum = 0;
  weights.forEach((w, i) => {
    sum += (w - 0.5) * Math.sign(priceReturns[i] ?? 0);
  });
  return sum;
}

/** 평균 비중이 사용자와 ±band 이내인 경로. 기본 범위에서 부족하면 넓힌다 (PLAN D-13) */
export function riskComparisonSet(
  user: PathStats,
  paths: readonly PathStats[],
  config: AssessmentConfig = assessmentConfig,
): { band: number; paths: PathStats[] } {
  const { primary, expanded, minPathsInBand } = config.exposureBand;
  const within = (band: number) => paths.filter((p) => Math.abs(p.avgWeight - user.avgWeight) <= band + EPS);
  const narrow = within(primary);
  if (narrow.length >= minPathsInBand) return { band: primary, paths: narrow };
  const wide = within(expanded);
  // 넓혀도 비어 있을 수는 없지만(사용자 경로 포함), 외부에서 만든 집합에 대비한다
  return { band: expanded, paths: wide.length > 0 ? wide : [user] };
}

export function strengthScore(r: number, k: number, t: number, config: AssessmentConfig = assessmentConfig): number {
  const w = config.weights;
  return r * w.return + k * w.risk + t * w.timing;
}

/** 사용자 경로의 R·K·T와 강점 점수 */
export function scorePath(user: PathStats, set: PathSet, config: AssessmentConfig = assessmentConfig): RoundScores {
  const paths = set.paths;
  const returnScore = midrankPercentile(
    user.returnPct,
    paths.map((p) => p.returnPct),
    true,
  );
  const risk = riskComparisonSet(user, paths, config);
  const riskScore = midrankPercentile(
    user.mddPct,
    risk.paths.map((p) => p.mddPct),
    false,
  );
  const timingScore = midrankPercentile(
    user.timingRaw,
    paths.map((p) => p.timingRaw),
    true,
  );
  const strength = strengthScore(returnScore, riskScore, timingScore, config);
  return {
    returnScore,
    riskScore,
    timingScore,
    strengthScore: strength,
    displayScore: Math.round(strength),
    pathCount: paths.length,
    riskBand: risk.band,
    riskPathCount: risk.paths.length,
    timingRaw: user.timingRaw,
  };
}
