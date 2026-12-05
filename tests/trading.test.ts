import { describe, expect, it } from "vitest";
import {
  TradingError,
  advanceTurn,
  applyAction,
  calcFee,
  calcMaxDrawdownPct,
  calcReturnPct,
  calcTotalEquity,
  calcUnrealizedPnl,
  createRoundState,
  defaultEngineConfig,
  deriveLeveragedSeries,
  getAvailableActions,
  resolveScenario,
  settleRound,
  simulatePath,
} from "@/features/trading/engine";
import { ScenarioSchema, type Candle, type ScenarioInput } from "@/types/scenario";
import { ACTIONS, type Action, type RoundState } from "@/types/trading";
import { mulberry32 } from "@/utils/random";
import inverseJson from "./fixtures/inverse.json";
import leverageJson from "./fixtures/leverage-2x.json";
import stockJson from "./fixtures/stock-basic.json";

const stock = stockJson as ScenarioInput;
const leverage = leverageJson as ScenarioInput;
const inverse = inverseJson as ScenarioInput;

const cfg = defaultEngineConfig;

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function expectTradingError(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(TradingError);
    expect((error as TradingError).code).toBe(code);
    return;
  }
  throw new Error(`TradingError(${code})가 발생하지 않았어요`);
}

describe("SPEC 8장 검증용 기준 예시", () => {
  it("현금 30,000,000원, 가격 10,000원, 매수 100% → 2,998주, 수수료 14,990원, 잔여 현금 5,010원", () => {
    const { state, record } = applyAction(createRoundState(), "BUY_100", 10_000, cfg);
    expect(record.qty).toBe(2_998);
    expect(record.fee).toBe(14_990);
    expect(state.position.cash).toBe(5_010);
    expect(state.position.qty).toBe(2_998);
  });

  it("같은 조건, 매수 50% → 1,499주, 수수료 7,495원, 잔여 현금 15,002,505원", () => {
    const { state, record } = applyAction(createRoundState(), "BUY_50", 10_000, cfg);
    expect(record.qty).toBe(1_499);
    expect(record.fee).toBe(7_495);
    expect(state.position.cash).toBe(15_002_505);
  });

  it("2,998주 보유 상태에서 가격 10,500원 → 총자산 31,484,010원", () => {
    const bought = applyAction(createRoundState(), "BUY_100", 10_000, cfg).state;
    expect(calcTotalEquity(bought.position, 10_500)).toBe(31_484_010);
    const revealed = advanceTurn(bought, 10_500);
    expect(revealed.records[0]!.equityAtNext).toBe(31_484_010);
    expect(revealed.equityCurve).toEqual([30_000_000, 31_484_010]);
  });

  it("위 상태에서 전량 매도 → 수수료 15,739원, 현금 31,468,271원, 수익률 4.89%", () => {
    let state = applyAction(createRoundState(), "BUY_100", 10_000, cfg).state;
    state = advanceTurn(state, 10_500);
    const { state: sold, record } = applyAction(state, "SELL_ALL", 10_500, cfg);
    expect(record.fee).toBe(15_739);
    expect(sold.position.cash).toBe(31_468_271);
    expect(sold.position.qty).toBe(0);
    expect(calcReturnPct(sold.position.cash, 30_000_000)).toBeCloseTo(4.89, 2);
  });

  it("같은 전량 매도를 자동 청산(settleRound)으로 해도 결과가 같다", () => {
    let state = createRoundState({ turnsPerRound: 1 });
    state = applyAction(state, "BUY_100", 10_000, cfg).state;
    state = advanceTurn(state, 10_500);
    state = settleRound(state, cfg);
    expect(state.settlement).toMatchObject({ qty: 2_998, fee: 15_739, finalEquity: 31_468_271 });
    expect(state.settlement!.returnPct).toBeCloseTo(4.89, 2);
  });
});

