/**
 * 가상 매매 규칙 기본값 (SPEC 6·7·8장).
 * 시나리오 JSON의 initialCapital·feeRate가 비어 있으면 이 값을 쓴다.
 */
export const tradingConfig = {
  /** 라운드별 초기 가상 자금 (원) */
  initialCapital: 30_000_000,
  /** 매수·매도 각각 0.05%. fee = floor(체결금액 × feeRate) */
  feeRate: 0.0005,
  /** 테스트 라운드 수 */
  roundsPerTest: 4,
  /** 라운드당 매매 판단 횟수 */
  turnsPerRound: 5,
  /** 플레이 전 차트에 보여줄 과거 봉 개수 */
  preHistoryBars: 20,
  /** 매수 50%: 보유 현금 대비 예산 비율 */
  buyHalfRatio: 0.5,
  /** 50% 매도: 보유 수량 대비 비율 (내림) */
  sellHalfRatio: 0.5,
  /** 레버리지·인버스 기초지수의 1턴 변동폭 제한 (±25%) */
  maxIndexMovePerTurn: 0.25,
  /** 레버리지·인버스 상품의 시작 가격: preHistory 첫 봉 종가 (원, PLAN D-2) */
  leveragedProductBasePrice: 10_000,
  /** 다음 가격 공개 애니메이션 상한 (ms) */
  revealAnimationMaxMs: 500,
} as const;

export type TradingConfig = typeof tradingConfig;
