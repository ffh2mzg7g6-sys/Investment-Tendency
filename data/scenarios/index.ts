/**
 * 시나리오 목록 (SPEC 15장).
 * 정적 export(앱인토스 WebView)에서는 런타임에 폴더를 읽을 수 없으므로 JSON을 여기서 직접 불러온다.
 * 새 시나리오를 추가하면 아래 import와 RAW_SCENARIOS에 한 줄씩 더한다.
 * 빠뜨리면 tests/scenarios.test.ts와 npm run validate가 실패한다.
 */
import { ScenarioSchema, type Scenario, type ScenarioPool, type ScenarioType } from "@/types/scenario";

import chal01 from "./ch-01.json";
import chal02 from "./ch-02.json";
import chal03 from "./ch-03.json";
import chal04 from "./ch-04.json";
import chal05 from "./ch-05.json";
import chal06 from "./ch-06.json";
import chal07 from "./ch-07.json";
import dxInv01 from "./dx-inv-01.json";
import dxInv02 from "./dx-inv-02.json";
import dxInv03 from "./dx-inv-03.json";
import dxLev01 from "./dx-lev-01.json";
import dxLev02 from "./dx-lev-02.json";
import dxLev03 from "./dx-lev-03.json";
import dxStock01 from "./dx-stock-01.json";
import dxStock02 from "./dx-stock-02.json";
import dxStock03 from "./dx-stock-03.json";
import dxVol01 from "./dx-vol-01.json";
import dxVol02 from "./dx-vol-02.json";
import dxVol03 from "./dx-vol-03.json";
import trInv01 from "./tr-inv-01.json";
import trInv02 from "./tr-inv-02.json";
import trLev01 from "./tr-lev-01.json";
import trLev02 from "./tr-lev-02.json";
import trStock01 from "./tr-stock-01.json";
import trStock02 from "./tr-stock-02.json";
import trVol01 from "./tr-vol-01.json";
import trVol02 from "./tr-vol-02.json";

/** 검증 전 JSON 그대로 */
export const RAW_SCENARIOS: readonly unknown[] = [
  dxStock01, dxStock02, dxStock03,
  dxLev01, dxLev02, dxLev03,
  dxInv01, dxInv02, dxInv03,
  dxVol01, dxVol02, dxVol03,
  chal01, chal02, chal03, chal04, chal05, chal06, chal07,
  trStock01, trStock02, trLev01, trLev02, trInv01, trInv02, trVol01, trVol02,
];

function parseAll(raw: readonly unknown[]): Scenario[] {
  const ids = new Set<string>();
  return raw.map((json, i) => {
    const result = ScenarioSchema.safeParse(json);
    if (!result.success) {
      const id = (json as { scenarioId?: unknown } | null)?.scenarioId ?? `#${i}`;
      throw new Error(`시나리오 ${String(id)} 검증 실패: ${result.error.message}`);
    }
    if (ids.has(result.data.scenarioId)) {
      throw new Error(`시나리오 ID가 겹쳐요: ${result.data.scenarioId}`);
    }
    ids.add(result.data.scenarioId);
    return result.data;
  });
}

/** Zod 검증을 통과한 전체 시나리오 (불러올 때 한 번 검증) */
export const SCENARIOS: readonly Scenario[] = parseAll(RAW_SCENARIOS);

const byId = new Map(SCENARIOS.map((s) => [s.scenarioId, s]));

export interface ScenarioFilter {
  pool?: ScenarioPool;
  type?: ScenarioType;
}

/** pool·type으로 거른다. 순서는 RAW_SCENARIOS 순서 그대로 */
export function getScenarios(filter: ScenarioFilter = {}): Scenario[] {
  return SCENARIOS.filter(
    (s) => (filter.pool === undefined || s.pool === filter.pool) && (filter.type === undefined || s.scenarioType === filter.type),
  );
}

export function getScenariosByPool(pool: ScenarioPool): Scenario[] {
  return getScenarios({ pool });
}

export function getScenariosByType(type: ScenarioType): Scenario[] {
  return getScenarios({ type });
}

export function getScenarioById(scenarioId: string): Scenario | undefined {
  return byId.get(scenarioId);
}
