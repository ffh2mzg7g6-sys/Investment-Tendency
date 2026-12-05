import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TIMING_NOTE } from "@/data/copy/report";
import { buildReportView } from "@/features/report/reportModel";
import { isPremiumUnlocked } from "@/features/report/premium";
import {
  acknowledgeGuide,
  buildDiagnosisRecord,
  computeScreen,
  createDiagnosisSession,
  moveToNextRound,
  planDiagnosisRounds,
  recordAction,
} from "@/features/trading/play/session";
import { appRegistry, createMemoryBackend, createStorage, setStorageForTesting } from "@/services/storage";
import { findDiagnosis, useHistoryStore, useTestStore } from "@/stores";
import type { DiagnosisRecord, DiagnosisSession } from "@/types/session";
import type { Action } from "@/types/trading";
import { mulberry32 } from "@/utils/random";

const T = "2026-12-05T00:00:00.000Z";

/** 개발용 자동 플레이 전략: 턴 번호(1..5) → 행동. 실행할 수 없는 행동이면 관망한다 */
type Strategy = (turn: number) => Action;

const STRATEGIES = {
  /** 첫 턴 전액 매수 후 끝까지 보유 */
  buyAndHold: (turn: number): Action => (turn === 1 ? "BUY_100" : "HOLD"),
  /** 20턴 모두 관망 */
  watchOnly: (): Action => "HOLD",
  /** 섞어서 */
  mixed: (turn: number): Action => (["BUY_50", "HOLD", "SELL_50", "BUY_100", "SELL_ALL"] as const)[turn - 1]!,
} satisfies Record<string, Strategy>;

function newSession(seedBase: number): DiagnosisSession {
  const rng = mulberry32(seedBase);
  const plans = planDiagnosisRounds({ random: rng, nextSeed: () => Math.floor(rng() * 0xffffffff) });
  return createDiagnosisSession({ sessionId: `sess-${seedBase}`, startedAt: T, plans });
}

/** 세션 함수로 4라운드 20턴을 자동 진행한다 */
function autoPlay(session: DiagnosisSession, strategy: Strategy): DiagnosisSession {
  let s = session;
  for (let r = 0; r < s.rounds.length; r += 1) {
    s = acknowledgeGuide(s);
    for (let turn = 1; turn <= 5; turn += 1) {
      const screen = computeScreen(s);
      if (screen.stage !== "DECIDE") throw new Error(`판단 단계가 아니에요: ${screen.stage}`);
      const wanted = strategy(turn);
      const ok = screen.play.buttons.find((b) => b.action === wanted)?.available;
      s = recordAction(s, ok ? wanted : "HOLD", turn, T)!;
    }
    if (r < s.rounds.length - 1) s = moveToNextRound(s)!;
  }
  return s;
}

function diagnose(seedBase: number, strategy: Strategy, id: string): DiagnosisRecord {
  return buildDiagnosisRecord(autoPlay(newSession(seedBase), strategy), [], { id, completedAt: T });
}

/** 화면에 나가는 모든 문장 */
function allTexts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(allTexts);
  if (value && typeof value === "object") return Object.values(value).flatMap(allTexts);
  return [];
}

