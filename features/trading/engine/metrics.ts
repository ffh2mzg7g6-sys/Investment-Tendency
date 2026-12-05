/**
 * 평가 지표 (SPEC 8장). 평가 시 수수료는 반영하지 않는다.
 */
import type { Position } from "@/types/trading";

/** 총자산 = 보유 현금 + 현재 가격 × 보유 수량 */
export function calcTotalEquity(position: Position, price: number): number {
  return position.cash + price * position.qty;
}

/** 투자 중인 금액(평가 금액) = 현재 가격 × 보유 수량 */
export function calcPositionValue(position: Position, price: number): number {
  return price * position.qty;
}

/** 투자 비중 = 현재 가격 × 보유 수량 ÷ 총자산 (0~1) */
export function calcWeight(position: Position, price: number): number {
  const equity = calcTotalEquity(position, price);
  return equity > 0 ? (price * position.qty) / equity : 0;
}

/** 평가손익 = (현재 가격 − 평균 매입 단가) × 보유 수량, 원 단위 반올림 */
export function calcUnrealizedPnl(position: Position, price: number): number {
  if (position.qty === 0) return 0;
  return Math.round((price - position.avgPrice) * position.qty);
}

/** 수익률 = (총자산 − 초기 자금) ÷ 초기 자금 × 100 */
export function calcReturnPct(equity: number, initialCapital: number): number {
  return ((equity - initialCapital) / initialCapital) * 100;
}

/** 최대 낙폭: 각 시점까지의 최고 자산 대비 가장 큰 하락 비율 (%, 0 이상) */
export function calcMaxDrawdownPct(equityCurve: readonly number[]): number {
  let peak = -Infinity;
  let mdd = 0;
  for (const equity of equityCurve) {
    if (equity > peak) peak = equity;
    if (peak > 0) mdd = Math.max(mdd, (peak - equity) / peak);
  }
  return mdd * 100;
}
