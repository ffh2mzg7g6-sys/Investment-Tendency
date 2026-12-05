import { beforeEach, describe, expect, it } from "vitest";
import {
  analyzeAssessment,
  analyzeRound,
  clearPathCache,
  computeConfidence,
  enumeratePaths,
  generateInsights,
  midrankPercentile,
  pathKey,
  rankTypes,
  scorePath,
  summarizePath,
} from "@/features/assessment";
import { resolveScenario, simulatePath, TradingError } from "@/features/trading/engine";
import type { ScenarioInput } from "@/types/scenario";
import type { Action, ResolvedScenario } from "@/types/trading";
import inverseJson from "./fixtures/inverse.json";
import leverageJson from "./fixtures/leverage-2x.json";
import stockJson from "./fixtures/stock-basic.json";

/** 단조 상승·하락 같은 특정 흐름을 위한 배율 1 시나리오 */
function makeStockScenario(id: string, closes: number[]): ScenarioInput {
  const rising = closes[closes.length - 1]! > closes[0]!;
  const bar = (open: number, close: number) => ({
    open,
    close,
    high: Math.round(Math.max(open, close) * 1.01),
    low: Math.round(Math.min(open, close) * 0.99),
    volume: 100_000,
  });
  const preHistory = Array.from({ length: 20 }, (_, i) => {
    const close = closes[0]! - (19 - i) * 10;
    return bar(close - 5, close);
  });
  return {
    scenarioId: id,
    scenarioVersion: 1,
    scenarioType: "stock",
    pool: "training",
    title: "테스트용 시나리오",
    description: "분석 엔진 테스트 픽스처",
    difficulty: 1,
    pattern: rising ? "up" : "down",
    assetName: "가상테스트",
    productType: "개별주",
    leverageMultiplier: 1,
    preHistory,
    turns: closes.map((close, i) => ({
      ...bar(i === 0 ? close : closes[i - 1]!, close),
      // 첫 턴 뉴스는 실제 방향과 반대 신호 (스키마의 어긋남 규칙)
      news:
        i < 5
          ? [{ id: `${id}-n${i}`, text: "가상 기업 소식이에요", signal: (i === 0) === rising ? "negative" : "positive" }]
          : [],
    })),
  } as ScenarioInput;
}

const SEED = 20261205;
const stock = resolveScenario(stockJson as ScenarioInput, SEED);
const leverage = resolveScenario(leverageJson as ScenarioInput, SEED);
const inverse = resolveScenario(inverseJson as ScenarioInput, SEED);
const risingOnly = resolveScenario(makeStockScenario("fixture-rising", [10000, 10400, 10900, 11300, 11800, 12400]), SEED);
const fallingOnly = resolveScenario(makeStockScenario("fixture-falling", [10000, 9600, 9100, 8700, 8200, 7800]), SEED);

const ALL_HOLD: Action[] = ["HOLD", "HOLD", "HOLD", "HOLD", "HOLD"];
const BUY_AND_HOLD: Action[] = ["BUY_100", "HOLD", "HOLD", "HOLD", "HOLD"];
const MIXED: Action[] = ["BUY_100", "HOLD", "SELL_50", "BUY_50", "HOLD"];

beforeEach(() => clearPathCache());

