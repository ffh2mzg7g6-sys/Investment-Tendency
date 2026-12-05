/**
 * 결과 리포트 화면 데이터 (SPEC 10장). React 무관 순수 함수.
 *
 * - 입력은 저장된 진단 기록뿐이다: 분석 결과(record.result)와 턴별 매매 기록·체결 가격(record.rounds).
 * - 점수를 다시 계산하지 않는다. 문장은 generateInsights와 data/copy/report 템플릿에 실제 수치를 채워 만든다.
 * - 결제·광고 여부는 입력에 없다. 잠금 여부(premium.ts)는 보여주는 방식만 바꾸고 이 값에는 영향을 주지 않는다.
 */
import { assessmentConfig } from "@/config/assessment";
import {
  ACTION_LABEL,
  EXCLUDED_STATUS_LABEL,
  renderHabits,
  renderMaxLoss,
  renderNoRepresentativeReason,
  renderTiming,
  renderTrainingReason,
  renderTraits,
  TRAINING_BY_TYPE,
} from "@/data/copy/report";
import { INVESTMENT_TYPES } from "@/data/types";
import { generateInsights } from "@/features/assessment";
import type { ConfidenceLevel, RoundAnalysis, RoundStatus, TypeCode, WatchAnalysis } from "@/types/assessment";
import type { DiagnosisRecord, DiagnosisRoundRecord } from "@/types/session";
import { ACTIONS, type Action } from "@/types/trading";

/* ───────── 타입 ───────── */

export interface TypeRef {
  typeCode: TypeCode;
  name: string;
}

export type RepresentativeView =
  | {
      kind: "SELECTED";
      types: (TypeRef & { description: string })[];
      /** 1위 표시 점수 */
      displayScore: number;
      confidence: { level: ConfidenceLevel; gap: number; boosted: boolean } | null;
      /** 요약 문장 (점수·신뢰도·한계) */
      summary: string[];
      /** 대표 유형 설명 (실제 점수·순위 포함) */
      descriptions: string[];
      /** 투자 판단 특징 */
      traits: string[];
      /** 점수를 계산한 라운드 수 / 전체 라운드 수 */
      scoredRounds: number;
      totalRounds: number;
    }
  | {
      kind: "NONE";
      reason: string;
      summary: string[];
      traits: string[];
      scoredRounds: number;
      totalRounds: number;
    };

export interface RankingRow extends TypeRef {
  rank: number;
  /** 같은 순위가 여럿이면 true (공동 순위) */
  tied: boolean;
  displayScore: number;
}

export interface ExcludedRow extends TypeRef {
  status: Exclude<RoundStatus, "SCORED">;
  statusLabel: string;
  /** WATCH일 때만 */
  watch: WatchAnalysis | null;
  buyCount: number;
  avgWeight: number;
  /** 근거 수치가 있을 때만 */
  note: string | null;
}

export interface BasicRoundRow extends TypeRef {
  round: number;
  exposedName: string;
  status: RoundStatus;
  returnPct: number;
  finalEquity: number;
  tradeCount: number;
  /** 0~1, 청산 0회면 null (측정 불가) */
  winRate: number | null;
  closedCycles: number;
  mddPct: number;
  avgWeight: number;
  holdingTurns: number;
}

export interface BasicView {
  /** 라운드 시작 자금 (기록에서 계산). 라운드마다 다르면 null */
  initialCapital: number | null;
  rounds: BasicRoundRow[];
  totals: {
    tradeCount: number;
    winRate: number | null;
    closedCycles: number;
    winningCycles: number;
    avgMddPct: number;
    avgWeight: number;
    avgHoldingTurns: number;
  };
  /** 대표 강점 1~2개 */
  strengths: string[];
  /** 개선할 점 1개 */
  improvement: string | null;
}

export interface TurnView {
  turn: number;
  action: Action;
  actionLabel: string;
  /** 체결 가격 */
  price: number;
  /** 다음 공개 가격 */
  nextPrice: number;
  /** 체결 가격 → 다음 가격 변화율 (%) */
  priceChangePct: number;
  qty: number;
  amount: number;
  /** 체결 직후 투자 비중 0~1 */
  weightAfter: number;
  equityBefore: number;
  equityAfter: number;
  equityChange: number;
  equityChangePct: number;
  /** 누적 수익률 (%) */
  cumulativeReturnPct: number;
}

export interface RoundReplay extends TypeRef {
  round: number;
  exposedName: string;
  assetName: string;
  /** 체결 가격 p0..p5 */
  prices: number[];
  turns: TurnView[];
  /** 자동 청산 수량 (0이면 청산 없음) */
  liquidatedQty: number;
  finalEquity: number;
  returnPct: number;
}

