"use client";

import { useState } from "react";
import { formatPct, formatPrice, formatSignedWon, toneClass } from "@/utils/format";
import { PriceChart } from "./PriceChart";
import type { ChartData, ProductInfo } from "./session";

type ChartMode = "product" | "underlying";

interface ChartSectionProps {
  product: ProductInfo;
  chart: ChartData;
  /** 판단 화면: 현재가와 직전 대비 등락 */
  price?: number;
  change?: { amount: number; pct: number };
  animateReveal?: boolean;
  height?: number;
}

/** 가격 + 차트. 레버리지·인버스는 상품 / 기초지수 토글 (SPEC 7장) */
export function ChartSection({ product, chart, price, change, animateReveal, height }: ChartSectionProps) {
  const [mode, setMode] = useState<ChartMode>("product");
  const hasUnderlying = chart.underlying !== null;
  const showUnderlying = hasUnderlying && mode === "underlying";
  const bars = showUnderlying ? chart.underlying! : chart.candles;
  const precision = showUnderlying ? chart.underlyingPrecision : 0;
  const lastClose = bars[bars.length - 1]?.close;

  return (
    <section aria-label="가격 차트">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] text-fg-sub">{product.assetName}</p>
          {price !== undefined && (
            <p className="text-[22px] leading-8 font-bold text-fg tabular-nums">{formatPrice(price)}원</p>
          )}
          {change && (
            <p className={`text-[13px] font-medium tabular-nums ${toneClass(change.amount)}`}>
              직전 대비 {formatSignedWon(change.amount)} ({formatPct(change.pct)})
            </p>
          )}
        </div>
        {hasUnderlying && (
          <div role="tablist" aria-label="차트 종류" className="flex shrink-0 rounded-card bg-surface-sub p-1">
            {(
              [
                ["product", "상품"],
                ["underlying", "기초지수"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={mode === key}
                onClick={() => setMode(key)}
                className={`min-h-9 rounded-[12px] px-3 text-[13px] font-semibold ${
                  mode === key ? "bg-surface text-fg" : "text-fg-sub"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      {showUnderlying && (
        <p className="mt-1 text-[12px] text-fg-sub">
          기초지수 {lastClose !== undefined ? formatPrice(lastClose, precision) : "-"} · 매매는 상품 가격으로 체결돼요
        </p>
      )}
      <div className="mt-3">
        <PriceChart
          key={mode}
          bars={bars}
          markers={chart.markers}
          precision={precision}
          height={height}
          animateReveal={animateReveal}
          summary={`${showUnderlying ? "기초지수" : product.assetName} 차트, 최근 ${bars.length}개 봉, 마지막 가격 ${
            lastClose !== undefined ? formatPrice(lastClose, precision) : "없음"
          }`}
        />
      </div>
    </section>
  );
}
