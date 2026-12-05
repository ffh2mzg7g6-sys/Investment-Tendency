/**
 * 진단 세션 로직 (React 무관 순수 함수, SPEC 6·7장, PLAN 1.3).
 *
 * - 저장되는 세션에는 시나리오 식별자(ID·버전·시드)와 사용자가 고른 행동만 있다.
 * - 가격 경로는 식별자로 엔진(resolveScenario)이 다시 만든다. 이 확정 경로는 모듈 안 캐시에만 두고 store에 넣지 않는다.
 * - 화면 데이터(computeScreen)는 현재 턴까지만 잘라서 만든다. 미래 가격·뉴스는 포함하지 않는다.
 * - 금액·비율 계산은 모두 매매 엔진 함수로 한다.
 */
import { diagnosisRounds, getRoundConfig } from "@/config/rounds";
import { getProductGuide, type ProductGuide } from "@/data/copy/productGuide";
import { getScenarioById, getScenarios } from "@/data/scenarios";
import { analyzeAssessment } from "@/features/assessment";
import {
  advanceTurn,
  applyAction,
  calcPositionValue,
  calcReturnPct,
  calcTotalEquity,
  calcUnrealizedPnl,
  calcWeight,
  createRoundState,
  engineConfigFor,
  getAvailableActions,
  resolveScenario,
  settleRound,
} from "@/features/trading/engine";
import type { PriorAssessment } from "@/types/assessment";
import type { Candle, LeverageMultiplier, NewsItem } from "@/types/scenario";
import type {
  DiagnosisRecord,
  DiagnosisRoundRecord,
  DiagnosisSession,
  RoundPlan,
  TradeEntry,
} from "@/types/session";
import type { Action, ResolvedScenario, RoundState, UnavailableReason } from "@/types/trading";

export type SessionErrorCode = "SCENARIO_NOT_FOUND" | "VERSION_MISMATCH" | "INVALID_TRADES" | "NOT_FINISHED";

export class SessionError extends Error {
  readonly code: SessionErrorCode;
  constructor(code: SessionErrorCode, message: string) {
    super(message);
    this.name = "SessionError";
    this.code = code;
  }
}

/* ───────── 테스트 시작: 4라운드 계획 확정 ───────── */

export interface PlanOptions {
  /** 직전 진단의 라운드 계획. 같은 시나리오를 피한다 */
  previousPlans?: readonly Pick<RoundPlan, "scenarioId">[];
  /** [0, 1) 난수 (시나리오 선택) */
  random: () => number;
  /** uint32 시드 생성 */
  nextSeed: () => number;
}

export function planDiagnosisRounds(options: PlanOptions): RoundPlan[] {
  const previous = new Set((options.previousPlans ?? []).map((p) => p.scenarioId));
  return diagnosisRounds.map((cfg) => {
    const pool = getScenarios({ pool: "diagnosis", type: cfg.scenarioType });
    if (pool.length === 0) {
      throw new SessionError("SCENARIO_NOT_FOUND", `라운드 ${cfg.round}에 배정할 시나리오가 없어요`);
    }
    // 직전 진단과 다른 시나리오. 후보가 없으면 같은 시나리오를 다른 시드로 쓴다
    const fresh = pool.filter((s) => !previous.has(s.scenarioId));
    const candidates = fresh.length > 0 ? fresh : pool;
    const index = Math.min(candidates.length - 1, Math.floor(options.random() * candidates.length));
    const picked = candidates[index]!;
    return {
      round: cfg.round,
      scenarioId: picked.scenarioId,
      scenarioVersion: picked.scenarioVersion,
      seed: options.nextSeed() >>> 0,
    };
  });
}

export function createDiagnosisSession(params: {
  sessionId: string;
  startedAt: string;
  plans: RoundPlan[];
}): DiagnosisSession {
  return {
    sessionId: params.sessionId,
    mode: "diagnosis",
    startedAt: params.startedAt,
    rounds: params.plans.map((p) => ({ ...p })),
    progress: params.plans.map((p) => ({
      guideAcknowledged: !getRoundConfig(p.round).showProductGuide,
      trades: [],
    })),
    roundIndex: 0,
  };
}

