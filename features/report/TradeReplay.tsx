"use client";

import { useState } from "react";
import { formatPct, formatPrice, formatRatio, formatSignedWon, toneClass } from "@/utils/format";
import type { RoundReplay, TurnView } from "./reportModel";

const W = 320;
const H = 112;
const PAD_X = 14;
const PAD_TOP = 12;
const PAD_BOTTOM = 24;

const isBuy = (t: TurnView) => t.action === "BUY_50" || t.action === "BUY_100";
const isSell = (t: TurnView) => t.action === "SELL_50" || t.action === "SELL_ALL";

/**
 * 라운드 가격 흐름 미니 차트: 체결 가격 p0..p5, 매수·매도 지점, 선택한 판단 구간.
 * 판단 t는 p_{t-1}에 체결되고 p_t가 공개된다.
 */
function MiniPriceChart({
  replay,
  selectedTurn,
}: {
  replay: RoundReplay;
  selectedTurn: number;
}) {
  const { prices, turns } = replay;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || max * 0.01 || 1;
  const x = (i: number) => PAD_X + (i * (W - PAD_X * 2)) / Math.max(1, prices.length - 1);
  const y = (p: number) => PAD_TOP + (1 - (p - min) / span) * (H - PAD_TOP - PAD_BOTTOM);
  const line = prices.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(" ");
  const s = selectedTurn - 1;
  const summary = `${replay.assetName} 체결 가격 ${prices.map((p) => formatPrice(p)).join(", ")}원`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={summary}>
      {/* 선택한 판단 구간 */}
      <rect
        x={x(s)}
        y={PAD_TOP - 6}
        width={x(s + 1) - x(s)}
        height={H - PAD_TOP - PAD_BOTTOM + 12}
        className="fill-surface-sub"
        rx={4}
      />
      <path d={line} className="fill-none stroke-fg-sub" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <path
        d={`M${x(s)},${y(prices[s]!)} L${x(s + 1)},${y(prices[s + 1]!)}`}
        className="fill-none stroke-fg"
        strokeWidth={3}
        strokeLinecap="round"
      />
      {prices.map((p, i) => {
        const turn = turns[i];
        const buy = turn !== undefined && isBuy(turn);
        const liquidated = i === prices.length - 1 && replay.liquidatedQty > 0;
        const sell = (turn !== undefined && isSell(turn)) || liquidated;
        const label = turn && (buy || sell) ? turn.actionLabel : liquidated ? "자동 청산" : null;
        return (
          <g key={i}>
            {label ? (
              <circle
                cx={x(i)}
                cy={y(p)}
                r={5}
                className={`${buy ? "fill-buy" : "fill-sell"} stroke-surface`}
                strokeWidth={2}
              >
                <title>{`${label} · ${formatPrice(p)}원`}</title>
              </circle>
            ) : (
              <circle cx={x(i)} cy={y(p)} r={2.5} className="fill-fg-sub">
                <title>{`${formatPrice(p)}원`}</title>
              </circle>
            )}
            <text
              x={x(i)}
              y={H - 6}
              textAnchor="middle"
              className={`text-[11px] ${i === s ? "fill-fg font-semibold" : "fill-fg-sub"}`}
            >
              {i < prices.length - 1 ? `${i + 1}` : "끝"}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** 턴별 복기: 라운드 선택 → 미니 차트 + 판단 선택 → 내 선택과 결과 */
export function TradeReplay({ replays }: { replays: RoundReplay[] }) {
  const [roundIndex, setRoundIndex] = useState(0);
  const [turn, setTurn] = useState(1);
  const replay = replays[roundIndex];
  if (!replay || replay.turns.length === 0) {
    return <p className="text-[14px] text-fg-sub">복기할 매매 기록이 없어요.</p>;
  }
  const selected = replay.turns.find((t) => t.turn === turn) ?? replay.turns[0]!;

  return (
    <div>
      <div role="tablist" aria-label="라운드 선택" className="flex gap-1 overflow-x-auto rounded-card bg-surface-sub p-1">
        {replays.map((r, i) => (
          <button
            key={r.round}
            type="button"
            role="tab"
            aria-selected={i === roundIndex}
            onClick={() => {
              setRoundIndex(i);
              setTurn(1);
            }}
            className={`min-h-touch flex-1 rounded-[12px] px-2 text-[13px] font-semibold whitespace-nowrap ${
              i === roundIndex ? "bg-surface text-fg" : "text-fg-sub"
            }`}
          >
            라운드 {r.round}
          </button>
        ))}
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-2">
        <p className="min-w-0 truncate text-[15px] font-semibold text-fg">
          {replay.name} · {replay.exposedName}
        </p>
        <p className={`shrink-0 text-[14px] font-semibold tabular-nums ${toneClass(replay.returnPct)}`}>
          {formatPct(replay.returnPct)}
        </p>
      </div>
      <p className="text-[12px] text-fg-sub">{replay.assetName}</p>

      <div className="mt-2">
        <MiniPriceChart replay={replay} selectedTurn={selected.turn} />
        <p className="mt-1 flex items-center gap-3 text-[12px] text-fg-sub">
          <span className="inline-flex items-center gap-1">
            <span aria-hidden className="size-2.5 rounded-full bg-buy" />
            매수
          </span>
          <span className="inline-flex items-center gap-1">
            <span aria-hidden className="size-2.5 rounded-full bg-sell" />
            매도·청산
          </span>
          <span>숫자는 판단 순서예요</span>
        </p>
      </div>

      <div role="tablist" aria-label="판단 선택" className="mt-3 grid grid-cols-5 gap-1">
        {replay.turns.map((t) => (
          <button
            key={t.turn}
            type="button"
            role="tab"
            aria-selected={t.turn === selected.turn}
            onClick={() => setTurn(t.turn)}
            className={`min-h-touch rounded-[12px] text-[13px] font-semibold ${
              t.turn === selected.turn ? "bg-fg text-white" : "bg-surface-sub text-fg"
            }`}
          >
            {t.turn}턴
          </button>
        ))}
      </div>

      <dl className="mt-3 divide-y divide-line rounded-card border border-line px-4 text-[14px]">
        <div className="flex justify-between py-2.5">
          <dt className="text-fg-sub">내 선택</dt>
          <dd className="font-semibold text-fg">{selected.actionLabel}</dd>
        </div>
        <div className="flex justify-between py-2.5">
          <dt className="text-fg-sub">체결 가격</dt>
          <dd className="text-fg tabular-nums">{formatPrice(selected.price)}원</dd>
        </div>
        <div className="flex justify-between py-2.5">
          <dt className="text-fg-sub">다음 가격</dt>
          <dd className={`tabular-nums ${toneClass(selected.priceChangePct)}`}>
            {formatPrice(selected.nextPrice)}원 ({formatPct(selected.priceChangePct)})
          </dd>
        </div>
        <div className="flex justify-between py-2.5">
          <dt className="text-fg-sub">체결 후 투자 비중</dt>
          <dd className="text-fg tabular-nums">{formatRatio(selected.weightAfter)}</dd>
        </div>
        <div className="flex justify-between py-2.5">
          <dt className="text-fg-sub">이 판단 뒤 자산 변화</dt>
          <dd className={`tabular-nums ${toneClass(selected.equityChange)}`}>
            {formatSignedWon(selected.equityChange)}
          </dd>
        </div>
        <div className="flex justify-between py-2.5">
          <dt className="text-fg-sub">누적 수익률</dt>
          <dd className={`tabular-nums ${toneClass(selected.cumulativeReturnPct)}`}>
            {formatPct(selected.cumulativeReturnPct)}
          </dd>
        </div>
      </dl>
    </div>
  );
}