describe("수수료·수량 계산", () => {
  it("수수료는 원 단위 절사하고, 정확히 나누어떨어질 때 1원 어긋나지 않는다", () => {
    expect(calcFee(31_479_000, 0.0005)).toBe(15_739);
    expect(calcFee(20_000, 0.0005)).toBe(10);
    expect(calcFee(1_999, 0.0005)).toBe(0);
    for (let amount = 0; amount <= 200_000; amount += 2_000) {
      expect(calcFee(amount, 0.0005)).toBe(amount / 2_000);
    }
  });

  it("평균 매입 단가는 수수료 제외 가중평균, 일부 매도 시 유지, 전량 매도 시 0", () => {
    let state = applyAction(createRoundState(), "BUY_50", 10_000, cfg).state;
    state = advanceTurn(state, 12_000);
    state = applyAction(state, "BUY_100", 12_000, cfg).state;
    const { qty } = state.position;
    expect(state.position.avgPrice).toBeCloseTo((1_499 * 10_000 + (qty - 1_499) * 12_000) / qty, 6);
    const avg = state.position.avgPrice;
    state = advanceTurn(state, 11_000);
    state = applyAction(state, "SELL_50", 11_000, cfg).state;
    expect(state.position.qty).toBe(qty - Math.floor(qty / 2));
    expect(state.position.avgPrice).toBe(avg);
    expect(calcUnrealizedPnl(state.position, 11_000)).toBe(Math.round((11_000 - avg) * state.position.qty));
    state = advanceTurn(state, 11_000);
    state = applyAction(state, "SELL_ALL", 11_000, cfg).state;
    expect(state.position.avgPrice).toBe(0);
  });

  it("applyAction은 원본 상태를 바꾸지 않는다", () => {
    const original = deepFreeze(createRoundState());
    const snapshot = structuredClone(original);
    const { state } = applyAction(original, "BUY_100", 10_000, cfg);
    expect(original).toEqual(snapshot);
    expect(state).not.toBe(original);
    // 얼린 상태로 이어서 진행해도 엔진이 입력을 고치려 하지 않는다
    const revealed = deepFreeze(advanceTurn(deepFreeze(state), 10_500));
    const held = deepFreeze(applyAction(revealed, "SELL_ALL", 10_500, cfg).state);
    expect(revealed.position.qty).toBe(2_998);
    expect(held.position.qty).toBe(0);
  });

  it("체결 가격은 양의 정수 원이어야 한다", () => {
    expectTradingError(() => applyAction(createRoundState(), "BUY_100", 10_000.5, cfg), "INVALID_PRICE");
    expectTradingError(() => applyAction(createRoundState(), "BUY_100", 0, cfg), "INVALID_PRICE");
  });
});

