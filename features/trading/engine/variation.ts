/**
 * 시드 변형 (SPEC 15장, PLAN 4.4·D-3·D-10·D-23).
 * 각 봉의 종가 수익률에 배율 f(min~max)를 곱한다. f > 0이므로 방향은 유지된다.
 * 시가·고가·저가는 같은 비율로 늘이거나 줄이고 거래량은 그대로 둔다.
 */
import type { Candle } from "@/types/scenario";

type Ohlc = Pick<Candle, "open" | "high" | "low" | "close">;

/** 원래 기준가 대비 변화율에 f를 곱해 새 기준가에 적용한다 */
export function scaleBar<T extends Ohlc>(bar: T, originalRef: number, variedRef: number, f: number): T {
  const scale = (x: number) => variedRef * (1 + (x / originalRef - 1) * f);
  return { ...bar, open: scale(bar.open), high: scale(bar.high), low: scale(bar.low), close: scale(bar.close) };
}

function assertPositive(bars: readonly Ohlc[], label: string): void {
  for (const bar of bars) {
    for (const value of [bar.open, bar.high, bar.low, bar.close]) {
      if (!Number.isFinite(value) || value <= 0) {
        throw new Error(`시드 변형 후 ${label} 가격이 0 이하가 됐어요. 시나리오 변동폭을 줄여 주세요`);
      }
    }
  }
}

/**
 * - turns: turns[0]은 그대로 두고, t ≥ 1은 직전 변형 종가를 기준으로 turnFactors[t-1]을 적용한다.
 * - preHistory: turns[0]에 이어지도록 과거 방향으로 거슬러 계산한다. preFactors[k]는 preHistory[k]용이다.
 *   preHistory[k]의 종가는 다음 봉으로 가는 수익률을 변형해 역산하고, 시가·고가·저가는 자기 종가 기준으로 변형한다.
 */
export function varySeries<P extends Ohlc, T extends Ohlc>(
  preHistory: readonly P[],
  turns: readonly T[],
  preFactors: readonly number[],
  turnFactors: readonly number[],
): { preHistory: P[]; turns: T[] } {
  const first = turns[0];
  if (!first || preFactors.length !== preHistory.length || turnFactors.length !== turns.length - 1) {
    throw new Error("변형 배율 개수가 가격 시점 수와 맞지 않아요");
  }

  const variedTurns: T[] = [{ ...first }];
  for (let t = 1; t < turns.length; t += 1) {
    const prevOriginal = turns[t - 1]!.close;
    const prevVaried = variedTurns[t - 1]!.close;
    variedTurns.push(scaleBar(turns[t]!, prevOriginal, prevVaried, turnFactors[t - 1]!));
  }

  const variedPre: P[] = new Array<P>(preHistory.length);
  let nextOriginal = first.close;
  let nextVaried = first.close;
  for (let k = preHistory.length - 1; k >= 0; k -= 1) {
    const bar = preHistory[k]!;
    const f = preFactors[k]!;
    const growth = 1 + (nextOriginal / bar.close - 1) * f;
    if (growth <= 0) {
      throw new Error("시드 변형 후 프리히스토리 가격을 계산할 수 없어요. 시나리오 변동폭을 줄여 주세요");
    }
    const close = nextVaried / growth;
    variedPre[k] = scaleBar(bar, bar.close, close, f);
    nextOriginal = bar.close;
    nextVaried = close;
  }

  assertPositive(variedPre, "프리히스토리");
  assertPositive(variedTurns, "턴");
  return { preHistory: variedPre, turns: variedTurns };
}