describe("비교 경로 생성", () => {
  it("단조 시나리오에서 가격 흐름이 정말 한 방향이다 (픽스처 확인)", () => {
    expect(risingOnly.prices.every((p, i) => i === 0 || p > risingOnly.prices[i - 1]!)).toBe(true);
    expect(fallingOnly.prices.every((p, i) => i === 0 || p < fallingOnly.prices[i - 1]!)).toBe(true);
  });

  it.each([
    ["stock", stock],
    ["leverage", leverage],
    ["inverse", inverse],
  ])("%s: 3,125개 이하, 키가 모두 다르고, 모든 경로가 실행 가능하다", (_, resolved) => {
    const set = enumeratePaths(resolved);
    expect(set.paths.length).toBeGreaterThan(100);
    expect(set.paths.length).toBeLessThanOrEqual(3125);
    expect(new Set(set.paths.map((p) => p.key)).size).toBe(set.paths.length);
    for (const p of set.paths.slice(0, 200)) {
      expect(pathKey(simulatePath(resolved, p.actions).records)).toBe(p.key);
    }
  });

  it("실행 불가능한 경로(보유 없이 매도, 현금 없이 재매수)는 들어가지 않는다", () => {
    const set = enumeratePaths(stock);
    for (const p of set.paths) {
      expect(["SELL_50", "SELL_ALL"]).not.toContain(p.actions[0]);
      // 매수 100% 직후 남은 현금(수천 원)으로는 1주도 살 수 없다
      for (let i = 1; i < p.actions.length; i += 1) {
        if (p.actions[i - 1] === "BUY_100") expect(p.actions[i]).not.toMatch(/^BUY/);
      }
    }
    expect(() => simulatePath(stock, ["SELL_ALL", "HOLD", "HOLD", "HOLD", "HOLD"])).toThrow(TradingError);
  });

  it("시나리오 ID + 버전 + 시드로 메모이즈한다", () => {
    const a = enumeratePaths(stock);
    expect(enumeratePaths(resolveScenario(stockJson as ScenarioInput, SEED))).toBe(a);
    expect(enumeratePaths(resolveScenario(stockJson as ScenarioInput, SEED + 1))).not.toBe(a);
    expect(a.cacheKey).toBe(`fixture-stock-up@1#${SEED}`);
  });
});

describe("점수 계산", () => {
  it("중간 순위 백분위: 100 × (낮은 수 + 0.5 × 같은 수) ÷ N", () => {
    expect(midrankPercentile(3, [1, 2, 3, 3, 5])).toBe((100 * (2 + 0.5 * 2)) / 5);
    expect(midrankPercentile(3, [1, 2, 3, 3, 5], false)).toBe((100 * (1 + 0.5 * 2)) / 5);
  });

  it("5턴 전부 관망 → WATCH, 위험 관리 점수가 계산되지 않음", () => {
    const round = analyzeRound({ resolved: stock, actions: ALL_HOLD });
    expect(round.status).toBe("WATCH");
    expect(round.scores).toBeNull();
    expect(round.watch).not.toBeNull();
    expect(round.watch!.missedRisePct).toBeGreaterThan(0);
    expect(round.watch!.avoidedDropPct).toBeGreaterThan(0);
  });

  it("같은 행동 순서를 서로 다른 두 시나리오에 넣으면 점수가 다르다", () => {
    const a = analyzeRound({ resolved: stock, actions: MIXED });
    const b = analyzeRound({ resolved: leverage, actions: MIXED });
    expect(a.status).toBe("SCORED");
    expect(b.status).toBe("SCORED");
    expect(a.scores!.strengthScore).not.toBeCloseTo(b.scores!.strengthScore, 6);
  });

  it("상승만 하는 시나리오에서 1턴 매수 100% 후 보유한 경로의 R이 90 이상", () => {
    const round = analyzeRound({ resolved: risingOnly, actions: BUY_AND_HOLD });
    expect(round.status).toBe("SCORED");
    expect(round.scores!.returnScore).toBeGreaterThanOrEqual(90);
  });

  it("하락만 하는 시나리오에서 매수 후 계속 보유한 경로의 T가 낮다", () => {
    const round = analyzeRound({ resolved: fallingOnly, actions: BUY_AND_HOLD });
    expect(round.status).toBe("SCORED");
    expect(round.scores!.timingScore).toBeLessThan(10);
  });

  it("평균 비중 20% 미만 → INSUFFICIENT, 점수 없음", () => {
    // 매수 50% 후 다음 턴 전량 매도 → 평균 비중 ≈ 0.5/5 = 0.1
    const round = analyzeRound({ resolved: stock, actions: ["BUY_50", "SELL_ALL", "HOLD", "HOLD", "HOLD"] });
    expect(round.metrics.avgWeight).toBeLessThan(0.2);
    expect(round.status).toBe("INSUFFICIENT");
    expect(round.scores).toBeNull();
  });

  it("관망만 한 경로는 위험 관리 만점 비교 대상이 되지 않는다 (K는 비슷한 비중 경로끼리)", () => {
    const set = enumeratePaths(stock);
    const user = summarizePath(simulatePath(stock, BUY_AND_HOLD), BUY_AND_HOLD);
    const scores = scorePath(user, set);
    expect(scores.riskPathCount).toBeLessThan(set.paths.length);
    expect(scores.riskPathCount).toBeGreaterThanOrEqual(1);
  });

  it("모든 점수가 0~100 범위", () => {
    for (const resolved of [stock, leverage, inverse, risingOnly, fallingOnly]) {
      const set = enumeratePaths(resolved);
      set.paths.forEach((p, i) => {
        if (i % 7 !== 0) return;
        const s = scorePath(p, set);
        for (const v of [s.returnScore, s.riskScore, s.timingScore, s.strengthScore, s.displayScore]) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(100);
        }
      });
    }
  });

  it("라운드 1개 분석이 300ms 이내 (메모이즈 없이)", () => {
    for (const resolved of [stock, leverage, inverse]) {
      clearPathCache();
      const start = performance.now();
      analyzeRound({ resolved, actions: MIXED });
      expect(performance.now() - start).toBeLessThan(300);
    }
  });
});

