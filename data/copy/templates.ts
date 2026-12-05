/**
 * 개인화 설명 문장 템플릿 (SPEC 9장 "개인화 설명 생성", PLAN 6.5).
 *
 * 규칙
 * - 모든 문장은 실제 기록 수치를 하나 이상 담는다. 근거 수치가 없으면 when이 false가 되어 출력하지 않는다.
 * - 적합 확률 표현("○○ 투자에 95% 적합")을 쓰지 않는다. "이번 시뮬레이션에서 ○○ 강점 점수는 N점" 형식을 쓴다.
 * - 타이밍 문장에는 사후에 관찰된 가격 흐름 기준이라고 밝힌다.
 * - 유형 이름 뒤에 조사를 바로 붙이지 않는다 (받침 여부가 유형마다 다르다).
 */
import type { AssessmentResult, Confidence, InsightKind, RoundAnalysis, RoundScores } from "@/types/assessment";

export interface RoundFacts {
  typeName: string;
  typeDescription: string;
  round: RoundAnalysis;
  /** SCORED 유형만 */
  rank: number | null;
  insufficientThreshold: number;
}

export interface ResultFacts {
  result: AssessmentResult;
  representativeNames: string[];
  topScore: number | null;
  scoredCount: number;
}

export interface SentenceTemplate<F> {
  id: string;
  kind: InsightKind;
  /** 낮을수록 먼저 고른다 */
  priority: number;
  when: (facts: F) => boolean;
  render: (facts: F) => string;
}

/** 점수 기준선 */
const HIGH_SCORE = 70;
const LOW_SCORE = 40;
const HIGH_WEIGHT = 0.6;
const LOW_WEIGHT = 0.3;

const num = (n: number) => n.toLocaleString("ko-KR");
const score = (n: number) => `${Math.round(n)}점`;
const weightPct = (w: number) => `${Math.round(w * 100)}%`;
const pct = (p: number) => `${p.toFixed(2)}%`;
const signedPct = (p: number) => `${p > 0 ? "+" : ""}${p.toFixed(2)}%`;

const CONFIDENCE_LABEL: Record<Confidence["level"], string> = { LOW: "낮음", MEDIUM: "보통", HIGH: "높음" };

const scored = (f: RoundFacts): RoundScores | null => (f.round.status === "SCORED" ? f.round.scores : null);

/** 매수 1회 후 매도 없이 끝까지 보유 (비중을 조절하지 않았다) */
const boughtAndHeld = (f: RoundFacts) => f.round.metrics.buyCount === 1 && f.round.metrics.sellCount === 0;
/** 첫 매수 판단 번호 (1..5) */
const firstBuyTurn = (f: RoundFacts) => f.round.actions.findIndex((a) => a === "BUY_50" || a === "BUY_100") + 1;

/** 결과 전체 요약 */
export const summaryTemplates: SentenceTemplate<ResultFacts>[] = [
  {
    id: "summary.representative",
    kind: "summary",
    priority: 0,
    when: (f) => f.representativeNames.length === 1 && f.topScore !== null,
    render: (f) => `이번 시뮬레이션에서 ${f.representativeNames[0]} 강점 점수가 ${score(f.topScore!)}으로 가장 높았어요.`,
  },
  {
    id: "summary.co_representative",
    kind: "summary",
    priority: 0,
    when: (f) => f.representativeNames.length > 1 && f.topScore !== null,
    render: (f) =>
      `이번 시뮬레이션에서 ${f.representativeNames.join(", ")} 유형의 강점 점수가 ${score(f.topScore!)}으로 같아 함께 1위예요.`,
  },
  {
    id: "summary.no_representative",
    kind: "summary",
    priority: 0,
    when: (f) => f.result.noRepresentativeReason === "NOT_ENOUGH_SCORED",
    render: (f) =>
      `점수를 계산한 유형이 ${f.scoredCount}개뿐이라 이번 테스트에서는 대표 유형을 정하기 어려웠어요. 새로운 시장에서 다시 도전해 보세요.`,
  },
  {
    id: "summary.confidence_gap",
    kind: "summary",
    priority: 1,
    when: (f) => f.result.confidence !== null && f.representativeNames.length === 1,
    render: (f) => {
      const c = f.result.confidence!;
      const base = `1위와 2위의 점수 차는 ${c.gap}점이에요.`;
      if (c.boosted) {
        return `${base} 누적 진단 ${c.diagnosisCount}번 중 같은 유형이 ${c.topCount}번 1위를 해서 진단 신뢰도는 ${CONFIDENCE_LABEL[c.level]}이에요.`;
      }
      return `${base} 진단 신뢰도는 ${CONFIDENCE_LABEL[c.level]}이에요.`;
    },
  },
  {
    id: "summary.confidence_tie",
    kind: "summary",
    priority: 1,
    when: (f) => f.result.confidence !== null && f.representativeNames.length > 1,
    render: (f) => `1위 점수가 같은 유형이 ${f.representativeNames.length}개라 진단 신뢰도는 낮음이에요.`,
  },
  {
    id: "summary.limit",
    kind: "summary",
    priority: 2,
    when: (f) => f.result.rounds.length > 0,
    render: (f) =>
      `이 결과는 ${f.result.rounds.length}개 가상 시장에서 내린 ${num(f.result.rounds.reduce((n, r) => n + r.actions.length, 0))}번의 판단에서 나왔고, 실제 투자 능력을 확정하지 않아요.`,
  },
];

