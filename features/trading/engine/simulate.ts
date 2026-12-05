/**
 * 라운드 전체 시뮬레이션. 플레이 화면과 분석 엔진(비교 경로)이 같은 함수를 쓴다.
 */
import type { Action, RoundMeta, RoundResult, ResolvedScenario } from "@/types/trading";
import { engineConfigFor } from "./config";
import { TradingError } from "./errors";
import { applyAction } from "./order";
import { advanceTurn, createRoundState, settleRound } from "./round";

export interface SimulateOptions {
  /** 기록에 붙일 식별 정보. 시나리오 ID·버전·시드는 resolved에서 채운다 */
  meta?: Pick<Partial<RoundMeta>, "playId" | "round">;
}

/**
 * 행동 5개를 순서대로 체결하고 다음 가격을 공개한 뒤 최종 가격으로 자동 청산한다.
 * 실행할 수 없는 행동이 있으면 TradingError를 던진다.
 */
export function simulatePath(
  resolved: ResolvedScenario,
  actions: readonly Action[],
  options: SimulateOptions = {},
): RoundResult {
  const turnsPerRound = resolved.prices.length - 1;
  if (actions.length !== turnsPerRound) {
    throw new TradingError("INVALID_INPUT", `행동은 ${turnsPerRound}개여야 해요: ${actions.length}개`);
  }
  const config = engineConfigFor(resolved);
  let state = createRoundState({
    initialCapital: resolved.initialCapital,
    turnsPerRound,
    meta: {
      ...options.meta,
      scenarioId: resolved.scenarioId,
      scenarioVersion: resolved.scenarioVersion,
      seed: resolved.seed,
    },
  });

  actions.forEach((action, i) => {
    const newsIds = resolved.turns[i]!.news.map((n) => n.id);
    state = applyAction(state, action, resolved.prices[i]!, config, { newsIds }).state;
    state = advanceTurn(state, resolved.prices[i + 1]!);
  });
  state = settleRound(state, config);

  const settlement = state.settlement!;
  const priceReturns = resolved.prices.slice(1).map((p, i) => p / resolved.prices[i]! - 1);
  return {
    state,
    records: state.records,
    equityCurve: state.equityCurve,
    weights: state.records.map((r) => r.weightAfter),
    priceReturns,
    settlement,
    finalEquity: settlement.finalEquity,
    returnPct: settlement.returnPct,
    mddPct: settlement.mddPct,
    buyCount: state.records.filter((r) => r.action === "BUY_50" || r.action === "BUY_100").length,
    sellCount: state.records.filter((r) => r.action === "SELL_50" || r.action === "SELL_ALL").length,
  };
}