describe("결과 리포트: 서로 다르게 플레이한 3가지 기록 (같은 시나리오·시드)", () => {
  // 시나리오·시드가 같으므로 결과 차이는 플레이 방식에서만 나온다
  const SEED = 42;
  const records = {
    buyAndHold: diagnose(SEED, STRATEGIES.buyAndHold, "d-buy"),
    watchOnly: diagnose(SEED, STRATEGIES.watchOnly, "d-watch"),
    mixed: diagnose(SEED, STRATEGIES.mixed, "d-mixed"),
  };
  const views = {
    buyAndHold: buildReportView(records.buyAndHold),
    watchOnly: buildReportView(records.watchOnly),
    mixed: buildReportView(records.mixed),
  };

  it("세 기록은 같은 시나리오·시드로 플레이했다", () => {
    const plans = (r: DiagnosisRecord) => r.rounds.map((x) => `${x.scenarioId}#${x.seed}`);
    expect(plans(records.watchOnly)).toEqual(plans(records.buyAndHold));
    expect(plans(records.mixed)).toEqual(plans(records.buyAndHold));
  });

  it("라운드별 수익률·매매 횟수·순위가 서로 다르다", () => {
    const returns = Object.values(views).map((v) => JSON.stringify(v.basic.rounds.map((r) => r.returnPct)));
    expect(new Set(returns).size).toBe(3);
    expect(views.buyAndHold.basic.totals.tradeCount).toBe(4);
    expect(views.watchOnly.basic.totals.tradeCount).toBe(0);
    expect(views.mixed.basic.totals.tradeCount).toBeGreaterThan(4);
    expect(JSON.stringify(views.mixed.ranking)).not.toBe(JSON.stringify(views.buyAndHold.ranking));
    expect(views.mixed.representative).not.toEqual(views.buyAndHold.representative);
  });

  it("매수 후 보유: 모든 라운드가 점수를 받고 대표 성향이 정해진다", () => {
    const v = views.buyAndHold;
    expect(v.ranking).toHaveLength(4);
    expect(v.excluded).toHaveLength(0);
    expect(v.representative.kind).toBe("SELECTED");
    // 매수 1번 + 자동 청산 1번 = 라운드마다 사이클 1개
    expect(v.basic.totals.closedCycles).toBe(4);
    expect(v.premium.timing.items.every((i) => i.side === "buy")).toBe(true);
  });

  it("전부 관망: 대표 성향을 강제로 정하지 않고 관망 전략 카드로 보여준다", () => {
    const r = records.watchOnly.result;
    const v = views.watchOnly;
    expect(r.representativeTypes).toEqual([]);
    expect(r.confidence).toBeNull();
    expect(v.representative.kind).toBe("NONE");
    if (v.representative.kind !== "NONE") return;
    expect(v.representative.scoredRounds).toBe(0);
    expect(v.representative.reason).toContain("관망한 라운드 4개");
    expect(v.ranking).toEqual([]);
    expect(v.excluded.map((e) => e.status)).toEqual(["WATCH", "WATCH", "WATCH", "WATCH"]);
    v.excluded.forEach((e, i) => {
      expect(e.watch).toEqual(r.rounds[i]!.watch);
      expect(e.watch!.missedRisePct + e.watch!.avoidedDropPct).toBeGreaterThan(0);
    });
    // 승률은 측정 불가, 수익률은 0
    expect(v.basic.totals.winRate).toBeNull();
    expect(v.basic.rounds.every((x) => x.winRate === null && x.returnPct === 0)).toBe(true);
    expect(v.premium.timing.items).toEqual([]);
    expect(v.premium.maxLoss).toBeNull();
    expect(v.premium.training?.reason).toContain("매수 0회");
  });

  it("섞어서: 승률·손실 구간·반복 행동이 실제 기록에서 나온다", () => {
    const v = views.mixed;
    expect(v.basic.totals.closedCycles).toBeGreaterThan(0);
    expect(v.basic.totals.winRate).not.toBeNull();
    const counts = Object.fromEntries(v.premium.habits.actionCounts.map((c) => [c.action, c.count]));
    const actions = records.mixed.rounds.flatMap((r) => r.records.map((x) => x.action));
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(20);
    expect(counts.HOLD).toBe(actions.filter((a) => a === "HOLD").length);
  });

  it("점수는 저장된 분석 결과 그대로다 (다시 계산하거나 지어내지 않는다)", () => {
    for (const key of ["buyAndHold", "mixed"] as const) {
      const result = records[key].result;
      const v = views[key];
      expect(v.ranking.map((r) => [r.typeCode, r.rank, r.displayScore])).toEqual(
        result.ranking.map((r) => [r.typeCode, r.rank, r.displayScore]),
      );
      if (v.representative.kind === "SELECTED") expect(v.representative.displayScore).toBe(result.ranking[0]!.displayScore);
      v.premium.detailScores.forEach((d) => {
        const s = result.rounds.find((x) => x.typeCode === d.typeCode)!.scores;
        expect(d.scores?.r ?? null).toBe(s?.returnScore ?? null);
        expect(d.scores?.t ?? null).toBe(s?.timingScore ?? null);
      });
      v.basic.rounds.forEach((row, i) => expect(row.finalEquity).toBe(records[key].rounds[i]!.settlement.finalEquity));
    }
  });

  it("턴별 복기의 자산 변화는 다음 가격 기준 자산과 맞물린다", () => {
    for (const v of Object.values(views)) {
      for (const replay of v.premium.replays) {
        expect(replay.prices).toHaveLength(6);
        expect(replay.turns[0]!.equityBefore).toBe(30_000_000);
        replay.turns.forEach((t, i) => {
          if (i > 0) expect(t.equityBefore).toBe(replay.turns[i - 1]!.equityAfter);
          expect(t.equityChange).toBe(t.equityAfter - t.equityBefore);
        });
      }
    }
  });

  it("문구 원칙: 적합 확률·능력 단정 표현이 없고, 점수는 '이번 시뮬레이션' 기준이다", () => {
    for (const v of Object.values(views)) {
      const texts = allTexts(v);
      for (const t of texts) {
        expect(t).not.toMatch(/적합|확률|당신은|능력이 (있|뛰어)|능력을 갖/);
        if (/타이밍 점수/.test(t)) expect(t).toContain("사후");
      }
      if (v.representative.kind === "SELECTED") {
        expect(v.representative.summary.join(" ")).toMatch(/이번 시뮬레이션에서 .+ 강점 점수가? \d+점/);
      }
    }
    expect(TIMING_NOTE).toContain("사후 가격 흐름에 대한 대응 결과");
  });

  it("매수 1회 후 매도 없이 보유한 라운드는 '비중을 조절했다'고 쓰지 않고 보유 행동을 설명한다", () => {
    const texts = [...views.buyAndHold.premium.strengths, ...views.buyAndHold.basic.strengths];
    expect(texts.some((t) => t.includes("오른 턴에 비중을 높이고 내린 턴에 낮춘"))).toBe(false);
    const result = records.buyAndHold.result;
    const highTiming = result.rounds.filter((r) => (r.scores?.timingScore ?? 0) >= 70);
    expect(highTiming.length).toBeGreaterThan(0);
    const held = views.buyAndHold.premium.strengths.filter((t) => t.includes("처음 매수한 뒤 끝까지 보유해 가격 흐름을 그대로 따라갔어요"));
    expect(held).toHaveLength(highTiming.length);
    held.forEach((t) => expect(t).toMatch(/1번째 판단에 처음 매수.*사후에 관찰된 가격 흐름 기준 매매 타이밍 점수는 \d+점/));
    // 매도가 있는 라운드에는 보유 문장을 쓰지 않는다
    expect(views.mixed.premium.strengths.some((t) => t.includes("끝까지 보유해"))).toBe(false);
  });

  it("프리미엄 잠금은 isPremiumUnlocked 하나로 정하고, 지금은 항상 잠겨 있다", () => {
    expect(isPremiumUnlocked("d-buy")).toBe(false);
    expect(isPremiumUnlocked("d-mixed")).toBe(false);
  });
});