/** 유형 설명 (라운드마다 1문장) */
export const typeDescriptionTemplates: SentenceTemplate<RoundFacts>[] = [
  {
    id: "type.scored",
    kind: "typeDescription",
    priority: 0,
    when: (f) => scored(f) !== null && f.rank !== null,
    render: (f) =>
      `${f.typeName} — ${f.typeDescription}이에요. 이번 시뮬레이션의 강점 점수는 ${score(scored(f)!.strengthScore)}으로 ${f.rank}위예요.`,
  },
  {
    id: "type.watch",
    kind: "typeDescription",
    priority: 0,
    when: (f) => f.round.status === "WATCH" && f.round.watch !== null,
    render: (f) =>
      `${f.typeName} — ${f.typeDescription}이에요. 이번 라운드는 매수 없이 관망해서 점수 대신 관망 전략으로 분석했어요(기간 가격 변화 ${signedPct(f.round.watch!.periodReturnPct)}).`,
  },
  {
    id: "type.insufficient",
    kind: "typeDescription",
    priority: 0,
    when: (f) => f.round.status === "INSUFFICIENT",
    render: (f) =>
      `${f.typeName} — ${f.typeDescription}이에요. 평균 투자 비중이 ${weightPct(f.round.metrics.avgWeight)}라 진단 데이터가 부족해요.`,
  },
];

/** 강점 (SCORED 라운드) */
export const strengthTemplates: SentenceTemplate<RoundFacts>[] = [
  {
    id: "strength.return_high",
    kind: "strength",
    priority: 0,
    when: (f) => (scored(f)?.returnScore ?? 0) >= HIGH_SCORE,
    render: (f) =>
      `${f.typeName} 라운드 수익률은 ${signedPct(f.round.metrics.returnPct)}로, 같은 시장에서 가능한 매매 경로 ${num(scored(f)!.pathCount)}개와 비교한 수익 성과 점수가 ${score(scored(f)!.returnScore)}이에요.`,
  },
  {
    id: "strength.reduced_before_drop",
    kind: "strength",
    priority: 1,
    when: (f) => scored(f) !== null && f.round.metrics.downTurns > 0 && f.round.metrics.reducedBeforeDropTurns > 0,
    render: (f) =>
      `가격이 내린 ${f.round.metrics.downTurns}번의 턴 중 ${f.round.metrics.reducedBeforeDropTurns}번은 미리 비중을 줄였어요.`,
  },
  {
    id: "strength.risk_high",
    kind: "strength",
    priority: 2,
    when: (f) => (scored(f)?.riskScore ?? 0) >= HIGH_SCORE,
    render: (f) =>
      `비슷한 비중으로 투자한 경로 ${num(scored(f)!.riskPathCount)}개와 비교해 최대 낙폭을 ${pct(f.round.metrics.mddPct)}로 관리해서 위험 관리 점수가 ${score(scored(f)!.riskScore)}이에요.`,
  },
  {
    id: "strength.timing_high",
    kind: "strength",
    priority: 3,
    when: (f) => (scored(f)?.timingScore ?? 0) >= HIGH_SCORE && !boughtAndHeld(f),
    render: (f) =>
      `사후에 관찰된 가격 흐름 기준으로, 오른 턴에 비중을 높이고 내린 턴에 낮춘 정도가 매매 타이밍 점수 ${score(scored(f)!.timingScore)}으로 나타났어요.`,
  },
  {
    // 비중을 조절하지 않은 라운드는 조절했다고 쓰지 않고 실제 행동을 설명한다
    id: "strength.timing_buy_and_hold",
    kind: "strength",
    priority: 3,
    when: (f) => (scored(f)?.timingScore ?? 0) >= HIGH_SCORE && boughtAndHeld(f),
    render: (f) =>
      `${f.typeName} 라운드에서는 ${firstBuyTurn(f)}번째 판단에 처음 매수한 뒤 끝까지 보유해 가격 흐름을 그대로 따라갔어요. 사후에 관찰된 가격 흐름 기준 매매 타이밍 점수는 ${score(scored(f)!.timingScore)}이에요.`,
  },
  {
    id: "strength.low_drop_exposure",
    kind: "strength",
    priority: 4,
    when: (f) =>
      scored(f) !== null && f.round.metrics.downTurnAvgWeight !== null && f.round.metrics.downTurnAvgWeight <= LOW_WEIGHT,
    render: (f) =>
      `가격이 내린 ${f.round.metrics.downTurns}번의 턴에는 평균 투자 비중을 ${weightPct(f.round.metrics.downTurnAvgWeight!)}로 낮게 유지했어요.`,
  },
  {
    id: "strength.rode_rise",
    kind: "strength",
    priority: 5,
    when: (f) =>
      scored(f) !== null && f.round.metrics.upTurnAvgWeight !== null && f.round.metrics.upTurnAvgWeight >= HIGH_WEIGHT,
    render: (f) =>
      `가격이 오른 ${f.round.metrics.upTurns}번의 턴에는 평균 ${weightPct(f.round.metrics.upTurnAvgWeight!)} 비중으로 상승 흐름을 함께했어요.`,
  },
  {
    id: "strength.win_rate",
    kind: "strength",
    priority: 6,
    when: (f) => scored(f) !== null && f.round.metrics.winRate !== null && f.round.metrics.winRate >= 0.5,
    render: (f) =>
      `마무리한 매매 ${f.round.metrics.closedCycles}번 중 ${f.round.metrics.winningCycles}번은 수수료를 빼고도 이익이었어요.`,
  },
];