describe("행동 가능 여부", () => {
  it("50% 매도는 보유 1주일 때 불가", () => {
    // 현금 15,000원으로 10,000원짜리 1주만 살 수 있다
    let state = createRoundState({ initialCapital: 15_000 });
    state = applyAction(state, "BUY_100", 10_000, cfg).state;
    expect(state.position.qty).toBe(1);
    state = advanceTurn(state, 10_000);

    const quotes = getAvailableActions(state, 10_000, cfg);
    const sellHalf = quotes.find((q) => q.action === "SELL_50")!;
    expect(sellHalf.available).toBe(false);
    expect(sellHalf.reason).toBe("LESS_THAN_2");
    expect(quotes.find((q) => q.action === "SELL_ALL")!.available).toBe(true);
    expectTradingError(() => applyAction(state, "SELL_50", 10_000, cfg), "LESS_THAN_2");
  });

  it("살 수 있는 수량이 0이면 매수 불가, 보유 0이면 매도 불가, 관망은 항상 가능", () => {
    const state = createRoundState({ initialCapital: 5_000 });
    const quotes = Object.fromEntries(getAvailableActions(state, 10_000, cfg).map((q) => [q.action, q]));
    expect(quotes.BUY_100).toMatchObject({ available: false, reason: "NO_CASH", qty: 0 });
    expect(quotes.BUY_50).toMatchObject({ available: false, reason: "NO_CASH" });
    expect(quotes.SELL_50).toMatchObject({ available: false, reason: "NO_HOLDING" });
    expect(quotes.SELL_ALL).toMatchObject({ available: false, reason: "NO_HOLDING" });
    expect(quotes.HOLD).toMatchObject({ available: true, qty: 0, amount: 0 });
    expectTradingError(() => applyAction(state, "SELL_ALL", 10_000, cfg), "NO_HOLDING");
    expectTradingError(() => applyAction(state, "BUY_50", 10_000, cfg), "NO_CASH");
  });

  it("미리보기의 예상 수량·금액이 실제 체결과 같다", () => {
    const state = createRoundState();
    for (const quote of getAvailableActions(state, 10_000, cfg).filter((q) => q.available)) {
      const { state: next, record } = applyAction(state, quote.action, 10_000, cfg);
      expect(record.qty).toBe(quote.qty);
      expect(record.amount).toBe(quote.amount);
      expect(record.fee).toBe(quote.fee);
      expect(next.position.cash).toBe(quote.cashAfter);
    }
  });

  it("같은 턴에 두 번 체결할 수 없다 (가격 공개 전에는 다음 행동 불가)", () => {
    const { state } = applyAction(createRoundState(), "BUY_50", 10_000, cfg);
    expectTradingError(() => applyAction(state, "BUY_50", 10_000, cfg), "INVALID_PHASE");
    expect(getAvailableActions(state, 10_000, cfg).every((q) => !q.available)).toBe(true);
  });
});

describe("무작위 행동 1,000회 불변식", () => {
  it("현금 ≥ 0, 수량 ≥ 0, 수량·현금은 정수, 잔고 초과 매수 없음, 미리보기와 엔진 판정 일치", () => {
    const rng = mulberry32(20261205);
    const pick = <T>(items: readonly T[]) => items[Math.floor(rng() * items.length)]!;
    const randomPrice = () => 500 + Math.floor(rng() * 200_000);
    const capitals = [30_000_000, 1_000_000, 50_000, 12_345];

    let decisions = 0;
    let executed = 0;
    let rejected = 0;
    let state = createRoundState({ initialCapital: pick(capitals) });
    let price = randomPrice();

    while (decisions < 1_000) {
      if (state.phase === "FINISHED") {
        state = settleRound(state, cfg);
        expect(state.position.qty).toBe(0);
        state = createRoundState({ initialCapital: pick(capitals) });
        price = randomPrice();
      }

      const action = pick(ACTIONS);
      const quote = getAvailableActions(state, price, cfg).find((q) => q.action === action)!;
      decisions += 1;
      if (!quote.available) {
        expectTradingError(() => applyAction(state, action, price, cfg), quote.reason!);
        rejected += 1;
        // 불가능한 행동 대신 관망으로 턴을 진행한다
        state = applyAction(state, "HOLD", price, cfg).state;
      } else {
        const before = state.position;
        state = applyAction(state, action, price, cfg).state;
        executed += 1;
        if (action === "BUY_50" || action === "BUY_100") {
          expect(quote.amount + quote.fee).toBeLessThanOrEqual(before.cash);
        }
      }

      const { cash, qty } = state.position;
      expect(cash).toBeGreaterThanOrEqual(0);
      expect(qty).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(qty)).toBe(true);
      expect(Number.isInteger(cash)).toBe(true);

      price = Math.max(1, Math.round(price * (0.7 + rng() * 0.6)));
      state = advanceTurn(state, price);
      expect(Number.isInteger(state.equityCurve.at(-1)!)).toBe(true);
    }

    expect(executed).toBeGreaterThan(300);
    expect(rejected).toBeGreaterThan(50);
  });
});