/* ───────── 가격 경로 (store 밖 모듈 캐시) ───────── */

const resolvedCache = new Map<string, ResolvedScenario>();
const CACHE_LIMIT = 16;

export function resolvePlan(plan: RoundPlan): ResolvedScenario {
  const key = `${plan.scenarioId}@${plan.scenarioVersion}#${plan.seed}`;
  const cached = resolvedCache.get(key);
  if (cached) return cached;

  const scenario = getScenarioById(plan.scenarioId);
  if (!scenario) {
    throw new SessionError("SCENARIO_NOT_FOUND", `시나리오를 찾을 수 없어요: ${plan.scenarioId}`);
  }
  if (scenario.scenarioVersion !== plan.scenarioVersion) {
    throw new SessionError(
      "VERSION_MISMATCH",
      `시나리오 버전이 바뀌었어요: ${plan.scenarioId} v${plan.scenarioVersion} → v${scenario.scenarioVersion}`,
    );
  }
  const resolved = resolveScenario(scenario, plan.seed);
  if (resolvedCache.size >= CACHE_LIMIT) {
    const oldest = resolvedCache.keys().next().value;
    if (oldest !== undefined) resolvedCache.delete(oldest);
  }
  resolvedCache.set(key, resolved);
  return resolved;
}

/** 저장된 행동을 엔진으로 다시 체결해 라운드 상태를 만든다. 5턴을 모두 마쳤으면 자동 청산까지 한다 */
export function replayRound(
  plan: RoundPlan,
  resolved: ResolvedScenario,
  trades: readonly TradeEntry[],
  playId: string | null = null,
): RoundState {
  const config = engineConfigFor(resolved);
  const turnsPerRound = resolved.prices.length - 1;
  if (trades.length > turnsPerRound) {
    throw new SessionError("INVALID_TRADES", `턴 수보다 기록이 많아요: ${trades.length}`);
  }
  try {
    let state = createRoundState({
      initialCapital: resolved.initialCapital,
      turnsPerRound,
      meta: {
        playId,
        scenarioId: resolved.scenarioId,
        scenarioVersion: resolved.scenarioVersion,
        seed: resolved.seed,
        round: plan.round,
      },
    });
    trades.forEach((trade, i) => {
      if (trade.turn !== i + 1) throw new SessionError("INVALID_TRADES", "턴 번호가 이어지지 않아요");
      state = applyAction(state, trade.action, resolved.prices[i]!, config, {
        newsIds: resolved.turns[i]!.news.map((n) => n.id),
        createdAt: trade.createdAt,
      }).state;
      state = advanceTurn(state, resolved.prices[i + 1]!);
    });
    if (state.phase === "FINISHED") state = settleRound(state, config);
    return state;
  } catch (error) {
    if (error instanceof SessionError) throw error;
    throw new SessionError("INVALID_TRADES", `저장된 매매 기록을 다시 체결하지 못했어요: ${(error as Error).message}`);
  }
}

/* ───────── 화면 데이터 (현재 턴까지만) ───────── */

export interface ChartBar extends Candle {
  /** preHistory 0..19, 판단 시점 20.. */
  index: number;
}

export interface ChartMarker {
  index: number;
  side: "buy" | "sell";
  label: string;
}

export interface ChartData {
  candles: ChartBar[];
  /** 레버리지·인버스의 기초지수. 배율 1이면 null */
  underlying: ChartBar[] | null;
  markers: ChartMarker[];
  /** 소수 자리 (상품은 정수 원, 기초지수는 소수 2자리) */
  underlyingPrecision: number;
}

export interface ScreenHeader {
  round: number;
  roundCount: number;
  /** 현재(또는 마지막) 판단 번호 */
  turn: number;
  turnsPerRound: number;
  /** 20턴 중 끝낸 판단 수 */
  completedTurns: number;
  totalTurns: number;
  exposedName: string;
}

export interface AssetView {
  initialCapital: number;
  totalEquity: number;
  returnPct: number;
  unrealizedPnl: number;
  cash: number;
  invested: number;
  qty: number;
  avgPrice: number;
  /** 0~1 */
  weight: number;
}