export interface LossSegment extends TypeRef {
  round: number;
  fromTurn: number;
  toTurn: number;
  lossWon: number;
  lossPct: number;
}

export interface TimingItem extends TypeRef {
  round: number;
  turn: number;
  side: "buy" | "sell";
  actionLabel: string;
  price: number;
  /** 다음 턴 가격 변화율 (%) */
  nextChangePct: number;
  /** 체결 가격 → 라운드 최종 가격 (%) */
  toEndChangePct: number;
}

export interface DetailScoreRow extends TypeRef {
  status: RoundStatus;
  statusLabel: string | null;
  scores: { r: number; k: number; t: number; strength: number; pathCount: number; riskPathCount: number } | null;
}

export interface PremiumView {
  replays: RoundReplay[];
  lossSegments: LossSegment[];
  maxLoss: { text: string; round: number; turn: number; lossWon: number } | null;
  timing: { sentences: string[]; items: TimingItem[] };
  habits: { actionCounts: { action: Action; label: string; count: number }[]; sentences: string[] };
  detailScores: DetailScoreRow[];
  strengths: string[];
  weaknesses: string[];
  training: (TypeRef & { trainingName: string; reason: string }) | null;
}

export interface ScoreHistoryView {
  /** 오래된 순, 마지막이 이 리포트 */
  points: { id: string; completedAt: string; current: boolean }[];
  rows: (TypeRef & { scores: (number | null)[]; delta: number | null })[];
}

export interface ReportView {
  id: string;
  completedAt: string;
  representative: RepresentativeView;
  ranking: RankingRow[];
  excluded: ExcludedRow[];
  basic: BasicView;
  premium: PremiumView;
  /** 이 진단 이전 기록이 있을 때만 (진단 2회 이상) */
  history: ScoreHistoryView | null;
}

/* ───────── 도우미 ───────── */

const isBuy = (a: Action) => a === "BUY_50" || a === "BUY_100";
const isSell = (a: Action) => a === "SELL_50" || a === "SELL_ALL";

const mean = (values: readonly number[]): number | null =>
  values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;

function typeRef(code: TypeCode): TypeRef & { description: string } {
  const t = INVESTMENT_TYPES.find((x) => x.code === code);
  return { typeCode: code, name: t?.name ?? code, description: t?.description ?? "" };
}

const typeOrder = new Map(INVESTMENT_TYPES.map((t, i) => [t.code, i]));
const byTypeNumber = (a: TypeCode, b: TypeCode) => (typeOrder.get(a) ?? 99) - (typeOrder.get(b) ?? 99);

/** 저장된 턴별 기록 → 화면용 턴 (체결 전 자산은 직전 턴의 다음 가격 기준 자산) */
export function buildTurns(round: DiagnosisRoundRecord): TurnView[] {
  const turns: TurnView[] = [];
  let equityBefore: number | null = null;
  for (const r of round.records) {
    // 첫 판단 전 자산 = 체결 후 현금 + 보유 평가액 + 이번 수수료 (체결은 같은 가격이라 자산이 수수료만큼 줄어든다)
    const before: number = equityBefore ?? r.cashAfter + r.qtyAfter * r.price + r.fee;
    const nextPrice = r.nextPrice ?? r.price;
    const after = r.equityAtNext ?? r.cashAfter + r.qtyAfter * nextPrice;
    const initial = turns.length === 0 ? before : turns[0]!.equityBefore;
    turns.push({
      turn: r.turn,
      action: r.action,
      actionLabel: ACTION_LABEL[r.action],
      price: r.price,
      nextPrice,
      priceChangePct: (nextPrice / r.price - 1) * 100,
      qty: r.qty,
      amount: r.amount,
      weightAfter: r.weightAfter,
      equityBefore: before,
      equityAfter: after,
      equityChange: after - before,
      equityChangePct: before === 0 ? 0 : ((after - before) / before) * 100,
      cumulativeReturnPct: r.returnPctAtNext ?? ((after - initial) / initial) * 100,
    });
    equityBefore = after;
  }
  return turns;
}

/* ───────── 섹션별 ───────── */

function buildTraits(analyses: readonly RoundAnalysis[], replays: readonly RoundReplay[]): string[] {
  const allTurns = replays.flatMap((r) => r.turns);
  const down = allTurns.filter((t) => t.priceChangePct < 0);
  const decisions = analyses.reduce((n, r) => n + r.actions.length, 0);
  const trades = analyses.reduce((n, r) => n + r.metrics.tradeCount, 0);
  return renderTraits({
    roundCount: analyses.length,
    decisions,
    trades,
    holds: analyses.reduce((n, r) => n + r.actions.filter((a) => a === "HOLD").length, 0),
    avgWeight: mean(analyses.map((r) => r.metrics.avgWeight)) ?? 0,
    downTurns: down.length,
    downTurnAvgWeight: mean(down.map((t) => t.weightAfter)),
  });
}

