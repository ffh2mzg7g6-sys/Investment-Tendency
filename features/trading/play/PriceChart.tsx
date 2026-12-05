"use client";

import { useEffect, useRef, useState } from "react";
import type {
  CandlestickData,
  HistogramData,
  IChartApi,
  ISeriesApi,
  ISeriesMarkersPluginApi,
  SeriesMarker,
  Time,
  UTCTimestamp,
} from "lightweight-charts";
import { colors, typography } from "@/config/theme";
import { tradingConfig } from "@/config/trading";
import { formatPrice } from "@/utils/format";
import type { ChartBar, ChartMarker } from "./session";

/**
 * 캔들 + 거래량 차트 (SPEC 7장, TradingView Lightweight Charts).
 * - 받은 봉(프리히스토리 + 공개된 시점)만 그린다. 미래 데이터는 받지 않는다.
 * - 라이선스 출처 표기: 차트 안 attribution 로고를 끄지 않고, 차트 아래에도 출처를 적는다.
 * - 가상 시장이라 날짜 축은 숨긴다.
 */

interface PriceChartProps {
  bars: ChartBar[];
  markers: ChartMarker[];
  /** 가격 소수 자리 */
  precision: number;
  height?: number;
  /** 마지막 봉이 새로 공개되면 짧게 그려 보인다 (0.5초 이내) */
  animateReveal?: boolean;
  /** 스크린리더용 요약 */
  summary: string;
}

const BASE_TIME = 1_704_067_200; // 가상 축 시작점. 화면에는 보이지 않는다
const DAY = 86_400;
const toTime = (index: number) => (BASE_TIME + index * DAY) as UTCTimestamp;

const REVEAL_MS = Math.min(350, tradingConfig.revealAnimationMaxMs);

function rgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function toCandle(b: ChartBar): CandlestickData<Time> {
  return { time: toTime(b.index), open: b.open, high: b.high, low: b.low, close: b.close };
}

function toVolume(b: ChartBar): HistogramData<Time> {
  return { time: toTime(b.index), value: b.volume, color: rgba(b.close >= b.open ? colors.rise : colors.fall, 0.35) };
}

function toMarkers(markers: ChartMarker[]): SeriesMarker<Time>[] {
  return [...markers]
    .sort((a, b) => a.index - b.index)
    .map((m) => ({
      time: toTime(m.index),
      position: m.side === "buy" ? "belowBar" : "aboveBar",
      shape: m.side === "buy" ? "arrowUp" : "arrowDown",
      color: m.side === "buy" ? colors.rise : colors.fall,
      // 좁은 화면에서 글자가 겹치므로 화살표만 그리고 범례는 차트 아래에 둔다
    }));
}

interface ChartHandles {
  chart: IChartApi;
  candles: ISeriesApi<"Candlestick">;
  volume: ISeriesApi<"Histogram">;
  markers: ISeriesMarkersPluginApi<Time>;
}