export interface TradeButtonView {
  action: Action;
  available: boolean;
  reason: UnavailableReason | null;
  /** 예상 매수·매도 수량 */
  qty: number;
  /** 예상 주문·매도 금액 (수량 × 현재가) */
  amount: number;
  /** 예상 수수료 */
  fee: number;
}

export interface ProductInfo {
  assetName: string;
  productType: string;
  leverageMultiplier: LeverageMultiplier;
}

export interface DecideView {
  product: ProductInfo;
  price: number;
  /** 직전 종가 대비 */
  change: { amount: number; pct: number };
  asset: AssetView;
  chart: ChartData;
  news: NewsItem[];
  buttons: TradeButtonView[];
}

export interface RoundResultView {
  product: ProductInfo;
  initialCapital: number;
  finalEquity: number;
  returnPct: number;
  mddPct: number;
  /** 사용자가 직접 누른 매수·매도 수 (자동 청산 제외) */
  tradeCount: number;
  /** 자동 청산 수량 (보유가 없었으면 0) */
  liquidatedQty: number;
  startPrice: number;
  endPrice: number;
  /** 시작 가격 대비 최종 가격 (%) */
  periodChangePct: number;
  chart: ChartData;
  /** 최종 시점 뉴스 (라운드 종료 후에만 공개, PLAN D-14) */
  finalNews: NewsItem[];
}

export type PlayScreen =
  | { stage: "GUIDE"; header: ScreenHeader; product: ProductInfo; guide: ProductGuide }
  | { stage: "DECIDE"; header: ScreenHeader; play: DecideView }
  | { stage: "ROUND_RESULT"; header: ScreenHeader; result: RoundResultView; isLastRound: boolean };

const BUY_ACTIONS: readonly Action[] = ["BUY_50", "BUY_100"];
const SELL_ACTIONS: readonly Action[] = ["SELL_50", "SELL_ALL"];

function toBars(candles: readonly Candle[], offset = 0): ChartBar[] {
  return candles.map(({ open, high, low, close, volume }, i) => ({ index: offset + i, open, high, low, close, volume }));
}

/**
 * 차트 데이터: 프리히스토리 + 공개된 시점(turns[0..revealed-1])까지만 담는다.
 */
function buildChart(resolved: ResolvedScenario, state: RoundState, revealed: number): ChartData {
  const pre = resolved.preHistory.length;
  const candles = [...toBars(resolved.preHistory), ...toBars(resolved.turns.slice(0, revealed), pre)];
  const underlying = resolved.underlying
    ? [...toBars(resolved.underlying.preHistory), ...toBars(resolved.underlying.turns.slice(0, revealed), pre)]
    : null;

  const markers: ChartMarker[] = [];
  for (const r of state.records) {
    if (BUY_ACTIONS.includes(r.action)) markers.push({ index: pre + r.turn - 1, side: "buy", label: "매수" });
    else if (SELL_ACTIONS.includes(r.action)) markers.push({ index: pre + r.turn - 1, side: "sell", label: "매도" });
  }
  if (state.settlement && state.settlement.qty > 0) {
    markers.push({ index: pre + state.turnsPerRound, side: "sell", label: "청산" });
  }
  return { candles, underlying, markers, underlyingPrecision: 2 };
}

function productInfo(resolved: ResolvedScenario): ProductInfo {
  return {
    assetName: resolved.assetName,
    productType: resolved.productType,
    leverageMultiplier: resolved.leverageMultiplier,
  };
}