function buildRanking(record: DiagnosisRecord): RankingRow[] {
  const ranking = record.result.ranking;
  return ranking.map((r) => ({
    ...typeRef(r.typeCode),
    rank: r.rank,
    tied: ranking.filter((o) => o.rank === r.rank).length > 1,
    displayScore: r.displayScore,
  }));
}

function buildBasic(
  record: DiagnosisRecord,
  analyses: Map<TypeCode, RoundAnalysis>,
  insights: ReturnType<typeof generateInsights>,
  replays: readonly RoundReplay[],
): BasicView {
  const capitals = new Set(replays.flatMap((r) => (r.turns[0] ? [r.turns[0].equityBefore] : [])));
  const rows: BasicRoundRow[] = record.rounds.map((round) => {
    const a = analyses.get(round.typeCode);
    const m = a?.metrics;
    return {
      ...typeRef(round.typeCode),
      round: round.round,
      exposedName: round.exposedName,
      status: a?.status ?? "SCORED",
      returnPct: round.settlement.returnPct,
      finalEquity: round.settlement.finalEquity,
      tradeCount: m?.tradeCount ?? 0,
      winRate: m?.winRate ?? null,
      closedCycles: m?.closedCycles ?? 0,
      mddPct: round.settlement.mddPct,
      avgWeight: m?.avgWeight ?? 0,
      holdingTurns: m?.holdingTurns ?? 0,
    };
  });
  const all = [...analyses.values()];
  const closedCycles = all.reduce((n, r) => n + r.metrics.closedCycles, 0);
  const winningCycles = all.reduce((n, r) => n + r.metrics.winningCycles, 0);
  return {
    initialCapital: capitals.size === 1 ? [...capitals][0]! : null,
    rounds: rows,
    totals: {
      tradeCount: rows.reduce((n, r) => n + r.tradeCount, 0),
      winRate: closedCycles === 0 ? null : winningCycles / closedCycles,
      closedCycles,
      winningCycles,
      avgMddPct: mean(rows.map((r) => r.mddPct)) ?? 0,
      avgWeight: mean(rows.map((r) => r.avgWeight)) ?? 0,
      avgHoldingTurns: mean(rows.map((r) => r.holdingTurns)) ?? 0,
    },
    strengths: insights.strengths.map((i) => i.text),
    improvement: insights.improvements[0]?.text ?? null,
  };
}

function buildReplays(record: DiagnosisRecord): RoundReplay[] {
  return record.rounds.map((round) => ({
    ...typeRef(round.typeCode),
    round: round.round,
    exposedName: round.exposedName,
    assetName: round.assetName,
    prices: [...round.prices],
    turns: buildTurns(round),
    liquidatedQty: round.settlement.qty,
    finalEquity: round.settlement.finalEquity,
    returnPct: round.settlement.returnPct,
  }));
}

function buildLossSegments(replays: readonly RoundReplay[]): LossSegment[] {
  const out: LossSegment[] = [];
  for (const r of replays) {
    let open: LossSegment | null = null;
    let startEquity = 0;
    for (const t of r.turns) {
      if (t.equityChange < 0) {
        if (!open) {
          open = { typeCode: r.typeCode, name: r.name, round: r.round, fromTurn: t.turn, toTurn: t.turn, lossWon: 0, lossPct: 0 };
          startEquity = t.equityBefore;
        }
        open.toTurn = t.turn;
        open.lossWon += t.equityChange;
        open.lossPct = startEquity === 0 ? 0 : (open.lossWon / startEquity) * 100;
      } else if (open) {
        out.push(open);
        open = null;
      }
    }
    if (open) out.push(open);
  }
  return out;
}

function buildMaxLoss(replays: readonly RoundReplay[]): PremiumView["maxLoss"] {
  let worst: { replay: RoundReplay; turn: TurnView } | null = null;
  for (const replay of replays) {
    for (const turn of replay.turns) {
      if (turn.equityChange < 0 && (!worst || turn.equityChange < worst.turn.equityChange)) worst = { replay, turn };
    }
  }
  if (!worst) return null;
  const { replay, turn } = worst;
  return {
    round: replay.round,
    turn: turn.turn,
    lossWon: turn.equityChange,
    text: renderMaxLoss({
      typeName: replay.name,
      turn: turn.turn,
      lossPct: Math.abs(turn.equityChangePct),
      weight: turn.weightAfter,
      priceChangePct: turn.priceChangePct,
    }),
  };
}

