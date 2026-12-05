"use client";

import type { Action, UnavailableReason } from "@/types/trading";
import { formatQty, formatWon } from "@/utils/format";
import type { TradeButtonView } from "./session";

/**
 * 매매 버튼 5개 (SPEC 7장). 매수 빨강, 매도 파랑, 관망 회색.
 * 예상 수량·금액은 엔진(getAvailableActions) 결과를 그대로 보여준다.
 * 누르면 store가 즉시 잠그고, 같은 턴 번호로는 다시 체결하지 않는다.
 */

const LABELS: Record<Action, string> = {
  BUY_50: "매수 50%",
  BUY_100: "매수 100%",
  HOLD: "관망 / 보유 유지",
  SELL_50: "50% 매도",
  SELL_ALL: "전량 매도",
};

const REASONS: Record<UnavailableReason, string> = {
  NO_CASH: "살 수 있는 현금이 부족해요",
  NO_HOLDING: "보유한 주식이 없어요",
  LESS_THAN_2: "2주 이상 보유할 때 가능해요",
  NOT_DECISION_PHASE: "지금은 고를 수 없어요",
};

const ENABLED: Record<Action, string> = {
  BUY_50: "bg-buy text-buy-fg",
  BUY_100: "bg-buy text-buy-fg",
  HOLD: "bg-hold text-hold-fg",
  SELL_50: "bg-sell text-sell-fg",
  SELL_ALL: "bg-sell text-sell-fg",
};

function detail(b: TradeButtonView): string {
  if (!b.available) return REASONS[b.reason ?? "NOT_DECISION_PHASE"];
  if (b.action === "HOLD") return "현재 상태 유지";
  if (b.action === "SELL_ALL") return `${formatQty(b.qty)} · 예상 ${formatWon(b.amount)}`;
  return `${formatQty(b.qty)} · ${formatWon(b.amount)}`;
}

interface TradeButtonsProps {
  buttons: TradeButtonView[];
  locked: boolean;
  onSelect: (action: Action) => void;
}

export function TradeButtons({ buttons, locked, onSelect }: TradeButtonsProps) {
  const byAction = new Map(buttons.map((b) => [b.action, b]));

  const render = (action: Action, className = "") => {
    const b = byAction.get(action);
    if (!b) return null;
    const disabled = locked || !b.available;
    return (
      <button
        key={action}
        type="button"
        disabled={disabled}
        aria-disabled={disabled}
        onClick={() => {
          if (!disabled) onSelect(action);
        }}
        className={`flex min-h-16 min-w-0 flex-col items-center justify-center rounded-card px-2 py-2 text-center transition-opacity active:opacity-80 ${
          b.available ? ENABLED[action] : "bg-surface-sub text-fg-sub"
        } ${locked && b.available ? "opacity-60" : ""} ${className}`}
      >
        <span className="text-[17px] leading-6 font-bold">{LABELS[action]}</span>
        <span className="mt-0.5 text-[12px] leading-4 font-medium break-keep tabular-nums opacity-90">{detail(b)}</span>
      </button>
    );
  };

  return (
    <section aria-label="매매 선택" aria-busy={locked}>
      <h2 className="sr-only">어떻게 할까요?</h2>
      <div className="grid grid-cols-2 gap-2">
        {render("BUY_50")}
        {render("BUY_100")}
        {render("HOLD", "col-span-2 min-h-14")}
        {render("SELL_50")}
        {render("SELL_ALL")}
      </div>
      <p className="mt-2 text-center text-[12px] text-fg-sub">현재 가격으로 바로 체결되고, 사고팔 때마다 수수료가 붙어요.</p>
    </section>
  );
}