export function buildDecideView(resolved: ResolvedScenario, state: RoundState): DecideView {
  if (state.phase !== "DECIDE") throw new SessionError("INVALID_TRADES", "판단 단계가 아니에요");
  const t = state.turn; // 1..5
  const price = resolved.prices[t - 1]!;
  const prevClose = t === 1 ? resolved.preHistory[resolved.preHistory.length - 1]!.close : resolved.prices[t - 2]!;
  const position = state.position;
  const totalEquity = calcTotalEquity(position, price);
  const config = engineConfigFor(resolved);

  return {
    product: productInfo(resolved),
    price,
    change: { amount: price - prevClose, pct: calcReturnPct(price, prevClose) },
    asset: {
      initialCapital: state.initialCapital,
      totalEquity,
      returnPct: calcReturnPct(totalEquity, state.initialCapital),
      unrealizedPnl: calcUnrealizedPnl(position, price),
      cash: position.cash,
      invested: calcPositionValue(position, price),
      qty: position.qty,
      avgPrice: position.avgPrice,
      weight: calcWeight(position, price),
    },
    chart: buildChart(resolved, state, t),
    // 지금 판단하는 시점의 뉴스만
    news: resolved.turns[t - 1]!.news.map((n) => ({ ...n })),
    buttons: getAvailableActions(state, price, config).map((q) => ({
      action: q.action,
      available: q.available,
      reason: q.reason,
      qty: q.qty,
      amount: q.amount,
      fee: q.fee,
    })),
  };
}

export function buildRoundResultView(resolved: ResolvedScenario, state: RoundState): RoundResultView {
  const settlement = state.settlement;
  if (state.phase !== "SETTLED" || !settlement) throw new SessionError("NOT_FINISHED", "라운드가 끝나지 않았어요");
  const last = resolved.turns.length - 1;
  const startPrice = resolved.prices[0]!;
  const endPrice = resolved.prices[last]!;
  return {
    product: productInfo(resolved),
    initialCapital: state.initialCapital,
    finalEquity: settlement.finalEquity,
    returnPct: settlement.returnPct,
    mddPct: settlement.mddPct,
    tradeCount: state.records.filter((r) => r.action !== "HOLD").length,
    liquidatedQty: settlement.qty,
    startPrice,
    endPrice,
    periodChangePct: calcReturnPct(endPrice, startPrice),
    chart: buildChart(resolved, state, resolved.turns.length),
    finalNews: resolved.turns[last]!.news.map((n) => ({ ...n })),
  };
}

export interface SessionProgress {
  round: number;
  roundCount: number;
  /** 다음에 판단할 턴 (라운드를 마쳤으면 마지막 턴) */
  turn: number;
  turnsPerRound: number;
  completedTurns: number;
  totalTurns: number;
  roundFinished: boolean;
  /** 4라운드를 모두 마쳐 결과 분석만 남음 */
  allFinished: boolean;
}

/** 가격 경로를 만들지 않고 진행 위치만 계산한다 (홈·테스트 탭 CTA용) */
export function getSessionProgress(session: DiagnosisSession, turnsPerRound = 5): SessionProgress {
  const trades = session.progress[session.roundIndex]?.trades.length ?? 0;
  const roundCount = session.rounds.length;
  const roundFinished = trades >= turnsPerRound;
  return {
    round: session.rounds[session.roundIndex]?.round ?? session.roundIndex + 1,
    roundCount,
    turn: Math.min(trades + 1, turnsPerRound),
    turnsPerRound,
    completedTurns: session.roundIndex * turnsPerRound + trades,
    totalTurns: roundCount * turnsPerRound,
    roundFinished,
    allFinished: roundFinished && session.roundIndex === roundCount - 1,
  };
}

/** 저장된 세션 → 지금 보여줄 화면 (현재 턴까지만) */
export function computeScreen(session: DiagnosisSession): PlayScreen {
  const plan = session.rounds[session.roundIndex];
  const progress = session.progress[session.roundIndex];
  if (!plan || !progress) throw new SessionError("INVALID_TRADES", "진행 중인 라운드가 없어요");
  const cfg = getRoundConfig(plan.round);
  const resolved = resolvePlan(plan);
  const turnsPerRound = resolved.prices.length - 1;
  const p = getSessionProgress(session, turnsPerRound);
  const header: ScreenHeader = {
    round: plan.round,
    roundCount: p.roundCount,
    turn: p.turn,
    turnsPerRound,
    completedTurns: p.completedTurns,
    totalTurns: p.totalTurns,
    exposedName: cfg.exposedName,
  };

  if (!progress.guideAcknowledged && progress.trades.length === 0) {
    const guide = getProductGuide(resolved.leverageMultiplier);
    if (guide) return { stage: "GUIDE", header, product: productInfo(resolved), guide };
  }

  const state = replayRound(plan, resolved, progress.trades, session.sessionId);
  if (state.phase === "SETTLED") {
    return {
      stage: "ROUND_RESULT",
      header,
      result: buildRoundResultView(resolved, state),
      isLastRound: session.roundIndex === session.rounds.length - 1,
    };
  }
  return { stage: "DECIDE", header, play: buildDecideView(resolved, state) };
}

