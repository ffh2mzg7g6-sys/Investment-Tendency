/**
 * 결과 리포트 문구 (SPEC 9장 "결과 표현 원칙", 10장).
 *
 * 규칙
 * - 수치가 들어가는 문장은 모두 실제 기록에서 계산한 값으로 채운다. 예시 수치를 넣지 않는다.
 * - 점수는 "이번 시뮬레이션에서 ○○ 강점 점수는 N점" 형식으로 쓴다. 적합 확률·실제 능력 단정 표현을 쓰지 않는다.
 * - 타이밍 관련 수치 옆에는 TIMING_NOTE를 함께 보여준다.
 * - 유형 이름 뒤에 조사를 바로 붙이지 않는다 (받침 여부가 유형마다 다르다).
 */
import type { RoundStatus, TypeCode } from "@/types/assessment";
import type { Action } from "@/types/trading";

export const ACTION_LABEL: Record<Action, string> = {
  BUY_50: "매수 50%",
  BUY_100: "매수 100%",
  HOLD: "관망",
  SELL_50: "50% 매도",
  SELL_ALL: "전량 매도",
};

export const EXCLUDED_STATUS_LABEL: Record<Exclude<RoundStatus, "SCORED">, string> = {
  WATCH: "관망 전략",
  INSUFFICIENT: "진단 데이터 부족",
};

export const SCORE_NOTE =
  "강점 점수는 같은 시장에서 가능한 모든 매매 경로와 비교한 이번 시뮬레이션의 상대 점수예요. 한 번의 짧은 테스트로 실제 투자 능력을 판단하지 않아요.";

export const TIMING_NOTE = "사후 가격 흐름에 대한 대응 결과이며, 미래 가격을 예측하는 능력을 뜻하지 않아요.";

export const RETAKE_GUIDE =
  "새로운 시장에서 다시 도전하면 이번 기록은 그대로 남고, 라운드마다 다른 시나리오로 새 기록을 만들어요.";

export const NO_REPRESENTATIVE_TITLE = "이번 테스트에서는 대표 유형을 정하기 어려웠어요";

export const PREMIUM_LOCKED_TEXT = "상세 분석은 잠겨 있어요. 잠금 해제 기능은 곧 열려요.";

/** 유형별 훈련 이름 (SPEC 11장) */
export const TRAINING_BY_TYPE: Record<TypeCode, string> = {
  TYPE_01: "개별주 기회 발굴 훈련",
  TYPE_02: "추세 포착 훈련",
  TYPE_03: "하락장 대응 훈련",
  TYPE_04: "변동성 대응 훈련",
};

const pct = (p: number) => `${p.toFixed(2)}%`;
const ratio = (w: number) => `${Math.round(w * 100)}%`;
const score = (n: number) => `${Math.round(n)}점`;

/* ───────── 투자 판단 특징 ───────── */

export interface TraitFacts {
  roundCount: number;
  decisions: number;
  trades: number;
  holds: number;
  avgWeight: number;
  downTurns: number;
  downTurnAvgWeight: number | null;
}

export function renderTraits(f: TraitFacts): string[] {
  if (f.decisions === 0) return [];
  const out = [`${f.decisions}번의 판단 중 매수·매도는 ${f.trades}번, 관망은 ${f.holds}번이었어요.`];
  const style =
    f.avgWeight >= 0.6
      ? "가격 흐름에 비중을 크게 싣는 편이었어요"
      : f.avgWeight <= 0.3
        ? "비중을 낮게 두고 신중하게 움직였어요"
        : "비중을 나눠 조절했어요";
  out.push(`${f.roundCount}개 라운드의 평균 투자 비중은 ${ratio(f.avgWeight)}로, ${style}.`);
  if (f.downTurns > 0 && f.downTurnAvgWeight !== null) {
    out.push(`가격이 내린 ${f.downTurns}번의 턴에서 평균 투자 비중은 ${ratio(f.downTurnAvgWeight)}였어요.`);
  }
  return out;
}

/* ───────── 대표 성향 미선정 ───────── */

