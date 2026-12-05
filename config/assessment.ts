/**
 * 투자 성향 분석 기준값 (SPEC 9장).
 */
export const assessmentConfig = {
  /** 강점 점수 = R × 0.5 + K × 0.3 + T × 0.2 */
  weights: {
    /** 수익 성과 R */
    return: 0.5,
    /** 위험 관리 K */
    risk: 0.3,
    /** 매매 타이밍 T */
    timing: 0.2,
  },
  /** 위험 관리 K: 사용자와 평균 투자 비중이 비슷한 경로만 비교하는 범위 */
  exposureBand: {
    /** 기본 ±0.2 */
    primary: 0.2,
    /** 기본 범위 안 경로가 minPathsInBand 미만이면 ±0.3으로 넓힌다 */
    expanded: 0.3,
    minPathsInBand: 30,
  },
  /** 매수 체결이 있으나 5턴 평균 투자 비중이 이 값 미만이면 "진단 데이터 부족" */
  insufficientDataAvgWeight: 0.2,
  /** 점수가 계산된 유형이 이 수 미만이면 대표 성향을 정하지 않는다 */
  minScoredTypesForRepresentative: 2,
  /** 진단 신뢰도: 1·2위 점수 차 */
  confidence: {
    /** 차이 > 15 → 높음 */
    highAbove: 15,
    /** 5 ≤ 차이 ≤ 15 → 보통, 5 미만 → 낮음 */
    mediumFrom: 5,
    /** 누적 진단 3회 이상에서 같은 유형이 1위를 2회 이상 하면 한 단계 올린다 */
    boost: { minDiagnoses: 3, minTopCount: 2 },
  },
} as const;

export type AssessmentConfig = typeof assessmentConfig;
