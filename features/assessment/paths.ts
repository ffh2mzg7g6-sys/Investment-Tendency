/**
 * 비교 경로 생성 (SPEC 9장 "비교 경로 생성", PLAN 6.1).
 * 매매 계산은 모두 매매 엔진 함수(getAvailableActions·applyAction·advanceTurn·simulatePath)로 한다.
 */
import {
  advanceTurn,
  applyAction,
  createRoundState,
  engineConfigFor,
  getAvailableActions,
  simulatePath,
} from "@/features/trading/engine";
import type { PathSet, PathStats } from "@/types/assessment";
import type { Action, ResolvedScenario, RoundResult, RoundState, TradeRecord } from "@/types/trading";
import { timingRaw } from "./scores";

/** 실행 중 메모이즈. 시드마다 가격이 달라지므로 키에 시드를 넣는다 (PLAN D-1) */
const CACHE_LIMIT = 16;
const cache = new Map<string, PathSet>();

export function pathCacheKey(resolved: Pick<ResolvedScenario, "scenarioId" | "scenarioVersion" | "seed">): string {
  return `${resolved.scenarioId}@${resolved.scenarioVersion}#${resolved.seed}`;
}

/** 턴별 체결 후 (보유 수량, 현금) 나열. 같은 키 = 같은 경로 */
export function pathKey(records: readonly Pick<TradeRecord, "qtyAfter" | "cashAfter">[]): string {
  return records.map((r) => `${r.qtyAfter}:${r.cashAfter}`).join("|");
}

/** simulatePath 결과 → 비교용 요약 */
export function summarizePath(result: RoundResult, actions: readonly Action[]): PathStats {
  const weights = result.weights;
  return {
    actions: [...actions],
    key: pathKey(result.records),
    returnPct: result.returnPct,
    mddPct: result.mddPct,
    avgWeight: weights.reduce((a, b) => a + b, 0) / weights.length,
    timingRaw: timingRaw(weights, result.priceReturns),
  };
}

/**
 * 5턴 × 5행동(최대 3,125개) 경로를 만든다.
 * - 실행할 수 없는 행동은 그 가지에서 잘라낸다.
 * - 같은 부모에서 체결 결과(수량·현금)가 같은 행동은 이후가 모두 같으므로 하나만 남긴다.
 *   부모가 다르면 이전 턴 결과가 이미 다르므로, 이것으로 "턴별 체결 결과가 같은 경로"가 정확히 합쳐진다.
 * - 남은 경로마다 simulatePath로 전체 결과를 계산한다.
 */
export function enumeratePaths(resolved: ResolvedScenario): PathSet {
  const cacheKey = pathCacheKey(resolved);
  const cached = cache.get(cacheKey);
  if (cached) {
    // LRU: 최근 사용으로 옮긴다
    cache.delete(cacheKey);
    cache.set(cacheKey, cached);
    return cached;
  }

  const config = engineConfigFor(resolved);
  const turns = resolved.prices.length - 1;
  const sequences: Action[][] = [];

  const visit = (state: RoundState, prefix: Action[]) => {
    const t = prefix.length;
    if (t === turns) {
      sequences.push(prefix);
      return;
    }
    const price = resolved.prices[t]!;
    const seen = new Set<string>();
    for (const quote of getAvailableActions(state, price, config)) {
      if (!quote.available) continue;
      const outcome = `${quote.qtyAfter}:${quote.cashAfter}`;
      if (seen.has(outcome)) continue;
      seen.add(outcome);
      const filled = applyAction(state, quote.action, price, config).state;
      visit(advanceTurn(filled, resolved.prices[t + 1]!), [...prefix, quote.action]);
    }
  };
  visit(createRoundState({ initialCapital: resolved.initialCapital, turnsPerRound: turns }), []);

  const unique = new Map<string, PathStats>();
  for (const actions of sequences) {
    const stats = summarizePath(simulatePath(resolved, actions), actions);
    if (!unique.has(stats.key)) unique.set(stats.key, stats);
  }

  const set: PathSet = {
    cacheKey,
    scenarioId: resolved.scenarioId,
    scenarioVersion: resolved.scenarioVersion,
    seed: resolved.seed,
    paths: [...unique.values()],
  };
  cache.set(cacheKey, set);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
  return set;
}

/** 테스트·메모리 정리용 */
export function clearPathCache(): void {
  cache.clear();
}