describe("레버리지·인버스 가격", () => {
  it("레버리지 2배: 지수 +10% → −10%이면 상품은 −4% (복리 효과)", () => {
    const index: Candle[] = [100, 110, 99].map((close) => ({ open: close, high: close, low: close, close, volume: 1 }));
    const product = deriveLeveragedSeries(index, 2, 10_000);
    // 반올림 전 값은 복리로 누적한 실수
    expect(product.map((c) => c.close)).toEqual([10_000, expect.closeTo(12_000, 6), expect.closeTo(9_600, 6)]);
    expect(product[2]!.close / product[0]!.close - 1).toBeCloseTo(-0.04, 10);
    // 지수 자체는 −1%
    expect(99 / 100 - 1).toBeCloseTo(-0.01, 10);

    const resolved = resolveScenario(leverage, 1);
    expect(resolved.prices.slice(0, 3)).toEqual([10_000, 12_000, 9_600]);
    expect(resolved.prices[2]! / resolved.prices[0]! - 1).toBeCloseTo(-0.04, 10);
  });

  it("지수의 1턴 변동폭은 ±25%로 제한되고 상품 가격은 0 이하가 되지 않는다", () => {
    const resolved = resolveScenario(leverage, 1);
    const indexTurns = resolved.underlying!.turns;
    // 원래 −30% 턴이 −25%로 제한된다
    expect(indexTurns[4]!.close / indexTurns[3]!.close - 1).toBeCloseTo(-0.25, 10);
    expect(indexTurns[4]!.low / indexTurns[3]!.close - 1).toBeGreaterThanOrEqual(-0.25 - 1e-12);
    // 2배 상품은 정확히 −50%
    expect(resolved.prices[4]! / resolved.prices[3]!).toBeCloseTo(0.5, 3);
    for (const bar of [...resolved.preHistory, ...resolved.turns]) {
      expect(bar.low).toBeGreaterThan(0);
    }
  });

  it("인버스: 지수가 내리면 상품이 오르고, 고가·저가가 서로 바뀐다", () => {
    const resolved = resolveScenario(inverse, 7);
    const index = resolved.underlying!.turns;
    for (let t = 1; t < index.length; t += 1) {
      const indexMove = Math.sign(index[t]!.close - index[t - 1]!.close);
      const productMove = Math.sign(resolved.prices[t]! - resolved.prices[t - 1]!);
      expect(productMove).toBe(-indexMove);
    }
    expect(resolved.prices[1]).toBeGreaterThan(resolved.prices[0]!);

    // 변형 없는 경우: 지수 1000 → 900 턴의 고가 1005·저가 895
    const flat = resolveScenario({ ...inverse, variation: { min: 1, max: 1 } }, 7);
    expect(flat.prices[1]).toBe(11_000);
    expect(flat.turns[1]).toMatchObject({ high: 11_050, low: 9_950 });
  });

  it("상품 가격은 정수 원, 거래량은 지수 거래량 그대로, 시작 가격은 10,000원", () => {
    const resolved = resolveScenario(leverage, 3);
    const all = [...resolved.preHistory, ...resolved.turns];
    for (const bar of all) {
      for (const v of [bar.open, bar.high, bar.low, bar.close]) expect(Number.isInteger(v)).toBe(true);
      expect(bar.high).toBeGreaterThanOrEqual(Math.max(bar.open, bar.close));
      expect(bar.low).toBeLessThanOrEqual(Math.min(bar.open, bar.close));
    }
    expect(resolved.preHistory[0]!.close).toBe(10_000);
    const indexAll = [...resolved.underlying!.preHistory, ...resolved.underlying!.turns];
    expect(all.map((b) => b.volume)).toEqual(indexAll.map((b) => b.volume));
  });
});

