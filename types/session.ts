/**
 * 저장 데이터 스키마: 사용자 설정, 진행 중인 진단, 진단 기록 (SPEC 14장 "저장 대상").
 *
 * 진행 중인 진단에는 시나리오 식별자(ID·버전·시드)와 사용자가 고른 행동만 저장한다.
 * 가격은 저장된 식별자로 엔진이 다시 만들며, 미래 가격·뉴스는 저장하지 않는다 (SPEC 7장).
 */
import { z } from "zod";
import type { AssessmentResult } from "./assessment";
import { ACTIONS, type Settlement, type TradeRecord } from "./trading";

/* ───────── 사용자 설정 ───────── */

export const UserSettingsSchema = z.object({
  nickname: z.string().max(20).nullable(),
  onboardingCompleted: z.boolean(),
});
export type UserSettings = z.infer<typeof UserSettingsSchema>;

/* ───────── 진행 중인 진단 ───────── */

export const ActionSchema = z.enum(ACTIONS);

/** 라운드 계획: 테스트 시작 시 4개를 한꺼번에 확정한다 (SPEC 6장) */
export const RoundPlanSchema = z.object({
  round: z.number().int().min(1),
  scenarioId: z.string().min(1),
  scenarioVersion: z.number().int().positive(),
  seed: z.number().int().min(0).max(0xffffffff),
});
export type RoundPlan = z.infer<typeof RoundPlanSchema>;

/** 사용자가 고른 행동 1건. 체결 결과는 엔진이 다시 계산한다 */
export const TradeEntrySchema = z.object({
  turn: z.number().int().min(1),
  action: ActionSchema,
  createdAt: z.string(),
});
export type TradeEntry = z.infer<typeof TradeEntrySchema>;

export const RoundProgressSchema = z.object({
  /** 상품 안내 카드를 확인했는지 (안내가 없는 라운드는 처음부터 true) */
  guideAcknowledged: z.boolean(),
  trades: z.array(TradeEntrySchema),
});
export type RoundProgress = z.infer<typeof RoundProgressSchema>;

export const DiagnosisSessionSchema = z
  .object({
    sessionId: z.string().min(1),
    mode: z.literal("diagnosis"),
    startedAt: z.string(),
    rounds: z.array(RoundPlanSchema).min(1),
    progress: z.array(RoundProgressSchema).min(1),
    /** 지금 진행 중인 라운드 (0부터) */
    roundIndex: z.number().int().min(0),
  })
  .superRefine((s, ctx) => {
    if (s.rounds.length !== s.progress.length) {
      ctx.addIssue({ code: "custom", path: ["progress"], message: "라운드 계획과 진행 기록 수가 달라요" });
    }
    if (s.roundIndex >= s.rounds.length) {
      ctx.addIssue({ code: "custom", path: ["roundIndex"], message: "라운드 번호가 범위를 벗어났어요" });
    }
    s.progress.forEach((p, i) => {
      p.trades.forEach((t, j) => {
        if (t.turn !== j + 1) {
          ctx.addIssue({ code: "custom", path: ["progress", i, "trades", j], message: "턴 번호가 이어지지 않아요" });
        }
      });
      if (i > s.roundIndex && p.trades.length > 0) {
        ctx.addIssue({ code: "custom", path: ["progress", i], message: "시작하지 않은 라운드에 기록이 있어요" });
      }
    });
  });
export type DiagnosisSession = z.infer<typeof DiagnosisSessionSchema>;

/* ───────── 매매 기록 (엔진 타입과 같은 모양) ───────── */

export const TradeRecordSchema = z.object({
  playId: z.string().nullable(),
  scenarioId: z.string().nullable(),
  scenarioVersion: z.number().nullable(),
  seed: z.number().nullable(),
  round: z.number().nullable(),
  turn: z.number().int(),
  newsIds: z.array(z.string()),
  price: z.number(),
  action: ActionSchema,
  qty: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
  fee: z.number().nonnegative(),
  cashAfter: z.number().nonnegative(),
  qtyAfter: z.number().int().nonnegative(),
  avgPriceAfter: z.number().nonnegative(),
  weightAfter: z.number(),
  nextPrice: z.number().nullable(),
  equityAtNext: z.number().nullable(),
  returnPctAtNext: z.number().nullable(),
  unrealizedPnlAtNext: z.number().nullable(),
  mddPctAtNext: z.number().nullable(),
  createdAt: z.string().nullable(),
});

export const SettlementSchema = z.object({
  price: z.number(),
  qty: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
  fee: z.number().nonnegative(),
  finalEquity: z.number(),
  returnPct: z.number(),
  mddPct: z.number(),
});

