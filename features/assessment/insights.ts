/**
 * 개인화 설명 생성 (SPEC 9장, PLAN 6.5).
 * data/copy 템플릿 중 근거 수치가 있는 문장만 골라 실제 기록 수치로 채운다.
 */
import { assessmentConfig } from "@/config/assessment";
import {
  improvementTemplates,
  noteTemplates,
  strengthTemplates,
  summaryTemplates,
  typeDescriptionTemplates,
  type ResultFacts,
  type RoundFacts,
  type SentenceTemplate,
} from "@/data/copy/templates";
import { INVESTMENT_TYPES } from "@/data/types";
import type { AssessmentResult, Insight, RoundAnalysis, TypeCode } from "@/types/assessment";

/** 문장에 실제 수치가 들어 있는지 (안전장치) */
const hasNumber = (text: string) => /\d/.test(text);

function typeInfo(code: TypeCode) {
  const t = INVESTMENT_TYPES.find((x) => x.code === code);
  return t ?? { name: code, description: "투자 유형" };
}

function render<F>(
  templates: readonly SentenceTemplate<F>[],
  facts: F,
  typeCode: TypeCode | null,
): Insight[] {
  return [...templates]
    .sort((a, b) => a.priority - b.priority)
    .filter((t) => t.when(facts))
    .map((t) => ({ id: t.id, kind: t.kind, typeCode, text: t.render(facts) }))
    .filter((i) => hasNumber(i.text));
}

export interface InsightLimits {
  /** 기본 2 (무료 분석 "대표 강점 1~2개") */
  strengths?: number;
  /** 기본 1 (무료 분석 "개선할 점 1개") */
  improvements?: number;
}

export interface Insights {
  summary: Insight[];
  typeDescriptions: Insight[];
  strengths: Insight[];
  improvements: Insight[];
  /** 관망 전략·진단 데이터 부족 라운드 안내 */
  notes: Insight[];
}

export function generateInsights(result: AssessmentResult, limits: InsightLimits = {}): Insights {
  const rankOf = new Map(result.ranking.map((r) => [r.typeCode, r.rank]));
  const factsFor = (round: RoundAnalysis): RoundFacts => {
    const info = typeInfo(round.typeCode);
    return {
      typeName: info.name,
      typeDescription: info.description,
      round,
      rank: rankOf.get(round.typeCode) ?? null,
      insufficientThreshold: assessmentConfig.insufficientDataAvgWeight,
    };
  };

  const byCode = new Map(result.rounds.map((r) => [r.typeCode, r]));
  // 강점은 높은 순위부터, 개선할 점은 낮은 점수부터
  const rankedRounds = result.ranking.map((r) => byCode.get(r.typeCode)!);
  const lowestFirst = [...rankedRounds].reverse();
  const excludedRounds = result.rounds.filter((r) => r.status !== "SCORED");

  const resultFacts: ResultFacts = {
    result,
    representativeNames: result.representativeTypes.map((c) => typeInfo(c).name),
    topScore: result.ranking[0]?.strengthScore ?? null,
    scoredCount: result.ranking.length,
  };

  const strengths = rankedRounds.flatMap((r) => render(strengthTemplates, factsFor(r), r.typeCode));
  const improvements = lowestFirst.flatMap((r) => render(improvementTemplates, factsFor(r), r.typeCode));

  return {
    summary: render(summaryTemplates, resultFacts, null),
    typeDescriptions: [...rankedRounds, ...excludedRounds].flatMap((r) =>
      render(typeDescriptionTemplates, factsFor(r), r.typeCode),
    ),
    strengths: strengths.slice(0, limits.strengths ?? 2),
    improvements: improvements.slice(0, limits.improvements ?? 1),
    notes: excludedRounds.flatMap((r) => render(noteTemplates, factsFor(r), r.typeCode)),
  };
}
