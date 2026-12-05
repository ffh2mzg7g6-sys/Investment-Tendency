"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { formatPct, formatQty, formatRatio, formatSignedWon, formatWon, toneClass } from "@/utils/format";
import type { AssetView } from "./session";

/** 자산 정보: 총자산·수익률을 크게, 나머지는 접어서 작게 (SPEC 7장). 값은 엔진이 계산한 것을 표시만 한다 */
export function AssetSummary({ asset }: { asset: AssetView }) {
  const [open, setOpen] = useState(false);
  const detailId = useId();

  const rows: [string, string, string?][] = [
    ["평가손익", formatSignedWon(asset.unrealizedPnl), toneClass(asset.unrealizedPnl)],
    ["보유 현금", formatWon(asset.cash)],
    ["투자 중인 금액", formatWon(asset.invested)],
    ["보유 수량", formatQty(asset.qty)],
    ["평균 매입 단가", asset.qty > 0 ? formatWon(asset.avgPrice) : "-"],
    ["투자 비중", formatRatio(asset.weight)],
  ];

  return (
    <section aria-label="내 자산" className="rounded-card-lg bg-blue-card px-5 pt-4 pb-2">
      <p className="text-[13px] text-fg-sub">총자산</p>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <p className="text-[28px] leading-9 font-bold text-fg tabular-nums">{formatWon(asset.totalEquity)}</p>
        <p className={`text-[17px] font-semibold tabular-nums ${toneClass(asset.returnPct)}`}>{formatPct(asset.returnPct)}</p>
      </div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailId}
        onClick={() => setOpen((v) => !v)}
        className="mt-1 flex min-h-touch w-full items-center justify-between text-[13px] text-fg-sub"
      >
        <span>
          보유 현금 {formatWon(asset.cash)} · 투자 비중 {formatRatio(asset.weight)}
        </span>
        <ChevronDown aria-hidden size={18} className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <dl id={detailId} className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-3 pb-3">
          {rows.map(([label, value, tone]) => (
            <div key={label} className="flex min-w-0 flex-col">
              <dt className="text-[12px] text-fg-sub">{label}</dt>
              <dd className={`truncate text-[14px] font-medium tabular-nums ${tone ?? "text-fg"}`}>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