/* ───────── 세션 변경 (새 객체를 돌려준다) ───────── */

export function acknowledgeGuide(session: DiagnosisSession): DiagnosisSession {
  return {
    ...session,
    progress: session.progress.map((p, i) => (i === session.roundIndex ? { ...p, guideAcknowledged: true } : p)),
  };
}

/**
 * 행동 1건을 기록한다. expectedTurn이 지금 턴과 다르면(중복 클릭 등) null을 돌려준다.
 * 실행할 수 없는 행동이면 SessionError를 던진다.
 */
export function recordAction(
  session: DiagnosisSession,
  action: Action,
  expectedTurn: number,
  createdAt: string,
): DiagnosisSession | null {
  const plan = session.rounds[session.roundIndex]!;
  const progress = session.progress[session.roundIndex]!;
  if (!progress.guideAcknowledged) return null;
  if (progress.trades.length + 1 !== expectedTurn) return null;
  const resolved = resolvePlan(plan);
  if (progress.trades.length >= resolved.prices.length - 1) return null;

  const trades = [...progress.trades, { turn: expectedTurn, action, createdAt }];
  // 엔진으로 체결해 보고 실패하면 기록하지 않는다
  replayRound(plan, resolved, trades, session.sessionId);
  return {
    ...session,
    progress: session.progress.map((p, i) => (i === session.roundIndex ? { ...p, trades } : p)),
  };
}

/** 라운드 결과 화면에서 다음 라운드로. 마지막 라운드이거나 아직 끝나지 않았으면 null */
export function moveToNextRound(session: DiagnosisSession): DiagnosisSession | null {
  const p = getSessionProgress(session);
  if (!p.roundFinished || session.roundIndex >= session.rounds.length - 1) return null;
  return { ...session, roundIndex: session.roundIndex + 1 };
}

/* ───────── 4라운드 종료: 분석 → 진단 기록 ───────── */

export function buildDiagnosisRecord(
  session: DiagnosisSession,
  priors: readonly PriorAssessment[],
  params: { id: string; completedAt: string },
): DiagnosisRecord {
  const rounds = session.rounds.map((plan, i) => {
    const resolved = resolvePlan(plan);
    const trades = session.progress[i]?.trades ?? [];
    const state = replayRound(plan, resolved, trades, session.sessionId);
    if (state.phase !== "SETTLED" || !state.settlement) {
      throw new SessionError("NOT_FINISHED", `라운드 ${plan.round}가 끝나지 않았어요`);
    }
    return { plan, resolved, state, actions: trades.map((t) => t.action) };
  });

  const result = analyzeAssessment(
    rounds.map((r) => ({ resolved: r.resolved, actions: r.actions, typeCode: getRoundConfig(r.plan.round).typeCode })),
    priors,
  );

  const roundRecords: DiagnosisRoundRecord[] = rounds.map(({ plan, resolved, state }) => {
    const cfg = getRoundConfig(plan.round);
    return {
      round: plan.round,
      typeCode: cfg.typeCode,
      exposedName: cfg.exposedName,
      scenarioId: plan.scenarioId,
      scenarioVersion: plan.scenarioVersion,
      seed: plan.seed,
      assetName: resolved.assetName,
      prices: [...resolved.prices],
      records: state.records.map((r) => ({ ...r, newsIds: [...r.newsIds] })),
      settlement: { ...state.settlement! },
    };
  });

  return {
    id: params.id,
    sessionId: session.sessionId,
    startedAt: session.startedAt,
    completedAt: params.completedAt,
    rounds: roundRecords,
    result,
  };
}
