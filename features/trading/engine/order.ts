/**
 * 주문 수량 계산과 체결 (SPEC 8장 "매매 규칙", "행동별 계산").
 */
import type { Action, ActionQuote, EngineConfig, Position, RoundState, TradeRecord } from "@/types/trading";
import { ACTIONS } from "@/types/trading";
import { defaultEngineConfig } from "./config";
import { TradingError } from "./errors";
import { calcWeight } from "./metrics";

/** 수수료율을 정수 비율로 바꿔 계산해 부동소수 오차로 절사 결과가 1원 어긋나는 일을 막는다 */
const FEE_SCALE = 100_000_000;

export function assertPrice(price: number): void {
  if (!Number.isSafeInteger(price) || price <= 0) {
    throw new TradingError("INVALID_PRICE", `체결 가격은 양의 정수 원이어야 해요: ${price}`);
  }
}

function assertConfig(config: EngineConfig): void {
  const { feeRate, buyHalfRatio, sellHalfRatio } = config;
  if (!(feeRate >= 0 && feeRate < 1) || !(buyHalfRatio > 0 && buyHalfRatio <= 1) || !(sellHalfRatio > 0 && sellHalfRatio <= 1)) {
    throw new TradingError("INVALID_INPUT", "엔진 설정값이 올바르지 않아요");
  }
}

/** fee = floor(체결금액 × feeRate) */
export function calcFee(amount: number, feeRate: number): number {
  const scaledRate = Math.round(feeRate * FEE_SCALE);
  const scaled = amount * scaledRate;
  if (!Number.isSafeInteger(scaled)) {
    throw new TradingError("INVALID_INPUT", `수수료를 정확히 계산할 수 없는 금액이에요: ${amount}`);
  }
  return Math.floor(scaled / FEE_SCALE);
}

/**
 * 예산 안에서 살 수 있는 최대 정수 수량.
 * qty = floor(budget / (price × (1 + feeRate))), 이후 qty × price + fee > budget이면 1씩 줄인다.
 * 매수 100%는 budget = cash, 매수 50%는 budget = floor(cash × 0.5) (PLAN D-9).
 */
export function calcBuyQty(budget: number, price: number, feeRate: number): number {
  let qty = Math.floor(budget / (price * (1 + feeRate)));
  while (qty > 0 && qty * price + calcFee(qty * price, feeRate) > budget) qty -= 1;
  return Math.max(qty, 0);
}

/** 포지션 기준 행동 미리보기. 단계(phase)는 보지 않는다 */
export function quoteAction(
  position: Position,
  action: Action,
  price: number,
  config: EngineConfig = defaultEngineConfig,
): ActionQuote {
  assertPrice(price);
  assertConfig(config);
  const { cash, qty: holding } = position;
  const base = { action, price, cashAfter: cash, qtyAfter: holding };

  if (action === "HOLD") {
    return { ...base, available: true, reason: null, qty: 0, amount: 0, fee: 0, cashChange: 0 };
  }

  if (action === "BUY_50" || action === "BUY_100") {
    const budget = action === "BUY_100" ? cash : Math.floor(cash * config.buyHalfRatio);
    const qty = calcBuyQty(budget, price, config.feeRate);
    if (qty === 0) {
      return { ...base, available: false, reason: "NO_CASH", qty: 0, amount: 0, fee: 0, cashChange: 0 };
    }
    const amount = qty * price;
    const fee = calcFee(amount, config.feeRate);
    const cashChange = -(amount + fee);
    return {
      ...base,
      available: true,
      reason: null,
      qty,
      amount,
      fee,
      cashChange,
      cashAfter: cash + cashChange,
      qtyAfter: holding + qty,
    };
  }

  // SELL_50 / SELL_ALL
  if (holding === 0) {
    return { ...base, available: false, reason: "NO_HOLDING", qty: 0, amount: 0, fee: 0, cashChange: 0 };
  }
  const qty = action === "SELL_ALL" ? holding : Math.floor(holding * config.sellHalfRatio);
  if (action === "SELL_50" && holding < 2) {
    return { ...base, available: false, reason: "LESS_THAN_2", qty: 0, amount: 0, fee: 0, cashChange: 0 };
  }
  const amount = qty * price;
  const fee = calcFee(amount, config.feeRate);
  const cashChange = amount - fee;
  return {
    ...base,
    available: true,
    reason: null,
    qty,
    amount,
    fee,
    cashChange,
    cashAfter: cash + cashChange,
    qtyAfter: holding - qty,
  };
}

