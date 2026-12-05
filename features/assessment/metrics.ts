/**
 * 보조 지표와 관망 전략 분석 (SPEC 9장 "보조 지표", PLAN 6.4).
 * 매매 결과는 simulatePath가 돌려준 RoundResult에서만 읽는다.
 */
import type { RoundMetrics, WatchAnalysis } from "@/types/assessment";
import type { Action, RoundResult } from "@/types/trading";

const isBuy = (a: Action) => a === "BUY_50" || a === "BUY_100";
const isSell = (a: Action) => a === "SELL_50" || a === "SELL_ALL";

const mean = (values: readonly number[]): number | null =>
  values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;

/**
 * 사이클 = 보유 0 → 매수 → … → 보유 0. 자동 청산으로 끝난 사이클도 포함한다 (PLAN D-6).
 * 실현손익 = 사이클 내 매도 금액 − 매수 금액 − 수수료 합.
 */
export function realizedCycles(result: RoundResult): number[] {
  const pnls: number[] = [];
  let open: { buy: number; sell: number; fee: number } | null = null;
  for (const r of result.records) {
    if (isBuy(r.action)) {
      open ??= { buy: 0, sell: 0, fee: 0 };
      open.buy += r.amount;
      open.fee += r.fee;
    } else if (isSell(r.action) && open) {
      open.sell += r.amount;
      open.fee += r.fee;
      if (r.qtyAfter === 0) {
        pnls.push(open.sell - open.buy - open.fee);
        open = null;
      }
    }
  }
  const s = result.settlement;
  if (open && s.qty > 0) {
    open.sell += s.amount;
    open.fee += s.fee;
    pnls.push(open.sell - open.buy - open.fee);
  }
  return pnls;
}

export function computeRoundMetrics(result: RoundResult): RoundMetrics {
  const { records, weights, priceReturns } = result;
  const cycles = realizedCycles(result);
  const winningCycles = cycles.filter((p) => p > 0).length;

  const downIdx = priceReturns.flatMap((r, i) => (r < 0 ? [i] : []));
  const upIdx = priceReturns.flatMap((r, i) => (r > 0 ? [i] : []));

  let flipCount = 0;
  for (let i = 1; i < records.length; i += 1) {
    const prev = records[i - 1]!.action;
    const cur = records[i]!.action;
    if ((isBuy(prev) && isSell(cur)) || (isSell(prev) && isBuy(cur))) flipCount += 1;
  }

  return {
    finalEquity: result.finalEquity,
    returnPct: result.returnPct,
    mddPct: result.mddPct,
    winRate: cycles.length === 0 ? null : winningCycles / cycles.length,
    closedCycles: cycles.length,
    winningCycles,
    tradeCount: result.buyCount + result.sellCount,
    buyCount: result.buyCount,
    sellCount: result.sellCount,
    holdingTurns: weights.filter((w) => w > 0).length,
    avgWeight: mean(weights) ?? 0,
    downTurns: downIdx.length,
    downTurnAvgWeight: mean(downIdx.map((i) => weights[i]!)),
    reducedBeforeDropTurns: downIdx.filter((i) => isSell(records[i]!.action)).length,
    upTurns: upIdx.length,
    upTurnAvgWeight: mean(upIdx.map((i) => weights[i]!)),
    flipCount,
    totalFees: records.reduce((sum, r) => sum + r.fee, 0) + result.settlement.fee,
  };
}

/**
 * 관망 전략 분석: 체결 가격 p_0..p_5 기준
 * - 놓친 상승폭 = max_{i<j} (p_j ÷ p_i − 1)
 * - 피한 하락폭 = max_{i<j} (1 − p_j ÷ p_i)
 */
export function computeWatchAnalysis(prices: readonly number[]): WatchAnalysis {
  let low = prices[0]!;
  let high = prices[0]!;
  let rise = 0;
  let drop = 0;
  for (const p of prices.slice(1)) {
    rise = Math.max(rise, p / low - 1);
    drop = Math.max(drop, 1 - p / high);
    low = Math.min(low, p);
    high = Math.max(high, p);
  }
  return {
    missedRisePct: rise * 100,
    avoidedDropPct: drop * 100,
    periodReturnPct: (prices[prices.length - 1]! / prices[0]! - 1) * 100,
  };
}
