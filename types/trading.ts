/**
 * 가상 매매 엔진 타입 (SPEC 8장, PLAN 5.2).
 * 금액(현금·체결금액·수수료·총자산)은 모두 정수 원, 수량은 정수 주다.
 * 평균 매입 단가·비중·수익률은 실수다.
 */
import type { Candle, LeverageMultiplier, NewsItem, ScenarioPool, ScenarioType } from "./scenario";

export type { Candle, NewsItem } from "./scenario";

export const ACTIONS = ["BUY_50", "BUY_100", "HOLD", "SELL_50", "SELL_ALL"] as const;
export type Action = (typeof ACTIONS)[number];

/** 행동이 불가능한 이유 */
export type UnavailableReason =
  /** 살 수 있는 수량이 0 */
  | "NO_CASH"
  /** 보유 수량이 0 */
  | "NO_HOLDING"
  /** 50% 매도: 보유 수량이 2주 미만 */
  | "LESS_THAN_2"
  /** 판단을 받는 단계가 아님 (체결 후 가격 공개 전, 라운드 종료 후) */
  | "NOT_DECISION_PHASE";

export interface EngineConfig {
  /** 매수·매도 수수료율. fee = floor(체결금액 × feeRate) */
  feeRate: number;
  /** 매수 50%: budget = floor(cash × buyHalfRatio) */
  buyHalfRatio: number;
  /** 50% 매도: qty = floor(보유수량 × sellHalfRatio) */
  sellHalfRatio: number;
}

export interface Position {
  /** 보유 현금 (정수 원, 0 이상) */
  cash: number;
  /** 보유 수량 (정수 주, 0 이상) */
  qty: number;
  /** 평균 매입 단가. 수수료 제외 체결가의 가중평균, 보유 0이면 0 */
  avgPrice: number;
}

/** 체결 전 미리보기 (버튼에 표시할 예상 수량·금액) */
export interface ActionQuote {
  action: Action;
  available: boolean;
  reason: UnavailableReason | null;
  /** 체결 가격 (현재 종가) */
  price: number;
  /** 매수·매도 수량. 관망·불가는 0 */
  qty: number;
  /** 체결 금액 = qty × price */
  amount: number;
  fee: number;
  /** 매수면 amount + fee(지출), 매도면 amount − fee(입금), 관망은 0 */
  cashChange: number;
  /** 체결 후 예상 현금 */
  cashAfter: number;
  /** 체결 후 예상 보유 수량 */
  qtyAfter: number;
}

/** 저장용 식별 정보. 엔진 계산에는 쓰지 않고 TradeRecord에 그대로 옮긴다 */
export interface RoundMeta {
  playId: string | null;
  scenarioId: string | null;
  scenarioVersion: number | null;
  seed: number | null;
  round: number | null;
}

/** 턴마다 1건 (SPEC 8장 "저장할 매매 데이터") */
export interface TradeRecord extends RoundMeta {
  /** 판단 번호 1..5 */
  turn: number;
  /** 당시 보여준 뉴스 ID */
  newsIds: string[];
  /** 체결 가격 (그 턴의 현재 종가) */
  price: number;
  action: Action;
  /** 매수·매도 수량 (관망은 0) */
  qty: number;
  /** 체결 금액 */
  amount: number;
  fee: number;
  /** 체결 후 보유 현금 */
  cashAfter: number;
  /** 체결 후 보유 수량 */
  qtyAfter: number;
  /** 체결 후 평균 매입 단가 */
  avgPriceAfter: number;
  /** 체결 직후 투자 비중 (체결 가격 기준, 0~1) */
  weightAfter: number;
  /** 이하 다음 가격 공개 시점(advanceTurn)에 채운다. 그 전에는 null */
  nextPrice: number | null;
  /** 다음 가격 기준 총자산 E_t */
  equityAtNext: number | null;
  /** 누적 수익률 (%) */
  returnPctAtNext: number | null;
  /** 평가손익 (정수 원) */
  unrealizedPnlAtNext: number | null;
  /** 그 시점까지의 MDD (%) */
  mddPctAtNext: number | null;
  /** 생성 시각 (ISO). 엔진은 시계를 읽지 않으므로 호출하는 쪽이 넘긴다 */
  createdAt: string | null;
}

/** 라운드 종료 자동 청산 결과 */
export interface Settlement {
  price: number;
  /** 자동 매도 수량 (보유 0이면 0) */
  qty: number;
  amount: number;
  fee: number;
  /** 청산 후 현금 = 최종 총자산 E_5 */
  finalEquity: number;
  /** (최종 총자산 − 초기 자금) ÷ 초기 자금 × 100 */
  returnPct: number;
  /** E_0..E_5 기준 최대 낙폭 (%) */
  mddPct: number;
}

/**
 * - DECIDE: `turn`번째 판단을 기다린다
 * - REVEAL: 체결했고 다음 가격 공개(advanceTurn)를 기다린다
 * - FINISHED: 5턴이 끝났고 자동 청산(settleRound)을 기다린다
 * - SETTLED: 청산까지 끝났다
 */
export type RoundPhase = "DECIDE" | "REVEAL" | "FINISHED" | "SETTLED";

export interface RoundState {
  meta: RoundMeta;
  initialCapital: number;
  turnsPerRound: number;
  /** 현재(또는 방금 체결한) 판단 번호 1..turnsPerRound */
  turn: number;
  phase: RoundPhase;
  position: Position;
  /** E_0..E_t. 청산 후 마지막 값은 청산 후 현금이다 */
  equityCurve: number[];
  records: TradeRecord[];
  settlement: Settlement | null;
}

/** 시드 변형·레버리지 변환까지 끝난 확정 가격 경로 */
export interface ResolvedTurn extends Candle {
  news: NewsItem[];
}

export interface ResolvedScenario {
  scenarioId: string;
  scenarioVersion: number;
  seed: number;
  scenarioType: ScenarioType;
  pool: ScenarioPool;
  title: string;
  assetName: string;
  productType: string;
  leverageMultiplier: LeverageMultiplier;
  initialCapital: number;
  feeRate: number;
  /** 상품 프리히스토리 20봉 (정수 원) */
  preHistory: Candle[];
  /** 상품 6개 시점 (정수 원). turns[i].close가 체결 가격 */
  turns: ResolvedTurn[];
  /** 체결 가격 p0..p5 = turns[i].close */
  prices: number[];
  /** 레버리지·인버스: 변형·±25% 제한을 적용한 기초지수 (반올림하지 않음). 배율 1이면 null */
  underlying: { preHistory: Candle[]; turns: Candle[] } | null;
}

/** simulatePath 결과 (UI·분석 엔진 공용) */
export interface RoundResult {
  state: RoundState;
  records: TradeRecord[];
  /** E_0..E_5 (E_5는 청산 후 현금) */
  equityCurve: number[];
  /** 판단 t 체결 직후 투자 비중 w_1..w_5 */
  weights: number[];
  /** 상품 체결 가격 기준 턴 수익률 r_1..r_5 */
  priceReturns: number[];
  settlement: Settlement;
  finalEquity: number;
  returnPct: number;
  mddPct: number;
  /** 사용자가 직접 실행한 매수 횟수 (자동 청산 제외) */
  buyCount: number;
  /** 사용자가 직접 실행한 매도 횟수 (자동 청산 제외) */
  sellCount: number;
}