describe("시드 변형", () => {
  const directions = (prices: readonly number[]) => prices.slice(1).map((p, i) => Math.sign(p - prices[i]!));

  it("같은 시드는 같은 가격 경로를 만든다", () => {
    expect(resolveScenario(stock, 42)).toEqual(resolveScenario(stock, 42));
    expect(resolveScenario(leverage, 42)).toEqual(resolveScenario(leverage, 42));
  });

  it("다른 시드는 다른 가격이지만 각 턴의 방향은 같다", () => {
    const a = resolveScenario(stock, 1);
    const b = resolveScenario(stock, 2);
    expect(a.prices).not.toEqual(b.prices);
    expect(a.preHistory).not.toEqual(b.preHistory);
    const original = (stockJson.turns as { close: number }[]).map((t) => t.close);
    expect(directions(a.prices)).toEqual(directions(original));
    expect(directions(b.prices)).toEqual(directions(original));

    const variedLeverage = { ...inverse, variation: { min: 0.8, max: 1.2 } };
    const c = resolveScenario(variedLeverage, 1);
    const d = resolveScenario(variedLeverage, 2);
    expect(c.prices).not.toEqual(d.prices);
    expect(directions(c.prices)).toEqual(directions(d.prices));
  });

  it("턴별 변동폭은 원래의 ×0.8~1.2, 시작 시점과 뉴스는 바뀌지 않는다", () => {
    const original = (stockJson.turns as { close: number }[]).map((t) => t.close);
    for (const seed of [1, 2, 3, 99, 123456789]) {
      const resolved = resolveScenario(stock, seed);
      expect(resolved.prices[0]).toBe(original[0]);
      for (let t = 1; t < original.length; t += 1) {
        const ratio = (resolved.prices[t]! / resolved.prices[t - 1]! - 1) / (original[t]! / original[t - 1]! - 1);
        expect(ratio).toBeGreaterThan(0.8 - 0.01);
        expect(ratio).toBeLessThan(1.2 + 0.01);
      }
      expect(resolved.turns.map((t) => t.news)).toEqual(stockJson.turns.map((t) => t.news));
      expect(resolved.preHistory).toHaveLength(20);
    }
  });
});

describe("라운드 진행과 정산", () => {
  it("settleRound 후 보유 수량은 0이고 E_5는 청산 후 현금이다", () => {
    const resolved = resolveScenario(stock, 5);
    const result = simulatePath(resolved, ["BUY_50", "HOLD", "BUY_50", "SELL_50", "HOLD"]);
    expect(result.state.phase).toBe("SETTLED");
    expect(result.state.position.qty).toBe(0);
    expect(result.settlement.qty).toBeGreaterThan(0);
    expect(result.equityCurve).toHaveLength(6);
    expect(result.equityCurve.at(-1)).toBe(result.state.position.cash);
    expect(result.finalEquity).toBe(result.state.position.cash);
  });

  it("5턴을 마치기 전에는 정산할 수 없다", () => {
    let state: RoundState = createRoundState();
    state = applyAction(state, "BUY_100", 10_000, cfg).state;
    expectTradingError(() => settleRound(state, cfg), "INVALID_PHASE");
    state = advanceTurn(state, 10_000);
    expectTradingError(() => settleRound(state, cfg), "INVALID_PHASE");
  });

  it("simulatePath: 기록 5건, 자산 곡선, 비중, 수익률, MDD를 돌려준다", () => {
    const resolved = resolveScenario(stock, 11);
    const actions: Action[] = ["BUY_100", "SELL_50", "HOLD", "SELL_ALL", "BUY_50"];
    const result = simulatePath(resolved, actions, { meta: { playId: "p1", round: 1 } });

    expect(result.records.map((r) => r.action)).toEqual(actions);
    expect(result.records.map((r) => r.turn)).toEqual([1, 2, 3, 4, 5]);
    expect(result.records.map((r) => r.price)).toEqual(resolved.prices.slice(0, 5));
    expect(result.records.map((r) => r.nextPrice)).toEqual(resolved.prices.slice(1));
    expect(result.records[0]).toMatchObject({
      playId: "p1",
      round: 1,
      scenarioId: "fixture-stock-up",
      scenarioVersion: 1,
      seed: 11,
      newsIds: ["fx-stock-n1"],
    });
    expect(result.equityCurve[0]).toBe(30_000_000);
    expect(result.records.slice(0, 4).map((r) => r.equityAtNext)).toEqual(result.equityCurve.slice(1, 5));
    expect(result.weights).toHaveLength(5);
    expect(result.weights[0]).toBeGreaterThan(0.99);
    expect(result.weights[3]).toBe(0);
    expect(result.returnPct).toBeCloseTo(calcReturnPct(result.finalEquity, 30_000_000), 10);
    expect(result.mddPct).toBeCloseTo(calcMaxDrawdownPct(result.equityCurve), 10);
    expect(result.buyCount).toBe(2);
    expect(result.sellCount).toBe(2);
    expect(simulatePath(resolved, actions, { meta: { playId: "p1", round: 1 } })).toEqual(result);
  });

  it("전부 관망하면 수익률 0%, MDD 0%", () => {
    const result = simulatePath(resolveScenario(leverage, 1), ["HOLD", "HOLD", "HOLD", "HOLD", "HOLD"]);
    expect(result.finalEquity).toBe(30_000_000);
    expect(result.returnPct).toBe(0);
    expect(result.mddPct).toBe(0);
  });

  it("실행할 수 없는 행동이 들어간 경로는 오류, 행동 개수가 5개가 아니어도 오류", () => {
    const resolved = resolveScenario(stock, 1);
    expectTradingError(() => simulatePath(resolved, ["SELL_ALL", "HOLD", "HOLD", "HOLD", "HOLD"]), "NO_HOLDING");
    expectTradingError(() => simulatePath(resolved, ["HOLD"]), "INVALID_INPUT");
  });

  it("MDD: 단조 증가 0%, 알려진 수열", () => {
    expect(calcMaxDrawdownPct([100, 110, 120])).toBe(0);
    expect(calcMaxDrawdownPct([100, 120, 90, 130, 65])).toBeCloseTo(50, 10);
    expect(calcMaxDrawdownPct([100, 80, 90])).toBeCloseTo(20, 10);
  });
});