describe("최종 결과", () => {
  it("동점 유형은 공동 순위 (정수 반올림 기준)", () => {
    const ranking = rankTypes([
      { typeCode: "TYPE_03", strengthScore: 50.2 },
      { typeCode: "TYPE_02", strengthScore: 69.6 },
      { typeCode: "TYPE_01", strengthScore: 70.4 },
    ]);
    expect(ranking.map((r) => [r.typeCode, r.displayScore, r.rank])).toEqual([
      ["TYPE_01", 70, 1],
      ["TYPE_02", 70, 1],
      ["TYPE_03", 50, 3],
    ]);
  });

  it("1위 동점이면 공동 대표 유형, 신뢰도 낮음", () => {
    const result = analyzeAssessment([
      { resolved: stock, actions: MIXED, typeCode: "TYPE_01" },
      { resolved: stock, actions: MIXED, typeCode: "TYPE_04" },
    ]);
    expect(result.representativeTypes).toEqual(["TYPE_01", "TYPE_04"]);
    expect(result.ranking.map((r) => r.rank)).toEqual([1, 1]);
    expect(result.confidence!.level).toBe("LOW");
  });

  it("SCORED 1개면 대표 성향 없음", () => {
    const result = analyzeAssessment([
      { resolved: stock, actions: MIXED },
      { resolved: leverage, actions: ALL_HOLD },
      { resolved: inverse, actions: ALL_HOLD },
    ]);
    expect(result.ranking).toHaveLength(1);
    expect(result.representativeTypes).toEqual([]);
    expect(result.noRepresentativeReason).toBe("NOT_ENOUGH_SCORED");
    expect(result.confidence).toBeNull();
    expect(result.excluded.map((e) => e.status)).toEqual(["WATCH", "WATCH"]);
    expect(result.overallScore).toBeCloseTo(result.ranking[0]!.strengthScore);
  });

  it("신뢰도: 점수 차 >15 높음, 5~15 보통, <5 낮음, 누적 규칙으로 한 단계 상향", () => {
    const rank = (a: number, b: number) =>
      rankTypes([
        { typeCode: "TYPE_01", strengthScore: a },
        { typeCode: "TYPE_02", strengthScore: b },
      ]);
    const top = ["TYPE_01"];
    expect(computeConfidence(rank(80, 64), top)!.level).toBe("HIGH");
    expect(computeConfidence(rank(80, 65), top)!.level).toBe("MEDIUM");
    expect(computeConfidence(rank(80, 75), top)!.level).toBe("MEDIUM");
    expect(computeConfidence(rank(80, 76), top)!.level).toBe("LOW");

    const prior = (codes: string[]) => ({ representativeTypes: codes, scoreByType: {} });
    // 누적 3회, TYPE_01 1위 2회 → 낮음 → 보통
    const boosted = computeConfidence(rank(80, 76), top, [prior(["TYPE_01"]), prior(["TYPE_02"])])!;
    expect(boosted).toMatchObject({ baseLevel: "LOW", level: "MEDIUM", boosted: true, diagnosisCount: 3, topCount: 2 });
    // 누적 2회뿐이면 상향 없음
    expect(computeConfidence(rank(80, 76), top, [prior(["TYPE_01"])])!.boosted).toBe(false);
  });

  it("이전 결과 배열로 유형별 누적 평균을 만든다", () => {
    const result = analyzeAssessment(
      [
        { resolved: stock, actions: MIXED },
        { resolved: leverage, actions: MIXED },
      ],
      [{ representativeTypes: ["TYPE_01"], scoreByType: { TYPE_01: 40 } }],
    );
    const now = result.scoreByType.TYPE_01!;
    expect(result.cumulative.TYPE_01).toEqual({ count: 2, sum: 40 + now, mean: (40 + now) / 2 });
    expect(result.cumulative.TYPE_02!.count).toBe(1);
  });
});