export function PriceChart({ bars, markers, precision, height = 220, animateReveal = false, summary }: PriceChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const handlesRef = useRef<ChartHandles | null>(null);
  const shownCountRef = useRef(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  // 차트 생성 (한 번)
  useEffect(() => {
    let disposed = false;
    let chart: IChartApi | null = null;
    import("lightweight-charts")
      .then((lib) => {
        const el = containerRef.current;
        if (disposed || !el) return;
        chart = lib.createChart(el, {
          autoSize: true,
          layout: {
            background: { type: lib.ColorType.Solid, color: colors.background },
            textColor: colors.textSecondary,
            fontFamily: typography.fontFamily,
            fontSize: 11,
            attributionLogo: true,
          },
          grid: { vertLines: { visible: false }, horzLines: { color: colors.backgroundSecondary } },
          rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.28 } },
          timeScale: { visible: false, borderVisible: false, fixLeftEdge: true, fixRightEdge: true },
          crosshair: { mode: lib.CrosshairMode.Hidden },
          handleScroll: false,
          handleScale: false,
          localization: { locale: "ko-KR", priceFormatter: (p: number) => formatPrice(p, precision) },
        });
        const candles = chart.addSeries(lib.CandlestickSeries, {
          upColor: colors.rise,
          downColor: colors.fall,
          wickUpColor: colors.rise,
          wickDownColor: colors.fall,
          borderVisible: false,
          priceLineColor: colors.textSecondary,
          priceFormat: { type: "price", precision, minMove: precision > 0 ? 1 / 10 ** precision : 1 },
        });
        const volume = chart.addSeries(lib.HistogramSeries, {
          priceFormat: { type: "volume" },
          priceScaleId: "",
          lastValueVisible: false,
          priceLineVisible: false,
        });
        volume.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
        const markerApi = lib.createSeriesMarkers(candles, []);
        handlesRef.current = { chart, candles, volume, markers: markerApi };
        shownCountRef.current = 0;
        setStatus("ready");
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!disposed) setStatus("error");
      });
    return () => {
      disposed = true;
      handlesRef.current = null;
      chart?.remove();
    };
    // precision은 차트 옵션이라 바뀌면 부모가 key로 다시 만든다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 데이터 반영 + 새 봉 공개 애니메이션
  useEffect(() => {
    const h = handlesRef.current;
    if (status !== "ready" || !h) return;
    let frame = 0;
    const prevCount = shownCountRef.current;
    shownCountRef.current = bars.length;
    const last = bars[bars.length - 1];
    const reduceMotion =
      typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const shouldAnimate = animateReveal && !reduceMotion && prevCount > 0 && bars.length === prevCount + 1 && last;

    h.volume.setData(bars.map(toVolume));
    h.markers.setMarkers(toMarkers(markers));

    if (!shouldAnimate) {
      h.candles.setData(bars.map(toCandle));
      h.chart.timeScale().fitContent();
      return;
    }

    // 마지막 봉을 시가에서 종가까지 짧게 그린다 (표시용 보간, 체결 가격과 무관)
    h.candles.setData(bars.slice(0, -1).map(toCandle));
    h.chart.timeScale().fitContent();
    const start = performance.now();
    const step = (now: number) => {
      const handles = handlesRef.current;
      if (!handles) return;
      const k = Math.min(1, (now - start) / REVEAL_MS);
      const close = last.open + (last.close - last.open) * k;
      handles.candles.update({
        time: toTime(last.index),
        open: last.open,
        high: k < 1 ? Math.max(last.open, close) : last.high,
        low: k < 1 ? Math.min(last.open, close) : last.low,
        close: k < 1 ? close : last.close,
      });
      if (k < 1) frame = requestAnimationFrame(step);
      else handles.chart.timeScale().fitContent();
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      // 중간에 끊겨도 최종 값으로 맞춘다
      handlesRef.current?.candles.update(toCandle(last));
    };
  }, [bars, markers, status, animateReveal]);

  return (
    <figure className="m-0">
      <div className="relative" style={{ height }}>
        <div ref={containerRef} className="absolute inset-0" aria-hidden />
        {status === "loading" && <div className="absolute inset-0 animate-pulse rounded-card bg-surface-sub" />}
        {status === "error" && (
          <div role="alert" className="absolute inset-0 flex items-center justify-center rounded-card bg-surface-sub px-6 text-center text-[14px] text-fg-sub">
            차트를 불러오지 못했어요. 가격과 시장 정보로 판단할 수 있어요.
          </div>
        )}
      </div>
      <figcaption className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] leading-4 text-fg-sub">
        <span className="sr-only">{summary}</span>
        <span aria-hidden className="flex items-center gap-2 whitespace-nowrap">
          가상 데이터
          {markers.some((m) => m.side === "buy") && <span className="text-rise">▲ 매수</span>}
          {markers.some((m) => m.side === "sell") && <span className="text-fall">▼ 매도</span>}
        </span>
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="ml-auto whitespace-nowrap underline-offset-2 hover:underline">
          Charts by TradingView Lightweight Charts™
        </a>
      </figcaption>
    </figure>
  );
}