describe("시나리오 Zod 스키마", () => {
  it("픽스처 3개가 스키마를 통과하고 variation 기본값이 채워진다", () => {
    for (const s of [stock, leverage, inverse]) expect(ScenarioSchema.safeParse(s).success).toBe(true);
    expect(ScenarioSchema.parse(stock).variation).toEqual({ min: 0.8, max: 1.2 });
  });

  it("배율·데이터 구성이 어긋나면 실패한다", () => {
    const noUnderlying = { ...leverage, underlying: undefined };
    expect(ScenarioSchema.safeParse(noUnderlying).success).toBe(false);
    expect(ScenarioSchema.safeParse({ ...stock, leverageMultiplier: 2 }).success).toBe(false);
    expect(ScenarioSchema.safeParse({ ...stock, turns: stock.turns!.slice(0, 5) }).success).toBe(false);
  });

  it("고가·저가가 맞지 않는 봉, 뉴스 없는 판단 시점, 신호-가격 불일치 턴이 없는 시나리오는 실패한다", () => {
    const turns = structuredClone(stock.turns!);
    turns[1]!.high = turns[1]!.close - 1;
    expect(ScenarioSchema.safeParse({ ...stock, turns }).success).toBe(false);

    const noNews = structuredClone(stock.turns!);
    noNews[2]!.news = [];
    expect(ScenarioSchema.safeParse({ ...stock, turns: noNews }).success).toBe(false);

    const allMatch = structuredClone(stock.turns!).map((t, i, arr) => {
      const next = arr[i + 1];
      const signal = !next ? "uncertain" : next.close > t.close ? "positive" : "negative";
      return { ...t, news: i < 5 ? [{ id: `m${i}`, text: "문구", signal } as const] : [] };
    });
    expect(ScenarioSchema.safeParse({ ...stock, turns: allMatch }).success).toBe(false);
  });
});