/* ───────── 분석 결과 (types/assessment.ts와 같은 모양) ───────── */

const RoundStatusSchema = z.enum(["WATCH", "INSUFFICIENT", "SCORED"]);
const ConfidenceLevelSchema = z.enum(["LOW", "MEDIUM", "HIGH"]);

const RoundScoresSchema = z.object({
  returnScore: z.number(),
  riskScore: z.number(),
  timingScore: z.number(),
  strengthScore: z.number(),
  displayScore: z.number(),
  pathCount: z.number(),
  riskBand: z.number(),
  riskPathCount: z.number(),
  timingRaw: z.number(),
});

const RoundMetricsSchema = z.object({
  finalEquity: z.number(),
  returnPct: z.number(),
  mddPct: z.number(),
  winRate: z.number().nullable(),
  closedCycles: z.number(),
  winningCycles: z.number(),
  tradeCount: z.number(),
  buyCount: z.number(),
  sellCount: z.number(),
  holdingTurns: z.number(),
  avgWeight: z.number(),
  downTurns: z.number(),
  downTurnAvgWeight: z.number().nullable(),
  reducedBeforeDropTurns: z.number(),
  upTurns: z.number(),
  upTurnAvgWeight: z.number().nullable(),
  flipCount: z.number(),
  totalFees: z.number(),
});

const WatchAnalysisSchema = z.object({
  missedRisePct: z.number(),
  avoidedDropPct: z.number(),
  periodReturnPct: z.number(),
});

const RoundAnalysisSchema = z.object({
  typeCode: z.string(),
  scenarioId: z.string(),
  scenarioVersion: z.number(),
  seed: z.number(),
  actions: z.array(ActionSchema),
  status: RoundStatusSchema,
  scores: RoundScoresSchema.nullable(),
  metrics: RoundMetricsSchema,
  watch: WatchAnalysisSchema.nullable(),
});

const CumulativeScoreSchema = z.object({ count: z.number(), sum: z.number(), mean: z.number() });

export const AssessmentResultSchema = z.object({
  rounds: z.array(RoundAnalysisSchema),
  ranking: z.array(
    z.object({ typeCode: z.string(), rank: z.number(), strengthScore: z.number(), displayScore: z.number() }),
  ),
  excluded: z.array(z.object({ typeCode: z.string(), status: z.enum(["WATCH", "INSUFFICIENT"]) })),
  representativeTypes: z.array(z.string()),
  noRepresentativeReason: z.literal("NOT_ENOUGH_SCORED").nullable(),
  confidence: z
    .object({
      level: ConfidenceLevelSchema,
      baseLevel: ConfidenceLevelSchema,
      gap: z.number(),
      boosted: z.boolean(),
      diagnosisCount: z.number(),
      topCount: z.number(),
    })
    .nullable(),
  overallScore: z.number().nullable(),
  scoreByType: z.record(z.string(), z.number()),
  cumulative: z.record(z.string(), CumulativeScoreSchema),
});

/* ───────── 진단 기록 ───────── */

export const DiagnosisRoundRecordSchema = z.object({
  round: z.number().int().min(1),
  typeCode: z.string(),
  exposedName: z.string(),
  scenarioId: z.string(),
  scenarioVersion: z.number().int().positive(),
  seed: z.number().int().nonnegative(),
  assetName: z.string(),
  /** 라운드 종료 후 공개된 체결 가격 p0..p5 (플레이 기록에 고정 저장, SPEC 8장) */
  prices: z.array(z.number()),
  records: z.array(TradeRecordSchema),
  settlement: SettlementSchema,
});
export type DiagnosisRoundRecord = z.infer<typeof DiagnosisRoundRecordSchema>;

export const DiagnosisRecordSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string(),
  startedAt: z.string(),
  completedAt: z.string(),
  rounds: z.array(DiagnosisRoundRecordSchema),
  result: AssessmentResultSchema,
});
export type DiagnosisRecord = z.infer<typeof DiagnosisRecordSchema>;

export const DiagnosisListSchema = z.array(DiagnosisRecordSchema);

/* ───────── 엔진 타입과 스키마가 어긋나면 컴파일 오류 ───────── */

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;

export type SchemaTypeChecks = [
  Assert<Same<z.infer<typeof TradeRecordSchema>, TradeRecord>>,
  Assert<Same<z.infer<typeof SettlementSchema>, Settlement>>,
  Assert<Same<z.infer<typeof AssessmentResultSchema>, AssessmentResult>>,
];