describe("재도전 후에도 이전 리포트를 다시 열 수 있다 (store 자동 플레이)", () => {
  let backend: ReturnType<typeof createMemoryBackend>;

  beforeEach(() => {
    vi.useFakeTimers();
    backend = createMemoryBackend();
    setStorageForTesting(createStorage(backend, appRegistry));
    useHistoryStore.setState({ hydrated: true, diagnoses: [] });
    useTestStore.setState({ hydrated: true, session: null, screen: null, submitting: false, finishing: false, error: null });
  });
  afterEach(() => {
    vi.useRealTimers();
    setStorageForTesting(null);
  });

  /** 실제 화면과 같은 store 액션으로 20턴을 진행하고 진단 ID를 돌려준다 */
  function playThroughStore(strategy: Strategy): string {
    const store = useTestStore;
    store.getState().start();
    for (let r = 0; r < 4; r += 1) {
      if (store.getState().screen?.stage === "GUIDE") store.getState().acknowledgeGuide();
      for (let turn = 1; turn <= 5; turn += 1) {
        const screen = store.getState().screen;
        if (screen?.stage !== "DECIDE") throw new Error(`판단 단계가 아니에요: ${screen?.stage}`);
        const wanted = strategy(turn);
        const ok = screen.play.buttons.find((b) => b.action === wanted)?.available;
        expect(store.getState().act(ok ? wanted : "HOLD", turn)).toBe(true);
        vi.advanceTimersByTime(500);
      }
      if (r < 3) store.getState().nextRound();
    }
    const id = store.getState().finish();
    if (!id) throw new Error("진단을 저장하지 못했어요");
    return id;
  }

  it("새 시나리오로 새 기록을 만들고, 첫 리포트는 그대로 다시 열린다", () => {
    const first = playThroughStore(STRATEGIES.buyAndHold);
    const firstRecord = findDiagnosis(useHistoryStore.getState().diagnoses, first)!;
    const firstView = buildReportView(firstRecord, useHistoryStore.getState().diagnoses);
    expect(firstView.history).toBeNull();

    // 재도전: 직전 진단과 라운드별로 다른 시나리오
    const second = playThroughStore(STRATEGIES.mixed);
    expect(second).not.toBe(first);
    const diagnoses = useHistoryStore.getState().diagnoses;
    expect(diagnoses.map((d) => d.id)).toEqual([first, second]);
    const secondRecord = findDiagnosis(diagnoses, second)!;
    secondRecord.rounds.forEach((r, i) => expect(r.scenarioId).not.toBe(firstRecord.rounds[i]!.scenarioId));

    // 첫 리포트: 같은 내용으로 다시 열린다 (새로고침 후 저장소에서 다시 읽어도)
    useHistoryStore.setState({ hydrated: false, diagnoses: [] });
    useHistoryStore.getState().hydrate();
    const reloaded = useHistoryStore.getState().diagnoses;
    expect(reloaded.map((d) => d.id)).toEqual([first, second]);
    const reopened = buildReportView(findDiagnosis(reloaded, first)!, reloaded);
    expect(reopened).toEqual(firstView);

    // 두 번째 리포트: 진단 2회 → 유형별 점수 변화
    const secondView = buildReportView(findDiagnosis(reloaded, second)!, reloaded);
    expect(secondView.history?.points.map((p) => p.id)).toEqual([first, second]);
    secondView.history!.rows.forEach((row) => {
      const before = firstRecord.result.ranking.find((x) => x.typeCode === row.typeCode)?.displayScore ?? null;
      const now = secondRecord.result.ranking.find((x) => x.typeCode === row.typeCode)?.displayScore ?? null;
      expect(row.scores).toEqual([before, now]);
      expect(row.delta).toBe(before !== null && now !== null ? now - before : null);
    });
  });
});