describe("보조 지표", () => {
  it("청산 0회면 승률 null(측정 불가), 자동 청산 사이클은 포함", () => {
    expect(analyzeRound({ resolved: stock, actions: ALL_HOLD }).metrics.winRate).toBeNull();
    const m = analyzeRound({ resolved: risingOnly, actions: BUY_AND_HOLD }).metrics;
    expect(m).toMatchObject({ closedCycles: 1, winningCycles: 1, winRate: 1, tradeCount: 1, holdingTurns: 5 });
    expect(m.downTurnAvgWeight).toBeNull();
  });

  it("매매 횟수·매수↔매도 반복·하락 턴 비중", () => {
    const m = analyzeRound({ resolved: stock, actions: ["BUY_100", "SELL_ALL", "BUY_100", "SELL_ALL", "HOLD"] }).metrics;
    expect(m.tradeCount).toBe(4);
    expect(m.flipCount).toBe(3);
    expect(m.closedCycles).toBe(2);
  });
});

describe("개인화 설명", () => {
  const FORBIDDEN = /적합|확률|가능성/;

  it("모든 문장에 실제 수치가 있고 확률·적합 표현이 없다", () => {
    const results = [
      analyzeAssessment([
        { resolved: stock, actions: MIXED },
        { resolved: leverage, actions: BUY_AND_HOLD },
        { resolved: inverse, actions: ["BUY_50", "HOLD", "SELL_ALL", "HOLD", "HOLD"] },
      ]),
      analyzeAssessment([
        { resolved: fallingOnly, actions: BUY_AND_HOLD, typeCode: "TYPE_01" },
        { resolved: leverage, actions: ALL_HOLD },
        { resolved: inverse, actions: ["BUY_50", "SELL_ALL", "HOLD", "HOLD", "HOLD"] },
      ]),
    ];
    for (const result of results) {
      const out = generateInsights(result, { strengths: Infinity, improvements: Infinity });
      const all = [...out.summary, ...out.typeDescriptions, ...out.strengths, ...out.improvements, ...out.notes];
      expect(all.length).toBeGreaterThan(3);
      for (const i of all) {
        expect(i.text).toMatch(/\d/);
        expect(i.text).not.toMatch(FORBIDDEN);
      }
    }
  });

  it("근거 수치가 없는 문장은 고르지 않는다 (하락 턴이 없으면 하락 대응 문장 없음)", () => {
    const result = analyzeAssessment([
      { resolved: risingOnly, actions: BUY_AND_HOLD, typeCode: "TYPE_01" },
      { resolved: stock, actions: MIXED, typeCode: "TYPE_02" },
    ]);
    const out = generateInsights(result, { strengths: Infinity, improvements: Infinity });
    const risingIds = [...out.strengths, ...out.improvements].filter((i) => i.typeCode === "TYPE_01").map((i) => i.id);
    expect(risingIds).not.toContain("strength.reduced_before_drop");
    expect(risingIds).not.toContain("improve.drop_exposure");
    expect(out.strengths.length).toBeGreaterThan(0);
  });

  it("관망 안내에 0인 값(근거 없음)을 넣지 않는다", () => {
    const result = analyzeAssessment([{ resolved: fallingOnly, actions: ALL_HOLD, typeCode: "TYPE_04" }]);
    const [note] = generateInsights(result).notes;
    expect(note!.text).toContain("피한 하락폭");
    expect(note!.text).not.toContain("놓친 상승폭");
    expect(note!.text).not.toContain("0.00%");
  });

  it("기본 개수: 강점 2개 이하, 개선할 점 1개 이하", () => {
    const result = analyzeAssessment([
      { resolved: stock, actions: MIXED },
      { resolved: leverage, actions: BUY_AND_HOLD },
    ]);
    const out = generateInsights(result);
    expect(out.strengths.length).toBeLessThanOrEqual(2);
    expect(out.improvements.length).toBeLessThanOrEqual(1);
  });
});

// 타입 검사용: ResolvedScenario가 테스트 헬퍼와 맞는지
void (risingOnly satisfies ResolvedScenario);
