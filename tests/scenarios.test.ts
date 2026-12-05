import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import briefingsJson from "@/data/mock/briefings.json";
import {
  getScenarioById,
  getScenarios,
  getScenariosByPool,
  getScenariosByType,
  RAW_SCENARIOS,
  SCENARIOS,
} from "@/data/scenarios";
import { resolveScenario } from "@/features/trading/engine";
import { BriefingListSchema } from "@/types/briefing";
import { ScenarioSchema } from "@/types/scenario";

const scenarioDir = fileURLToPath(new URL("../data/scenarios/", import.meta.url));
const TYPES = ["stock", "leverage", "inverse", "volatility"] as const;

describe("data/scenarios", () => {
  it("폴더의 JSON을 index.ts가 빠짐없이 불러온다", () => {
    const files = readdirSync(scenarioDir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(/\.json$/, ""))
      .sort();
    expect(SCENARIOS.map((s) => s.scenarioId).sort()).toEqual(files);
    expect(RAW_SCENARIOS).toHaveLength(files.length);
  });

  it("모든 시나리오가 스키마를 통과한다", () => {
    for (const raw of RAW_SCENARIOS) expect(ScenarioSchema.safeParse(raw).success).toBe(true);
  });

  it("pool·유형별 수량을 지킨다 (SPEC 15장)", () => {
    for (const type of TYPES) {
      expect(getScenarios({ pool: "diagnosis", type }).length).toBeGreaterThanOrEqual(3);
      expect(getScenarios({ pool: "training", type }).length).toBeGreaterThanOrEqual(2);
    }
    expect(getScenariosByPool("challenge").length).toBeGreaterThanOrEqual(7);
  });

  it("진단·훈련 풀은 같은 유형 안에서 패턴이 겹치지 않는다", () => {
    for (const pool of ["diagnosis", "training"] as const) {
      for (const type of TYPES) {
        const patterns = getScenarios({ pool, type }).map((s) => s.pattern);
        expect(new Set(patterns).size).toBe(patterns.length);
      }
    }
  });

  it("조회 함수가 pool·유형으로 거른다", () => {
    const lev = getScenarios({ pool: "diagnosis", type: "leverage" });
    expect(lev.length).toBeGreaterThan(0);
    expect(lev.every((s) => s.pool === "diagnosis" && s.scenarioType === "leverage")).toBe(true);
    expect(getScenariosByType("inverse").every((s) => s.leverageMultiplier === -1)).toBe(true);
    expect(getScenarios()).toHaveLength(SCENARIOS.length);
    expect(getScenarioById("dx-stock-01")?.scenarioType).toBe("stock");
    expect(getScenarioById("없는-시나리오")).toBeUndefined();
  });

  it("레버리지·인버스는 기초지수만 담고, 모든 시나리오가 시드 변형 후 가격을 만든다", () => {
    for (const s of SCENARIOS) {
      if (s.leverageMultiplier !== 1) {
        expect(s.underlying).toBeDefined();
        expect(s.turns).toBeUndefined();
      }
      for (const seed of [1, 99]) {
        const resolved = resolveScenario(s, seed);
        expect(resolved.prices).toHaveLength(6);
        expect(resolved.prices.every((p) => Number.isInteger(p) && p > 0)).toBe(true);
      }
    }
  });
});

describe("data/mock/briefings.json", () => {
  it("가상 시장 브리핑 30개가 스키마를 통과한다", () => {
    const list = BriefingListSchema.parse(briefingsJson);
    expect(list).toHaveLength(30);
  });
});
