/**
 * 레버리지·인버스 상품 가격 (SPEC 8장, PLAN 5.4·D-2).
 * 입력은 프리히스토리와 턴을 이어 붙인 기초지수 봉 배열이다.
 */
import type { Candle } from "@/types/scenario";

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * 지수의 1턴 변동폭을 ±maxMove로 제한한다.
 * 직전 종가 대비 시가·고가·저가·종가의 변화율을 각각 제한하고, 제한한 종가로 이후 지수를 다시 계산한다.
 * 첫 봉은 직전 종가가 없으므로 자기 종가 기준으로 시가·고가·저가만 제한한다.
 * 같은 단조 변환이라 고가 ≥ 시가·종가 ≥ 저가 관계는 유지된다.
 */
export function capIndexMoves(candles: readonly Candle[], maxMove: number): Candle[] {
  const out: Candle[] = [];
  candles.forEach((bar, i) => {
    const originalRef = i === 0 ? bar.close : candles[i - 1]!.close;
    const cappedRef = i === 0 ? bar.close : out[i - 1]!.close;
    const cap = (x: number) => cappedRef * clamp(x / originalRef, 1 - maxMove, 1 + maxMove);
    out.push({ ...bar, open: cap(bar.open), high: cap(bar.high), low: cap(bar.low), close: cap(bar.close) });
  });
  return out;
}

/**
 * 상품 가격 P_t = P_(t−1) × (1 + L × r_t), 복리로 누적한다(반올림하지 않음).
 * 시가·고가·저가는 직전 지수 종가 대비 변화율에 L을 곱해 만든다. L < 0이면 고가와 저가를 맞바꾼다.
 * 첫 봉의 종가는 basePrice이고, 시가·고가·저가는 자기 종가 기준으로 같은 방식을 쓴다.
 * 거래량은 기초지수 거래량을 그대로 쓴다.
 */
export function deriveLeveragedSeries(index: readonly Candle[], multiplier: number, basePrice: number): Candle[] {
  const out: Candle[] = [];
  index.forEach((bar, i) => {
    const indexRef = i === 0 ? bar.close : index[i - 1]!.close;
    const productRef = i === 0 ? basePrice : out[i - 1]!.close;
    const map = (x: number) => productRef * (1 + multiplier * (x / indexRef - 1));
    const high = map(bar.high);
    const low = map(bar.low);
    out.push({
      open: map(bar.open),
      high: multiplier < 0 ? low : high,
      low: multiplier < 0 ? high : low,
      close: map(bar.close),
      volume: bar.volume,
    });
  });
  for (const bar of out) {
    if (!(bar.low > 0)) throw new Error("상품 가격이 0 이하가 됐어요. 지수 변동폭 제한을 확인해 주세요");
  }
  return out;
}