/** 개선할 점 (SCORED 라운드) */
export const improvementTemplates: SentenceTemplate<RoundFacts>[] = [
  {
    id: "improve.drop_exposure",
    kind: "improvement",
    priority: 0,
    when: (f) =>
      scored(f) !== null && f.round.metrics.downTurnAvgWeight !== null && f.round.metrics.downTurnAvgWeight >= HIGH_WEIGHT,
    render: (f) =>
      `${f.typeName} 라운드에서 가격이 내린 ${f.round.metrics.downTurns}번의 턴에 평균 투자 비중이 ${weightPct(f.round.metrics.downTurnAvgWeight!)}였어요. 하락 신호가 보이면 비중을 나눠 줄이는 연습을 해 보세요.`,
  },
  {
    id: "improve.risk_low",
    kind: "improvement",
    priority: 1,
    when: (f) => scored(f) !== null && scored(f)!.riskScore < LOW_SCORE,
    render: (f) =>
      `비슷한 비중으로 투자한 경로들보다 최대 낙폭(${pct(f.round.metrics.mddPct)})이 커서 ${f.typeName} 라운드 위험 관리 점수가 ${score(scored(f)!.riskScore)}이에요.`,
  },
  {
    id: "improve.timing_low",
    kind: "improvement",
    priority: 2,
    when: (f) => scored(f) !== null && scored(f)!.timingScore < LOW_SCORE,
    render: (f) =>
      `사후에 관찰된 가격 흐름 기준으로 ${f.typeName} 라운드 매매 타이밍 점수는 ${score(scored(f)!.timingScore)}이에요. 오른 턴과 내린 턴의 비중을 돌아보세요.`,
  },
  {
    id: "improve.flips",
    kind: "improvement",
    priority: 3,
    when: (f) => scored(f) !== null && f.round.metrics.flipCount >= 2,
    render: (f) =>
      `매수와 매도를 연달아 바꾼 횟수가 ${f.round.metrics.flipCount}번이고, 수수료로 ${num(f.round.metrics.totalFees)}원이 나갔어요.`,
  },
  {
    id: "improve.missed_rise",
    kind: "improvement",
    priority: 4,
    when: (f) =>
      scored(f) !== null && f.round.metrics.upTurnAvgWeight !== null && f.round.metrics.upTurnAvgWeight <= LOW_WEIGHT,
    render: (f) =>
      `가격이 오른 ${f.round.metrics.upTurns}번의 턴에 평균 투자 비중이 ${weightPct(f.round.metrics.upTurnAvgWeight!)}에 그쳤어요.`,
  },
  {
    id: "improve.win_rate_low",
    kind: "improvement",
    priority: 5,
    when: (f) => scored(f) !== null && f.round.metrics.winRate !== null && f.round.metrics.winRate < 0.5,
    render: (f) =>
      `마무리한 매매 ${f.round.metrics.closedCycles}번 중 수수료를 빼고 이익이 난 것은 ${f.round.metrics.winningCycles}번이에요.`,
  },
];

/** 순위에서 제외된 라운드 안내 */
export const noteTemplates: SentenceTemplate<RoundFacts>[] = [
  {
    id: "note.watch",
    kind: "note",
    priority: 0,
    when: (f) =>
      f.round.status === "WATCH" &&
      f.round.watch !== null &&
      (f.round.watch.missedRisePct > 0 || f.round.watch.avoidedDropPct > 0),
    render: (f) => {
      // 0인 값은 근거가 아니므로 문장에 넣지 않는다
      const { missedRisePct: rise, avoidedDropPct: drop } = f.round.watch!;
      const parts = [
        rise > 0 ? `놓친 상승폭은 최대 ${pct(rise)}` : null,
        drop > 0 ? `피한 하락폭은 최대 ${pct(drop)}` : null,
      ].filter(Boolean);
      return `${f.typeName} 라운드는 관망 전략으로, ${parts.join(", ")}예요.`;
    },
  },
  {
    id: "note.insufficient",
    kind: "note",
    priority: 0,
    when: (f) => f.round.status === "INSUFFICIENT",
    render: (f) =>
      `${f.typeName} 라운드는 평균 투자 비중이 ${weightPct(f.round.metrics.avgWeight)}로 ${weightPct(f.insufficientThreshold)} 미만이라 점수를 계산하지 않았어요.`,
  },
];
