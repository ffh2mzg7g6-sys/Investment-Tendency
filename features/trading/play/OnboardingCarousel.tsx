"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/Button";

/**
 * 첫 진입 온보딩 (SPEC 6장): 3장 이하, 건너뛰기 가능. 다시 보기는 테스트 탭에서.
 * 진행 방식(가격 보고 → 선택 → 다음 가격 공개), 버튼 5개의 의미, 가상 자금 안내.
 */

const STEPS = [
  { n: 1, title: "현재 가격과 시장 정보를 봐요", body: "차트와 그날의 소식을 확인해요." },
  { n: 2, title: "어떻게 할지 골라요", body: "사거나, 팔거나, 지켜볼 수 있어요." },
  { n: 3, title: "다음 가격이 공개돼요", body: "선택에 따라 내 자산이 바로 바뀌어요." },
];

const BUTTONS = [
  { label: "매수 50%", body: "보유 현금의 절반으로 사요", chip: "bg-buy" },
  { label: "매수 100%", body: "보유 현금 전부로 사요", chip: "bg-buy" },
  { label: "관망", body: "아무것도 하지 않고 지켜봐요", chip: "bg-hold border border-line" },
  { label: "50% 매도", body: "가진 주식의 절반을 팔아요", chip: "bg-sell" },
  { label: "전량 매도", body: "가진 주식을 모두 팔아요", chip: "bg-sell" },
];

function Slide({ index }: { index: number }) {
  if (index === 0) {
    return (
      <>
        <h2 className="text-[22px] leading-8 font-bold break-keep text-fg">가격을 보고 고르면, 다음 가격이 공개돼요</h2>
        <p className="mt-2 text-[15px] leading-6 text-fg-sub">4개 라운드에서 5번씩, 모두 20번 판단해요. 3~5분이면 끝나요.</p>
        <ol className="mt-8 flex flex-col gap-5">
          {STEPS.map((s) => (
            <li key={s.n} className="flex gap-4">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-blue-tint text-[14px] font-bold text-blue">
                {s.n}
              </span>
              <div>
                <p className="text-[16px] leading-6 font-semibold text-fg">{s.title}</p>
                <p className="text-[14px] leading-5 text-fg-sub">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </>
    );
  }
  if (index === 1) {
    return (
      <>
        <h2 className="text-[22px] leading-8 font-bold break-keep text-fg">버튼 5개로 판단해요</h2>
        <p className="mt-2 text-[15px] leading-6 text-fg-sub">누르면 그 턴의 현재 가격으로 바로 체결돼요.</p>
        <ul className="mt-8 flex flex-col divide-y divide-line">
          {BUTTONS.map((b) => (
            <li key={b.label} className="flex items-center gap-3 py-3">
              <span aria-hidden className={`size-3 shrink-0 rounded-full ${b.chip}`} />
              <span className="w-20 shrink-0 text-[15px] font-semibold text-fg">{b.label}</span>
              <span className="text-[14px] leading-5 text-fg-sub">{b.body}</span>
            </li>
          ))}
        </ul>
      </>
    );
  }
  return (
    <>
      <h2 className="text-[22px] leading-8 font-bold break-keep text-fg">가상 자금으로 하는 연습이에요</h2>
      <ul className="mt-6 flex flex-col gap-4 text-[15px] leading-6 text-fg">
        <li>라운드마다 3,000만 원의 가상 자금으로 시작해요. 한 라운드의 손익은 다음 라운드에 이어지지 않아요.</li>
        <li>가격과 소식은 모두 가상으로 만든 시장이에요.</li>
        <li className="font-semibold">실제 돈이 오가지 않고, 실제 투자도 아니에요.</li>
      </ul>
    </>
  );
}

interface OnboardingCarouselProps {
  open: boolean;
  /** 마지막 버튼 문구 */
  finishLabel: string;
  /** 끝까지 보거나 건너뛰었을 때 */
  onClose: () => void;
}

export function OnboardingCarousel({ open, finishLabel, onClose }: OnboardingCarouselProps) {
  const [index, setIndex] = useState(0);
  const last = index === 2;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const close = () => {
    setIndex(0);
    onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="진행 방식 안내" className="fixed inset-0 z-50 flex justify-center bg-fg/50">
      <div className="flex h-full w-full max-w-app flex-col bg-surface pt-[env(safe-area-inset-top)] pb-[calc(16px+env(safe-area-inset-bottom))]">
        <div className="flex h-14 items-center justify-between px-5">
          <span className="text-[13px] font-medium text-fg-sub" aria-live="polite">
            {index + 1} / 3
          </span>
          <button type="button" onClick={close} className="min-h-touch min-w-touch text-[15px] font-medium text-fg-sub">
            건너뛰기
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 pt-6">
          <Slide index={index} />
        </div>
        <div className="px-5">
          <div className="mb-5 flex justify-center gap-1.5" aria-hidden>
            {[0, 1, 2].map((i) => (
              <span key={i} className={`h-1.5 rounded-full transition-all ${i === index ? "w-4 bg-primary" : "w-1.5 bg-line"}`} />
            ))}
          </div>
          <div className="flex gap-2">
            {index > 0 && (
              <Button variant="secondary" className="w-24 shrink-0" onClick={() => setIndex(index - 1)}>
                이전
              </Button>
            )}
            <Button block onClick={() => (last ? close() : setIndex(index + 1))}>
              {last ? finishLabel : "다음"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
