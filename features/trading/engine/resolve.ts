/**
 * 시나리오 + 시드 → 확정 가격 경로 (SPEC 8·15장, PLAN 4.4·5.4).
 * 같은 시나리오와 시드에는 항상 같은 결과를 낸다. 결과는 플레이 기록에 그대로 저장한다.
 */
import { tradingConfig } from "@/config/trading";
import { ScenarioSchema, type Candle, type ScenarioInput } from "@/types/scenario";
import type { ResolvedScenario, ResolvedTurn } from "@/types/trading";
import { hashString, mulberry32 } from "@/utils/random";
import { TradingError } from "./errors";
import { capIndexMoves, deriveLeveragedSeries } from "./leverage";
import { varySeries } from "./variation";

/** 체결·표시 가격은 원 단위 반올림 (PLAN D-2·D-24) */
function roundCandle(bar: Candle): Candle {
  const rounded = {
    open: Math.round(bar.open),
    high: Math.round(bar.high),
    low: Math.round(bar.low),
    close: Math.round(bar.close),
    volume: bar.volume,
  };
  if (rounded.low < 1) {
    throw new Error("반올림한 상품 가격이 1원 미만이에요. 시나리오 가격대를 확인해 주세요");
  }
  return rounded;
}

const toCandle = ({ open, high, low, close, volume }: Candle): Candle => ({ open, high, low, close, volume });

export function resolveScenario(input: ScenarioInput, seed: number): ResolvedScenario {
  if (!Number.isSafeInteger(seed)) {
    throw new TradingError("INVALID_INPUT", `시드는 정수여야 해요: ${seed}`);
  }
  const scenario = ScenarioSchema.parse(input);
  const multiplier = scenario.leverageMultiplier;
  const base =
    multiplier === 1
      ? { preHistory: scenario.preHistory!, turns: scenario.turns! }
      : scenario.underlying!;

  // 난수 순서: 턴 1..5 배율, 그다음 프리히스토리 19..0 배율
  const rng = mulberry32((seed ^ hashString(scenario.scenarioId)) >>> 0);
  const { min, max } = scenario.variation;
  const draw = () => min + rng() * (max - min);
  const turnFactors = base.turns.slice(1).map(() => draw());
  const preFactors = new Array<number>(base.preHistory.length);
  for (let k = base.preHistory.length - 1; k >= 0; k -= 1) preFactors[k] = draw();

  const varied = varySeries(base.preHistory.map(toCandle), base.turns.map(toCandle), preFactors, turnFactors);

  let productPre: Candle[];
  let productTurns: Candle[];
  let underlying: ResolvedScenario["underlying"] = null;
  if (multiplier === 1) {
    productPre = varied.preHistory;
    productTurns = varied.turns;
  } else {
    // 변형 후 ±25% 제한, 그다음 상품 가격 계산 (PLAN D-10)
    const capped = capIndexMoves([...varied.preHistory, ...varied.turns], tradingConfig.maxIndexMovePerTurn);
    const product = deriveLeveragedSeries(capped, multiplier, tradingConfig.leveragedProductBasePrice);
    const split = varied.preHistory.length;
    underlying = { preHistory: capped.slice(0, split), turns: capped.slice(split) };
    productPre = product.slice(0, split);
    productTurns = product.slice(split);
  }

  const turns: ResolvedTurn[] = productTurns.map((bar, i) => ({
    ...roundCandle(bar),
    news: (base.turns[i]?.news ?? []).map((n) => ({ ...n })),
  }));

  return {
    scenarioId: scenario.scenarioId,
    scenarioVersion: scenario.scenarioVersion,
    seed,
    scenarioType: scenario.scenarioType,
    pool: scenario.pool,
    title: scenario.title,
    assetName: scenario.assetName,
    productType: scenario.productType,
    leverageMultiplier: multiplier,
    initialCapital: scenario.initialCapital ?? tradingConfig.initialCapital,
    feeRate: scenario.feeRate ?? tradingConfig.feeRate,
    preHistory: productPre.map(roundCandle),
    turns,
    prices: turns.map((t) => t.close),
    underlying,
  };
}
