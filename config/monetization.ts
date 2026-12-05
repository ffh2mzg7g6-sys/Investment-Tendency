/**
 * 수익화 설정 (SPEC 13장). MVP는 모의 광고·모의 결제만 쓴다.
 * 결제·광고 여부는 어떤 점수와 순위에도 영향을 주지 않는다.
 */
export const monetizationConfig = {
  /** 상세 분석·재진단 등 1건 가격 (원). 검증용 가설 */
  price: 500,
  currency: "KRW",
  /** 최초 진단 이후 무료로 허용하는 재진단 횟수 */
  freeRetakes: 0,
} as const;

export type MonetizationConfig = typeof monetizationConfig;
