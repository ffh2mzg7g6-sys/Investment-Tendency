import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { diagnosisRounds } from "@/config/rounds";
import { getScenarios } from "@/data/scenarios";
import {
  acknowledgeGuide,
  buildDiagnosisRecord,
  computeScreen,
  createDiagnosisSession,
  getSessionProgress,
  moveToNextRound,
  planDiagnosisRounds,
  recordAction,
  resolvePlan,
} from "@/features/trading/play/session";
import { appRegistry, createMemoryBackend, createStorage, setStorageForTesting } from "@/services/storage";
import { useHistoryStore, useTestStore } from "@/stores";
import { DiagnosisRecordSchema, DiagnosisSessionSchema, type DiagnosisSession } from "@/types/session";
import type { Action } from "@/types/trading";
import { mulberry32 } from "@/utils/random";

const T = "2026-12-05T00:00:00.000Z";

function newSession(seedBase = 7): DiagnosisSession {
  const rng = mulberry32(seedBase);
  const plans = planDiagnosisRounds({ random: rng, nextSeed: () => Math.floor(rng() * 0xffffffff) });
  return createDiagnosisSession({ sessionId: "sess", startedAt: T, plans });
}

/** 가이드를 넘기고 행동을 기록한다 */
function play(session: DiagnosisSession, actions: Action[]): DiagnosisSession {
  let s = acknowledgeGuide(session);
  const start = s.progress[s.roundIndex]!.trades.length;
  actions.forEach((a, i) => {
    const next = recordAction(s, a, start + i + 1, T);
    if (!next) throw new Error(`기록 실패: ${a}`);
    s = next;
  });
  return s;
}

describe("라운드 계획 (SPEC 6장)", () => {
  it("4라운드에 라운드 유형에 맞는 진단 시나리오와 시드를 배정한다", () => {
    const session = newSession();
    expect(session.rounds).toHaveLength(4);
    session.rounds.forEach((plan, i) => {
      const cfg = diagnosisRounds[i]!;
      const ids = getScenarios({ pool: "diagnosis", type: cfg.scenarioType }).map((s) => s.scenarioId);
      expect(ids).toContain(plan.scenarioId);
      expect(Number.isInteger(plan.seed)).toBe(true);
    });
    expect(DiagnosisSessionSchema.safeParse(session).success).toBe(true);
    // 레버리지·인버스 라운드만 상품 안내 카드를 보여준다
    expect(session.progress.map((p) => p.guideAcknowledged)).toEqual([true, false, false, true]);
  });

  it("직전 진단과 같은 시나리오를 피한다", () => {
    for (let k = 0; k < 30; k += 1) {
      const previous = newSession(k).rounds;
      const rng = mulberry32(1000 + k);
      const plans = planDiagnosisRounds({ previousPlans: previous, random: rng, nextSeed: () => k });
      plans.forEach((p, i) => expect(p.scenarioId).not.toBe(previous[i]!.scenarioId));
    }
  });
});

describe("화면 데이터: 현재 턴까지만 (SPEC 7장, 20장)", () => {
  it("판단 t에서는 프리히스토리 20봉 + t개 시점, 현재 턴 뉴스만 담는다", () => {
    let session = newSession(11);
    for (let t = 1; t <= 5; t += 1) {
      const screen = computeScreen(session);
      expect(screen.stage).toBe("DECIDE");
      if (screen.stage !== "DECIDE") return;
      const resolved = resolvePlan(session.rounds[0]!);
      expect(screen.header.turn).toBe(t);
      expect(screen.play.chart.candles).toHaveLength(20 + t);
      expect(screen.play.price).toBe(resolved.prices[t - 1]);
      expect(screen.play.news.map((n) => n.id)).toEqual(resolved.turns[t - 1]!.news.map((n) => n.id));

      // 미래 시점의 뉴스 ID·문구와 가격 봉이 화면 데이터 어디에도 없다
      const json = JSON.stringify(screen);
      for (let f = t; f < resolved.turns.length; f += 1) {
        for (const n of resolved.turns[f]!.news) {
          expect(json).not.toContain(n.id);
          expect(json).not.toContain(n.text);
        }
      }
      const visibleCloses = screen.play.chart.candles.map((c) => c.close);
      expect(visibleCloses.at(-1)).toBe(resolved.prices[t - 1]);
      session = play(session, ["HOLD"]);
    }
  });

  it("store에도 미래 가격·뉴스가 없다", () => {
    const backend = createMemoryBackend();
    setStorageForTesting(createStorage(backend, appRegistry));
    const store = useTestStore;
    store.setState({ hydrated: true, session: null, screen: null, submitting: false, finishing: false, error: null });
    store.getState().start();
    const s = store.getState();
    const resolved = resolvePlan(s.session!.rounds[0]!);
    const json = JSON.stringify({ session: s.session, screen: s.screen });
    for (let f = 1; f < resolved.turns.length; f += 1) {
      for (const n of resolved.turns[f]!.news) expect(json).not.toContain(n.id);
    }
    // 저장된 세션에는 가격이 없다
    expect(backend.dump()["it:activeSession"]).not.toContain(String(resolved.prices[1]));
    setStorageForTesting(null);
  });

  it("레버리지 라운드는 기초지수 차트도 같은 범위까지만 준다", () => {
    let session = newSession(3);
    session = play(session, ["BUY_100", "HOLD", "HOLD", "HOLD", "HOLD"]);
    session = moveToNextRound(session)!;
    const guide = computeScreen(session);
    expect(guide.stage).toBe("GUIDE");
    session = play(session, ["HOLD", "HOLD"]);
    const screen = computeScreen(session);
    if (screen.stage !== "DECIDE") throw new Error(screen.stage);
    expect(screen.play.chart.underlying).toHaveLength(23);
    expect(screen.play.chart.candles).toHaveLength(23);
  });

  it("라운드를 마치면 자동 정산 결과와 전체 가격 흐름을 공개한다", () => {
    let session = newSession(5);
    session = play(session, ["BUY_100", "HOLD", "SELL_50", "HOLD", "HOLD"]);
    const screen = computeScreen(session);
    expect(screen.stage).toBe("ROUND_RESULT");
    if (screen.stage !== "ROUND_RESULT") return;
    expect(screen.result.chart.candles).toHaveLength(26);
    expect(screen.result.tradeCount).toBe(2);
    expect(screen.result.liquidatedQty).toBeGreaterThan(0);
    expect(screen.result.chart.markers.map((m) => m.label)).toEqual(["매수", "매도", "청산"]);
    expect(JSON.stringify(screen)).not.toMatch(/strengthScore|displayScore/);
  });
});

