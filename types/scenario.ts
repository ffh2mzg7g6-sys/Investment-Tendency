/**
 * 시나리오 JSON 스키마 (SPEC 15장, PLAN 4.1).
 * 시나리오 타입은 모두 이 Zod 스키마에서 `z.infer`로 만든다.
 */
import { z } from "zod";

const candleShape = {
  open: z.number().positive(),
  high: z.number().positive(),
  low: z.number().positive(),
  close: z.number().positive(),
  volume: z.number().int().nonnegative(),
};

type CandleLike = { open: number; high: number; low: number; close: number };

/** 고가는 시가·종가 이상, 저가는 시가·종가 이하 */
const isConsistentCandle = (c: CandleLike) =>
  c.high >= Math.max(c.open, c.close) && c.low <= Math.min(c.open, c.close);

const candleMessage = "고가는 시가·종가 이상, 저가는 시가·종가 이하여야 해요";

export const CandleSchema = z.object(candleShape).refine(isConsistentCandle, candleMessage);

export const NewsSignalSchema = z.enum(["positive", "negative", "uncertain"]);

export const NewsItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  signal: NewsSignalSchema,
});

/** 가격 시점 + 그 시점에 보여줄 뉴스(최대 2개) */
export const TurnPointSchema = z
  .object({ ...candleShape, news: z.array(NewsItemSchema).max(2) })
  .refine(isConsistentCandle, candleMessage);

/** 프리히스토리 20봉 + 6개 시점(시작 + 5턴) */
export const PriceSeriesSchema = z.object({
  preHistory: z.array(CandleSchema).length(20),
  turns: z.array(TurnPointSchema).length(6),
});

export const VariationSchema = z
  .object({
    min: z.number().positive().default(0.8),
    max: z.number().positive().default(1.2),
  })
  .refine((v) => v.min <= v.max, "variation.min은 max 이하여야 해요");

export const ScenarioTypeSchema = z.enum(["stock", "leverage", "inverse", "volatility"]);
export const ScenarioPoolSchema = z.enum(["diagnosis", "challenge", "training"]);
/** 상승 / 하락 / 횡보 / 반전 / 급등락 (내부용) */
export const ScenarioPatternSchema = z.enum(["up", "down", "sideways", "reversal", "spike"]);
export const LeverageMultiplierSchema = z.union([z.literal(1), z.literal(2), z.literal(-1)]);

/** 시나리오 유형별 배율: 레버리지 2, 인버스 -1, 나머지 1 */
const expectedMultiplier = { stock: 1, volatility: 1, leverage: 2, inverse: -1 } as const;

export const ScenarioSchema = z
  .object({
    scenarioId: z.string().min(1),
    scenarioVersion: z.number().int().positive(),
    scenarioType: ScenarioTypeSchema,
    pool: ScenarioPoolSchema,
    title: z.string().min(1),
    description: z.string(),
    difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    pattern: ScenarioPatternSchema,
    assetName: z.string().min(1),
    productType: z.string().min(1),
    leverageMultiplier: LeverageMultiplierSchema,
    initialCapital: z.number().int().positive().optional(),
    feeRate: z.number().min(0).max(0.01).optional(),
    /** 배율 1일 때 필수 */
    preHistory: z.array(CandleSchema).length(20).optional(),
    /** 배율 1일 때 필수. 레버리지·인버스는 생략하고 뉴스는 underlying.turns[].news에 둔다 */
    turns: z.array(TurnPointSchema).length(6).optional(),
    /** 배율 2·-1일 때 필수. 상품 가격은 엔진이 계산한다 */
    underlying: PriceSeriesSchema.optional(),
    variation: VariationSchema.prefault({}),
    /** MVP에서는 만들지도 읽지도 않는다 (PLAN D-1) */
    benchmarkData: z.unknown().optional(),
  })
  .superRefine((s, ctx) => {
    if (expectedMultiplier[s.scenarioType] !== s.leverageMultiplier) {
      ctx.addIssue({
        code: "custom",
        path: ["leverageMultiplier"],
        message: `${s.scenarioType} 시나리오의 배율은 ${expectedMultiplier[s.scenarioType]}이어야 해요`,
      });
    }

    let series: z.infer<typeof PriceSeriesSchema> | undefined;
    if (s.leverageMultiplier === 1) {
      if (!s.preHistory || !s.turns) {
        ctx.addIssue({ code: "custom", path: ["turns"], message: "배율 1 시나리오는 preHistory와 turns가 필요해요" });
        return;
      }
      if (s.underlying) {
        ctx.addIssue({ code: "custom", path: ["underlying"], message: "배율 1 시나리오에는 underlying을 두지 않아요" });
      }
      series = { preHistory: s.preHistory, turns: s.turns };
    } else {
      if (!s.underlying) {
        ctx.addIssue({ code: "custom", path: ["underlying"], message: "레버리지·인버스 시나리오는 underlying이 필요해요" });
        return;
      }
      if (s.preHistory || s.turns) {
        ctx.addIssue({
          code: "custom",
          path: ["turns"],
          message: "레버리지·인버스 시나리오의 상품 가격은 엔진이 계산하므로 preHistory·turns를 두지 않아요",
        });
      }
      series = s.underlying;
    }

    const turnsPath = s.leverageMultiplier === 1 ? ["turns"] : ["underlying", "turns"];
    // 판단 시점(turns[0..4])에는 뉴스 1~2개. turns[5]는 0~2개 (PLAN D-14)
    series.turns.slice(0, 5).forEach((turn, i) => {
      if (turn.news.length < 1) {
        ctx.addIssue({ code: "custom", path: [...turnsPath, i, "news"], message: "판단 시점에는 뉴스가 1개 이상 필요해요" });
      }
    });

    // 신호와 실제 가격이 어긋나는 턴이 최소 1번 (SPEC 15장 뉴스 설계 규칙)
    const hasMismatch = series.turns.slice(0, 5).some((turn, i) => {
      const next = series.turns[i + 1];
      if (!next) return false;
      const move = Math.sign(next.close - turn.close);
      return turn.news.some(
        (n) => (n.signal === "positive" && move < 0) || (n.signal === "negative" && move > 0),
      );
    });
    if (!hasMismatch) {
      ctx.addIssue({
        code: "custom",
        path: turnsPath,
        message: "뉴스 신호와 실제 가격 방향이 어긋나는 턴이 최소 1번 있어야 해요",
      });
    }
  });

export type Candle = z.infer<typeof CandleSchema>;
export type NewsSignal = z.infer<typeof NewsSignalSchema>;
export type NewsItem = z.infer<typeof NewsItemSchema>;
export type TurnPoint = z.infer<typeof TurnPointSchema>;
export type PriceSeries = z.infer<typeof PriceSeriesSchema>;
export type ScenarioType = z.infer<typeof ScenarioTypeSchema>;
export type ScenarioPool = z.infer<typeof ScenarioPoolSchema>;
export type ScenarioPattern = z.infer<typeof ScenarioPatternSchema>;
export type LeverageMultiplier = z.infer<typeof LeverageMultiplierSchema>;
export type Scenario = z.infer<typeof ScenarioSchema>;
/** JSON 파일 그대로의 형태 (variation 생략 가능) */
export type ScenarioInput = z.input<typeof ScenarioSchema>;
