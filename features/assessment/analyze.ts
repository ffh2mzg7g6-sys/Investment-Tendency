/**
 * 라운드 분석과 진단 결과 (SPEC 9장).
 * 결제·광고 여부는 입력에 없으므로 점수에 영향을 줄 수 없다.
 */
import { assessmentConfig, type AssessmentConfig } from "@/config/assessment";
import { typeForScenario } from "@/data/types";
import { simulatePath } from "@/features/trading/engine";
import type { AssessmentResult, PriorAssessment, RoundAnalysis, TypeCode } from "@/types/assessment";
import type { Action, ResolvedScenario } from "@/types/trading";
import { computeConfidence, computeCumulative, judgeRoundStatus, pickRepresentatives, rankTypes } from "./judge";
import { computeRoundMetrics, computeWatchAnalysis } from "./metrics";
import { enumeratePaths, summarizePath } from "./paths";
import { scorePath } from "./scores";

export interface RoundInput {
  resolved: ResolvedScenario;
  /** 사용자가 고른 행동 5개 */
  actions: readonly Action[];
  /** 생략하면 시나리오 유형으로 정한다 (stock → TYPE_01 …) */
  typeCode?: TypeCode;
}

export function analyzeRound(input: RoundInput, config: AssessmentConfig = assessmentConfig): RoundAnalysis {
  const { resolved, actions } = input;
  const result = simulatePath(resolved, actions);
  const metrics = computeRoundMetrics(result);
  const status = judgeRoundStatus(result.buyCount, metrics.avgWeight, config);

  let scores = null;
  if (status === "SCORED") {
    const user = summarizePath(result, actions);
    scores = scorePath(user, enumeratePaths(resolved), config);
  }

  return {
    typeCode: input.typeCode ?? typeForScenario(resolved.scenarioType).code,
    scenarioId: resolved.scenarioId,
    scenarioVersion: resolved.scenarioVersion,
    seed: resolved.seed,
    actions: [...actions],
    status,
    scores,
    metrics,
    watch: status === "WATCH" ? computeWatchAnalysis(resolved.prices) : null,
  };
}

/** 이미 분석한 라운드들로 순위·대표 성향·신뢰도·누적 평균을 만든다 */
export function buildAssessmentResult(
  rounds: readonly RoundAnalysis[],
  priors: readonly PriorAssessment[] = [],
  config: AssessmentConfig = assessmentConfig,
): AssessmentResult {
  const codes = rounds.map((r) => r.typeCode);
  if (new Set(codes).size !== codes.length) {
    throw new Error(`한 진단에 같은 유형의 라운드가 두 번 있어요: ${codes.join(", ")}`);
  }

  const scoreByType: Record<TypeCode, number> = {};
  const excluded: AssessmentResult["excluded"] = [];
  for (const r of rounds) {
    if (r.status === "SCORED") scoreByType[r.typeCode] = r.scores!.strengthScore;
    else excluded.push({ typeCode: r.typeCode, status: r.status });
  }

  const ranking = rankTypes(Object.entries(scoreByType).map(([typeCode, strengthScore]) => ({ typeCode, strengthScore })));
  const representativeTypes = pickRepresentatives(ranking, config);
  const scored = Object.values(scoreByType);

  return {
    rounds: [...rounds],
    ranking,
    excluded,
    representativeTypes,
    noRepresentativeReason: representativeTypes.length === 0 ? "NOT_ENOUGH_SCORED" : null,
    confidence: computeConfidence(ranking, representativeTypes, priors, config),
    overallScore: scored.length === 0 ? null : scored.reduce((a, b) => a + b, 0) / scored.length,
    scoreByType,
    cumulative: computeCumulative([...priors.map((p) => p.scoreByType), scoreByType]),
  };
}

/**
 * 진단 1회 분석.
 * @param priors 이전 진단 결과 (오래된 순). 신뢰도 누적 규칙과 누적 평균에 쓴다
 */
export function analyzeAssessment(
  rounds: readonly RoundInput[],
  priors: readonly PriorAssessment[] = [],
  config: AssessmentConfig = assessmentConfig,
): AssessmentResult {
  return buildAssessmentResult(
    rounds.map((r) => analyzeRound(r, config)),
    priors,
    config,
  );
}