describe("이어하기와 중복 체결 방지", () => {
  it("저장했다 다시 읽어도 같은 턴·같은 가격 (새로고침)", () => {
    let session = newSession(21);
    session = play(session, ["BUY_50", "HOLD"]);
    const before = computeScreen(session);
    const reloaded = DiagnosisSessionSchema.parse(JSON.parse(JSON.stringify(session)));
    expect(computeScreen(reloaded)).toEqual(before);
  });

  it("같은 턴 번호로 두 번 기록하면 두 번째는 무시된다", () => {
    const session = play(newSession(2), []);
    const once = recordAction(session, "BUY_100", 1, T)!;
    expect(recordAction(once, "BUY_100", 1, T)).toBeNull();
    expect(once.progress[0]!.trades).toHaveLength(1);
  });

  it("상품 안내를 확인하기 전에는 체결하지 않는다", () => {
    let session = play(newSession(4), ["HOLD", "HOLD", "HOLD", "HOLD", "HOLD"]);
    session = moveToNextRound(session)!;
    expect(recordAction(session, "HOLD", 1, T)).toBeNull();
  });

  describe("store", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      setStorageForTesting(createStorage(createMemoryBackend(), appRegistry));
      useHistoryStore.setState({ hydrated: true, diagnoses: [] });
      useTestStore.setState({ hydrated: true, session: null, screen: null, submitting: false, finishing: false, error: null });
    });
    afterEach(() => {
      vi.useRealTimers();
      setStorageForTesting(null);
    });

    it("매수 버튼을 빠르게 여러 번 눌러도 한 번만 체결된다", () => {
      const store = useTestStore;
      store.getState().start();
      const results = Array.from({ length: 10 }, () => store.getState().act("BUY_50", 1));
      expect(results.filter(Boolean)).toHaveLength(1);
      expect(store.getState().session!.progress[0]!.trades).toHaveLength(1);
      expect(store.getState().submitting).toBe(true);
      // 잠금이 풀린 뒤에도 같은 턴 번호는 체결되지 않는다
      vi.advanceTimersByTime(1000);
      expect(store.getState().submitting).toBe(false);
      expect(store.getState().act("BUY_50", 1)).toBe(false);
      expect(store.getState().act("BUY_50", 2)).toBe(true);
      expect(store.getState().session!.progress[0]!.trades).toHaveLength(2);
    });

    it("4라운드 20턴을 끝까지 진행하고 진단 기록을 저장한다", () => {
      const store = useTestStore;
      store.getState().start();
      const actions: Action[] = ["BUY_100", "HOLD", "SELL_50", "BUY_50", "SELL_ALL"];
      for (let r = 0; r < 4; r += 1) {
        if (store.getState().screen?.stage === "GUIDE") store.getState().acknowledgeGuide();
        actions.forEach((a, i) => {
          const screen = store.getState().screen;
          expect(screen?.stage).toBe("DECIDE");
          // 불가능한 행동이면 관망
          const available = screen?.stage === "DECIDE" && screen.play.buttons.find((b) => b.action === a)?.available;
          expect(store.getState().act(available ? a : "HOLD", i + 1)).toBe(true);
          vi.advanceTimersByTime(500);
        });
        expect(store.getState().screen?.stage).toBe("ROUND_RESULT");
        if (r < 3) store.getState().nextRound();
      }
      const id = store.getState().finish();
      expect(id).toBeTruthy();
      expect(store.getState().session).toBeNull();
      const saved = useHistoryStore.getState().diagnoses;
      expect(saved).toHaveLength(1);
      expect(saved[0]!.id).toBe(id);
      expect(saved[0]!.rounds.every((r) => r.records.length === 5)).toBe(true);
      expect(DiagnosisRecordSchema.safeParse(saved[0]).success).toBe(true);
    });
  });
});

describe("진단 기록", () => {
  it("분석 엔진 결과와 매매 기록을 담고 스키마를 통과한다", () => {
    let session = newSession(9);
    for (let r = 0; r < 4; r += 1) {
      session = play(session, ["BUY_100", "HOLD", "HOLD", "SELL_ALL", "HOLD"]);
      if (r < 3) session = moveToNextRound(session)!;
    }
    expect(getSessionProgress(session).allFinished).toBe(true);
    const record = buildDiagnosisRecord(session, [], { id: "d1", completedAt: T });
    expect(DiagnosisRecordSchema.safeParse(JSON.parse(JSON.stringify(record))).success).toBe(true);
    expect(record.result.rounds.map((r) => r.typeCode)).toEqual(["TYPE_01", "TYPE_02", "TYPE_03", "TYPE_04"]);
    expect(record.rounds[0]!.prices).toHaveLength(6);
  });

  it("끝나지 않은 세션은 기록을 만들지 않는다", () => {
    expect(() => buildDiagnosisRecord(newSession(1), [], { id: "x", completedAt: T })).toThrow();
  });
});
