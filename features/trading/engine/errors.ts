import type { UnavailableReason } from "@/types/trading";

export type TradingErrorCode =
  | UnavailableReason
  /** 가격이 양의 정수 원이 아님 */
  | "INVALID_PRICE"
  /** 지금 단계에서 할 수 없는 호출 (예: 가격 공개 전 다음 행동, 5턴 전 청산) */
  | "INVALID_PHASE"
  /** 입력 형식 오류 (행동 개수, 설정값 등) */
  | "INVALID_INPUT";

/** 매매 엔진이 던지는 오류. code로 원인을 구분한다 */
export class TradingError extends Error {
  readonly code: TradingErrorCode;

  constructor(code: TradingErrorCode, message: string) {
    super(message);
    this.name = "TradingError";
    this.code = code;
  }
}