function buildTiming(replays: readonly RoundReplay[]): PremiumView["timing"] {
  const items: TimingItem[] = [];
  for (const r of replays) {
    const end = r.prices[r.prices.length - 1]!;
    for (const t of r.turns) {
      if (!isBuy(t.action) && !isSell(t.action)) continue;
      items.push({
        typeCode: r.typeCode,
        name: r.name,
        round: r.round,
        turn: t.turn,
        side: isBuy(t.action) ? "buy" : "sell",
        actionLabel: t.actionLabel,
        price: t.price,
        nextChangePct: t.priceChangePct,
        toEndChangePct: (end / t.price - 1) * 100,
      });
    }
  }
  const buys = items.filter((i) => i.side === "buy");
  const sells = items.filter((i) => i.side === "sell");
  return {
    items,
    sentences: renderTiming({
      buys: buys.length,
      roseAfterBuy: buys.filter((i) => i.nextChangePct > 0).length,
      sells: sells.length,
      fellAfterSell: sells.filter((i) => i.nextChangePct < 0).length,
    }),
  };
}

function buildHabits(replays: readonly RoundReplay[], analyses: readonly RoundAnalysis[]): PremiumView["habits"] {
  const all = replays.flatMap((r) => r.turns);
  const actionCounts = ACTIONS.map((action) => ({
    action,
    label: ACTION_LABEL[action],
    count: all.filter((t) => t.action === action).length,
  }));
  const top = [...actionCounts].sort((a, b) => b.count - a.count)[0] ?? null;

  let longestHoldStreak = 0;
  let buyAfterRise = 0;
  let sellAfterDrop = 0;
  for (const r of replays) {
    let streak = 0;
    r.turns.forEach((t, i) => {
      streak = t.action === "HOLD" ? streak + 1 : 0;
      longestHoldStreak = Math.max(longestHoldStreak, streak);
      const prev = r.turns[i - 1];
      if (prev && isBuy(t.action) && prev.priceChangePct > 0) buyAfterRise += 1;
      if (prev && isSell(t.action) && prev.priceChangePct < 0) sellAfterDrop += 1;
    });
  }

  return {
    actionCounts,
    sentences: renderHabits({
      decisions: all.length,
      topAction: top ? { label: top.label, count: top.count } : null,
      flips: analyses.reduce((n, r) => n + r.metrics.flipCount, 0),
      firstTurnBuyRounds: replays.filter((r) => r.turns[0] && isBuy(r.turns[0].action)).length,
      longestHoldStreak,
      buyAfterRise,
      sellAfterDrop,
    }),
  };
}

function buildTraining(record: DiagnosisRecord, analyses: Map<TypeCode, RoundAnalysis>): PremiumView["training"] {
  const { ranking, excluded } = record.result;
  const make = (code: TypeCode, reason: Parameters<typeof renderTrainingReason>[0]) => {
    const trainingName = TRAINING_BY_TYPE[code] ?? "유형별 훈련";
    return { ...typeRef(code), trainingName, reason: renderTrainingReason(reason, trainingName) };
  };
  // 점수가 있으면 가장 낮은 유형, 없으면 순위에서 제외된 첫 유형
  const lowest = ranking[ranking.length - 1];
  if (lowest && ranking.length >= 2) {
    return make(lowest.typeCode, { kind: "LOWEST", typeName: typeRef(lowest.typeCode).name, score: lowest.strengthScore });
  }
  const first = [...excluded].sort((a, b) => byTypeNumber(a.typeCode, b.typeCode))[0];
  if (first) {
    const a = analyses.get(first.typeCode);
    const name = typeRef(first.typeCode).name;
    return first.status === "WATCH"
      ? make(first.typeCode, { kind: "WATCH", typeName: name, buyCount: a?.metrics.buyCount ?? 0 })
      : make(first.typeCode, { kind: "INSUFFICIENT", typeName: name, avgWeight: a?.metrics.avgWeight ?? 0 });
  }
  if (lowest) {
    return make(lowest.typeCode, { kind: "LOWEST", typeName: typeRef(lowest.typeCode).name, score: lowest.strengthScore });
  }
  return null;
}