export function renderNoRepresentativeReason(f: { scored: number; watch: number; insufficient: number; min: number }): string {
  const parts = [
    f.watch > 0 ? `매수 없이 관망한 라운드 ${f.watch}개` : null,
    f.insufficient > 0 ? `평균 투자 비중이 낮아 데이터가 부족한 라운드 ${f.insufficient}개` : null,
  ].filter(Boolean);
  const head = `점수를 계산한 유형이 ${f.scored}개로, 대표 유형을 정하는 데 필요한 ${f.min}개보다 적었어요.`;
  return parts.length > 0 ? `${head} (${parts.join(", ")})` : head;
}

/* ───────── 매수·매도 타이밍 ───────── */

export function renderTiming(f: { buys: number; roseAfterBuy: number; sells: number; fellAfterSell: number }): string[] {
  const out: string[] = [];
  if (f.buys > 0) out.push(`매수한 ${f.buys}번 중 ${f.roseAfterBuy}번은 다음 턴 가격이 올랐어요.`);
  if (f.sells > 0) out.push(`매도한 ${f.sells}번 중 ${f.fellAfterSell}번은 다음 턴 가격이 내렸어요.`);
  return out;
}

/* ───────── 반복 행동 ───────── */

export interface HabitFacts {
  decisions: number;
  topAction: { label: string; count: number } | null;
  flips: number;
  firstTurnBuyRounds: number;
  longestHoldStreak: number;
  buyAfterRise: number;
  sellAfterDrop: number;
}

export function renderHabits(f: HabitFacts): string[] {
  const out: string[] = [];
  if (f.topAction && f.topAction.count > 0) {
    out.push(`${f.decisions}번의 판단 중 가장 많이 고른 행동은 '${f.topAction.label}'로 ${f.topAction.count}번이에요.`);
  }
  if (f.firstTurnBuyRounds > 0) out.push(`${f.firstTurnBuyRounds}개 라운드에서 첫 판단부터 매수했어요.`);
  if (f.longestHoldStreak >= 3) out.push(`관망을 가장 길게 이어 간 것은 ${f.longestHoldStreak}턴 연속이에요.`);
  if (f.buyAfterRise >= 2) out.push(`가격이 오른 직후 매수한 경우가 ${f.buyAfterRise}번 있었어요.`);
  if (f.sellAfterDrop >= 2) out.push(`가격이 내린 직후 매도한 경우가 ${f.sellAfterDrop}번 있었어요.`);
  if (f.flips >= 1) out.push(`매수와 매도를 연달아 바꾼 횟수는 모두 ${f.flips}번이에요.`);
  return out;
}

/* ───────── 손실 ───────── */

export function renderMaxLoss(f: { typeName: string; turn: number; lossPct: number; weight: number; priceChangePct: number }): string {
  return `가장 크게 손실이 난 시점은 ${f.typeName} 라운드 ${f.turn}번째 판단 뒤예요. 투자 비중 ${ratio(f.weight)}에서 가격이 ${pct(f.priceChangePct)} 움직여 자산이 ${pct(f.lossPct)} 줄었어요.`;
}

/* ───────── 맞춤 훈련 추천 ───────── */

export function renderTrainingReason(
  f:
    | { kind: "LOWEST"; typeName: string; score: number }
    | { kind: "WATCH"; typeName: string; buyCount: number }
    | { kind: "INSUFFICIENT"; typeName: string; avgWeight: number },
  trainingName: string,
): string {
  switch (f.kind) {
    case "LOWEST":
      return `이번 시뮬레이션에서 ${f.typeName} 강점 점수가 ${score(f.score)}으로 가장 낮았어요. ${trainingName}으로 이 시장의 판단을 연습해 보세요.`;
    case "WATCH":
      return `${f.typeName} 라운드는 매수 ${f.buyCount}회로 관망해서 점수가 없어요. ${trainingName}으로 직접 사고파는 판단을 연습해 보세요.`;
    case "INSUFFICIENT":
      return `${f.typeName} 라운드는 평균 투자 비중이 ${ratio(f.avgWeight)}라 점수가 없어요. ${trainingName}으로 비중을 실어 판단하는 연습을 해 보세요.`;
  }
}
