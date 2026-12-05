/**
 * 투자 성향 분석 엔진 타입 (SPEC 9장, PLAN 6장).
 * 점수(R·K·T·강점)는 모두 0~100 실수로 저장하고, 표시할 때만 반올림한다.
 */
import type { Action } from "./trading";

/** 투자 유형 코드 (data/types). 유형을 데이터로 늘릴 수 있도록 문자열로 둔다 */
export type TypeCode = string;

/** 비교 경로 1개 (턴별 체결 결과가 같은 경로는 하나로 합친 뒤의 대표) */
export interface PathStats {
  /** 이 경로를 만드는 행동 열 (합쳐진 경로 중 먼저 찾은 것) */
  actions: Action[];
  /** 턴별 체결 후 (보유 수량, 현금) 나열 */
  key: string;
  /** 최종 수익률 (%) */
  returnPct: number;
  /** 최대 낙폭 (%) */
  mddPct: number;
  /** mean(w_1..w_5) */
  avgWeight: number;
  /** 방향 대응 지수 T_raw = Σ (w_t − 0.5) × sign(r_t) */
  timingRaw: number;
}

export interface PathSet {
  /** `scenarioId@version#seed` */
  cacheKey: string;
  scenarioId: string;
  scenarioVersion: number;
  seed: number;
  /** 고유 경로 N개 */
  paths: PathStats[];
}

/**
 * - WATCH: 라운드 내 매수 체결 0회 (관망 전략). 점수 없음, 순위 제외
 * - INSUFFICIENT: 매수는 있으나 평균 투자 비중 < 20% (진단 데이터 부족). 점수 없음, 순위 제외
 * - SCORED: 점수 계산
 */
export type RoundStatus = "WATCH" | "INSUFFICIENT" | "SCORED";

export interface RoundScores {
  /** 수익 성과 R */
  returnScore: number;
  /** 위험 관리 K */
  riskScore: number;
  /** 매매 타이밍 T */
  timingScore: number;
  /** R × 0.5 + K × 0.3 + T × 0.2 */
  strengthScore: number;
  /** 표시용 정수 점수 */
  displayScore: number;
  /** 비교 경로 수 N */
  pathCount: number;
  /** K 계산에 쓴 평균 비중 범위 (±0.2 또는 ±0.3) */
  riskBand: number;
  /** K 비교 집합의 경로 수 */
  riskPathCount: number;
  timingRaw: number;
}

/** 관망 전략 분석 카드 */
export interface WatchAnalysis {
  /** 놓친 상승폭: 라운드 가격의 최대 누적 상승 (%, 0 이상) */
  missedRisePct: number;
  /** 피한 하락폭: 라운드 가격의 최대 누적 하락 (%, 0 이상) */
  avoidedDropPct: number;
  /** 시작 가격 대비 최종 가격 변화 (%) */
  periodReturnPct: number;
}

/** 보조 지표 (리포트용) */
export interface RoundMetrics {
  finalEquity: number;
  returnPct: number;
  mddPct: number;
  /** 수수료 포함 실현손익 > 0인 사이클 비율 (0~1). 청산 0회면 null = 측정 불가 */
  winRate: number | null;
  /** 청산된 매수→매도 사이클 수 (자동 청산 포함) */
  closedCycles: number;
  winningCycles: number;
  /** 사용자가 직접 누른 매수·매도 체결 수 (자동 청산 제외) */
  tradeCount: number;
  buyCount: number;
  sellCount: number;
  /** w_t > 0인 턴 수 */
  holdingTurns: number;
  /** mean(w_1..w_5) */
  avgWeight: number;
  /** 가격이 내린 턴 수 (r_t < 0) */
  downTurns: number;
  /** 가격이 내린 턴의 평균 비중. 그런 턴이 없으면 null */
  downTurnAvgWeight: number | null;
  /** 가격이 내린 턴 중 그 턴 판단에서 매도한 턴 수 */
  reducedBeforeDropTurns: number;
  /** 가격이 오른 턴 수 (r_t > 0) */
  upTurns: number;
  /** 가격이 오른 턴의 평균 비중. 그런 턴이 없으면 null */
  upTurnAvgWeight: number | null;
  /** 연속한 두 판단이 매수↔매도로 바뀐 횟수 */
  flipCount: number;
  /** 사용자 매매와 자동 청산의 수수료 합 (원) */
  totalFees: number;
}

export interface RoundAnalysis {
  typeCode: TypeCode;
  scenarioId: string;
  scenarioVersion: number;
  seed: number;
  actions: Action[];
  status: RoundStatus;
  /** SCORED일 때만 있다 */
  scores: RoundScores | null;
  metrics: RoundMetrics;
  /** WATCH일 때만 있다 */
  watch: WatchAnalysis | null;
}

export interface RankedType {
  typeCode: TypeCode;
  /** 공동 순위 (1, 1, 3 …) */
  rank: number;
  strengthScore: number;
  displayScore: number;
}

export type ConfidenceLevel = "LOW" | "MEDIUM" | "HIGH";

export interface Confidence {
  level: ConfidenceLevel;
  /** 누적 규칙 적용 전 */
  baseLevel: ConfidenceLevel;
  /** 1·2위 표시 점수 차 (1위 동점이면 0) */
  gap: number;
  boosted: boolean;
  /** 이번 진단을 포함한 누적 진단 수 */
  diagnosisCount: number;
  /** 이번 1위 유형이 누적 진단에서 1위를 한 횟수 (1위 동점이면 0) */
  topCount: number;
}

export type NoRepresentativeReason = "NOT_ENOUGH_SCORED";

export interface CumulativeScore {
  count: number;
  sum: number;
  mean: number;
}

/** 신뢰도 누적 규칙·누적 평균에 쓰는 이전 진단 결과. AssessmentResult가 그대로 들어간다 */
export interface PriorAssessment {
  representativeTypes: readonly TypeCode[];
  scoreByType: Readonly<Record<TypeCode, number>>;
}

export interface AssessmentResult extends PriorAssessment {
  rounds: RoundAnalysis[];
  /** SCORED 유형만, 점수 내림차순 */
  ranking: RankedType[];
  /** 순위에서 제외된 유형 (WATCH·INSUFFICIENT) */
  excluded: { typeCode: TypeCode; status: Exclude<RoundStatus, "SCORED"> }[];
  /** 대표 유형. 1위 동점이면 여러 개, 미선정이면 빈 배열 */
  representativeTypes: TypeCode[];
  noRepresentativeReason: NoRepresentativeReason | null;
  /** 대표 유형이 없으면 null */
  confidence: Confidence | null;
  /** 종합 강점 점수(리그용) = SCORED 유형 점수 평균. SCORED가 없으면 null */
  overallScore: number | null;
  /** SCORED 유형의 강점 점수(실수) */
  scoreByType: Record<TypeCode, number>;
  /** 이전 진단 + 이번 진단의 유형별 누적 평균 (SCORED 회차만) */
  cumulative: Record<TypeCode, CumulativeScore>;
}

export type InsightKind = "summary" | "typeDescription" | "strength" | "improvement" | "note";

export interface Insight {
  id: string;
  kind: InsightKind;
  /** 결과 전체에 대한 문장이면 null */
  typeCode: TypeCode | null;
  text: string;
}