/** 미리보기대로 체결한 새 포지션. 평균 단가는 수수료 제외 체결가의 가중평균 */
export function fillPosition(position: Position, quote: ActionQuote): Position {
  if (!quote.available) {
    throw new TradingError(quote.reason ?? "INVALID_INPUT", `실행할 수 없는 행동이에요: ${quote.action} (${quote.reason})`);
  }
  let avgPrice = position.avgPrice;
  if (quote.action === "BUY_50" || quote.action === "BUY_100") {
    avgPrice = (position.avgPrice * position.qty + quote.price * quote.qty) / quote.qtyAfter;
  } else if (quote.qtyAfter === 0) {
    avgPrice = 0;
  }
  const next: Position = { cash: quote.cashAfter, qty: quote.qtyAfter, avgPrice };
  if (next.cash < 0 || next.qty < 0 || !Number.isSafeInteger(next.cash) || !Number.isSafeInteger(next.qty)) {
    throw new TradingError("INVALID_INPUT", "체결 결과 현금 또는 수량이 올바르지 않아요");
  }
  return next;
}

/** 버튼 5개의 실행 가능 여부, 예상 수량·금액, 불가 사유 */
export function getAvailableActions(
  state: RoundState,
  price: number,
  config: EngineConfig = defaultEngineConfig,
): ActionQuote[] {
  return ACTIONS.map((action) => {
    const quote = quoteAction(state.position, action, price, config);
    if (state.phase !== "DECIDE") {
      return { ...quote, available: false, reason: "NOT_DECISION_PHASE" as const };
    }
    return quote;
  });
}

export interface ApplyContext {
  /** 그 턴에 보여준 뉴스 ID */
  newsIds?: readonly string[];
  /** 기록 생성 시각 (ISO). 엔진은 시계를 읽지 않는다 */
  createdAt?: string;
}

/**
 * 현재 종가로 체결한다. 원본 상태는 바꾸지 않고 새 상태와 이번 턴 기록을 돌려준다.
 * 불가능한 행동이면 TradingError를 던진다.
 */
export function applyAction(
  state: RoundState,
  action: Action,
  price: number,
  config: EngineConfig = defaultEngineConfig,
  context: ApplyContext = {},
): { state: RoundState; record: TradeRecord } {
  if (state.phase !== "DECIDE") {
    throw new TradingError("INVALID_PHASE", `지금은 행동을 고를 수 없어요 (phase: ${state.phase})`);
  }
  if (!(ACTIONS as readonly string[]).includes(action)) {
    throw new TradingError("INVALID_INPUT", `알 수 없는 행동이에요: ${String(action)}`);
  }
  const quote = quoteAction(state.position, action, price, config);
  const position = fillPosition(state.position, quote);

  const record: TradeRecord = {
    ...state.meta,
    turn: state.turn,
    newsIds: [...(context.newsIds ?? [])],
    price,
    action,
    qty: quote.qty,
    amount: quote.amount,
    fee: quote.fee,
    cashAfter: position.cash,
    qtyAfter: position.qty,
    avgPriceAfter: position.avgPrice,
    weightAfter: calcWeight(position, price),
    nextPrice: null,
    equityAtNext: null,
    returnPctAtNext: null,
    unrealizedPnlAtNext: null,
    mddPctAtNext: null,
    createdAt: context.createdAt ?? null,
  };

  return {
    state: { ...state, phase: "REVEAL", position, records: [...state.records, record] },
    record,
  };
}