/** 이 리포트까지의 유형별 표시 점수 변화 (최근 5회). 이전 진단이 없으면 null */
export function buildScoreHistory(diagnoses: readonly DiagnosisRecord[], id: string, limit = 5): ScoreHistoryView | null {
  const index = diagnoses.findIndex((d) => d.id === id);
  if (index < 1) return null;
  const window = diagnoses.slice(Math.max(0, index + 1 - limit), index + 1);
  const scoreOf = (d: DiagnosisRecord, code: TypeCode) => d.result.ranking.find((r) => r.typeCode === code)?.displayScore ?? null;
  return {
    points: window.map((d) => ({ id: d.id, completedAt: d.completedAt, current: d.id === id })),
    rows: INVESTMENT_TYPES.map((t) => {
      const scores = window.map((d) => scoreOf(d, t.code));
      const now = scores[scores.length - 1] ?? null;
      const before = scores[scores.length - 2] ?? null;
      return { typeCode: t.code, name: t.name, scores, delta: now !== null && before !== null ? now - before : null };
    }),
  };
}

/* ───────── 리포트 ───────── */

export function buildReportView(record: DiagnosisRecord, diagnoses: readonly DiagnosisRecord[] = [record]): ReportView {
  const { result } = record;
  const analyses = new Map(result.rounds.map((r) => [r.typeCode, r]));
  const freeInsights = generateInsights(result);
  const fullInsights = generateInsights(result, { strengths: 99, improvements: 99 });
  const replays = buildReplays(record);
  const traits = buildTraits(result.rounds, replays);
  const scoredRounds = result.ranking.length;
  const totalRounds = result.rounds.length;

  let representative: RepresentativeView;
  if (result.representativeTypes.length > 0) {
    const reps = [...result.representativeTypes].sort(byTypeNumber);
    representative = {
      kind: "SELECTED",
      types: reps.map(typeRef),
      displayScore: result.ranking[0]?.displayScore ?? 0,
      confidence: result.confidence
        ? { level: result.confidence.level, gap: result.confidence.gap, boosted: result.confidence.boosted }
        : null,
      summary: freeInsights.summary.map((i) => i.text),
      descriptions: freeInsights.typeDescriptions.filter((i) => i.typeCode && reps.includes(i.typeCode)).map((i) => i.text),
      traits,
      scoredRounds,
      totalRounds,
    };
  } else {
    representative = {
      kind: "NONE",
      reason: renderNoRepresentativeReason({
        scored: scoredRounds,
        watch: result.excluded.filter((e) => e.status === "WATCH").length,
        insufficient: result.excluded.filter((e) => e.status === "INSUFFICIENT").length,
        min: assessmentConfig.minScoredTypesForRepresentative,
      }),
      // 미선정 사유는 reason이 더 자세히 말하므로 같은 뜻의 요약 문장은 뺀다
      summary: freeInsights.summary.filter((i) => i.id !== "summary.no_representative").map((i) => i.text),
      traits,
      scoredRounds,
      totalRounds,
    };
  }

  const excluded: ExcludedRow[] = [...result.excluded]
    .sort((a, b) => byTypeNumber(a.typeCode, b.typeCode))
    .map((e) => {
      const a = analyses.get(e.typeCode);
      return {
        ...typeRef(e.typeCode),
        status: e.status,
        statusLabel: EXCLUDED_STATUS_LABEL[e.status],
        watch: a?.watch ?? null,
        buyCount: a?.metrics.buyCount ?? 0,
        avgWeight: a?.metrics.avgWeight ?? 0,
        note: freeInsights.notes.find((n) => n.typeCode === e.typeCode)?.text ?? null,
      };
    });

  return {
    id: record.id,
    completedAt: record.completedAt,
    representative,
    ranking: buildRanking(record),
    excluded,
    basic: buildBasic(record, analyses, freeInsights, replays),
    premium: {
      replays,
      lossSegments: buildLossSegments(replays),
      maxLoss: buildMaxLoss(replays),
      timing: buildTiming(replays),
      habits: buildHabits(replays, result.rounds),
      detailScores: [...result.rounds]
        .sort((a, b) => byTypeNumber(a.typeCode, b.typeCode))
        .map((r) => ({
          ...typeRef(r.typeCode),
          status: r.status,
          statusLabel: r.status === "SCORED" ? null : EXCLUDED_STATUS_LABEL[r.status],
          scores: r.scores
            ? {
                r: r.scores.returnScore,
                k: r.scores.riskScore,
                t: r.scores.timingScore,
                strength: r.scores.strengthScore,
                pathCount: r.scores.pathCount,
                riskPathCount: r.scores.riskPathCount,
              }
            : null,
        })),
      strengths: fullInsights.strengths.map((i) => i.text),
      weaknesses: fullInsights.improvements.map((i) => i.text),
      training: buildTraining(record, analyses),
    },
    history: buildScoreHistory(diagnoses, record.id),
  };
}
