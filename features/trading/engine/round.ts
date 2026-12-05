/**
 * 라운드 진행: 시작 → (체결 → 다음 가격 공개) × 5 → 자동 청산 (SPEC 7·8장).
 */
import { tradingConfig } from "@/config/trading";
import type { EngineConfig, RoundMeta, RoundState, Settlement, TradeRecord } from "@/types/trading";
import { defaultEngineConfig } from "./config";
import { TradingError } from "./errors";
import { calcMaxDrawdownPct, calcReturnPct, calcTotalEquity, calcUnrealizedPnl } from "./metrics";
import { assertPrice, fillPosition, quoteAction } from "./order";

export interface CreateRoundOptions {
  initialCapital?: number;
  turnsPerRound?: number;
  meta?: Partial<RoundMeta>;
}

export function createRoundState(options: CreateRoundOptions = {}): RoundState {
  const initialCapital = options.initialCapital ?? tradingConfig.initialCapital;
  const turnsPerRound = options.turnsPerRound ?? tradingConfig.turnsPerRound;
  if (!Number.isSafeInteger(initialCapital) || initialCapital <= 0) {
    throw new TradingError("INVALID_INPUT", `초기 자금은 양의 정수 원이어야 해요: ${initialCapital}`);
  }
  if (!Number.isInteger(turnsPerRound) || turnsPerRound < 1) {
    throw new TradingError("INVALID_INPUT", `턴 수가 올바르지 않아요: ${turnsPerRound}`);
  }
  return {
    meta: {
      playId: options.meta?.playId ?? null,
      scenarioId: options.meta?.scenarioId ?? null,
      scenarioVersion: options.meta?.scenarioVersion ?? null,
      seed: options.meta?.seed ?? null,
      round: options.meta?.round ?? null,
    },
    initialCapital,
    turnsPerRound,
    turn: 1,
    phase: "DECIDE",
    position: { cash: initialCapital, qty: 0, avgPrice: 0 },
    equityCurve: [initialCapital],
    records: [],
    settlement: null,
  };
}

/**
 * 다음 가격을 공개한다. 이번 턴 기록의 다음 가격·총자산·수익률·평가손익·MDD를 채우고
 * 자산 곡선에 E_t를 더한 뒤 다음 판단으로 넘어간다. 마지막 턴이면 FINISHED가 된다.
 */
export function advanceTurn(state: RoundState, nextPrice: number): RoundState {
  if (state.phase !== "REVEAL") {
    throw new TradingError("INVALID_PHASE", `체결 후에만 다음 가격을 공개할 수 있어요 (phase: ${state.phase})`);
  }
  assertPrice(nextPrice);
  const equity = calcTotalEquity(state.position, nextPrice);
  const equityCurve = [...state.equityCurve, equity];
  const last = state.records[state.records.length - 1];
  if (!last || last.turn !== state.turn) {
    throw new TradingError("INVALID_PHASE", "이번 턴의 매매 기록이 없어요");
  }
  const completed: TradeRecord = {
    ...last,
    nextPrice,
    equityAtNext: equity,
    returnPctAtNext: calcReturnPct(equity, state.initialCapital),
    unrealizedPnlAtNext: calcUnrealizedPnl(state.position, nextPrice),
    mddPctAtNext: calcMaxDrawdownPct(equityCurve),
  };
  const isLast = state.turn >= state.turnsPerRound;
  return {
    ...state,
    records: [...state.records.slice(0, -1), completed],
    equityCurve,
    turn: isLast ? state.turn : state.turn + 1,
    phase: isLast ? "FINISHED" : "DECIDE",
  };
}

/**
 * 최종 가격(마지막 턴에 공개한 가격)으로 보유 수량을 전량 매도한다(수수료 포함).
 * 자산 곡선의 마지막 값 E_5는 청산 후 현금으로 바뀐다.
 */
export function settleRound(state: RoundState, config: EngineConfig = defaultEngineConfig): RoundState {
  if (state.phase !== "FINISHED") {
    throw new TradingError("INVALID_PHASE", `모든 턴을 마친 뒤에만 정산할 수 있어요 (phase: ${state.phase})`);
  }
  const finalPrice = state.records[state.records.length - 1]?.nextPrice;
  if (finalPrice == null) {
    throw new TradingError("INVALID_PHASE", "최종 가격이 공개되지 않았어요");
  }

  let position = state.position;
  let sold = { qty: 0, amount: 0, fee: 0 };
  if (position.qty > 0) {
    const quote = quoteAction(position, "SELL_ALL", finalPrice, config);
    position = fillPosition(position, quote);
    sold = { qty: quote.qty, amount: quote.amount, fee: quote.fee };
  }

  const finalEquity = position.cash;
  const equityCurve = [...state.equityCurve.slice(0, -1), finalEquity];
  const settlement: Settlement = {
    price: finalPrice,
    ...sold,
    finalEquity,
    returnPct: calcReturnPct(finalEquity, state.initialCapital),
    mddPct: calcMaxDrawdownPct(equityCurve),
  };
  return { ...state, phase: "SETTLED", position, equityCurve, settlement };
}
