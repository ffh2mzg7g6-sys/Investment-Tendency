"use client";

import { useEffect } from "react";
import { RECOVERY_MESSAGE, subscribeRecovery } from "@/services/storage";
import { useUiStore, type ToastItem } from "@/stores";

const TOAST_MS = 3500;

function Toast({ item }: { item: ToastItem }) {
  const dismiss = useUiStore((s) => s.dismissToast);
  useEffect(() => {
    const timer = setTimeout(() => dismiss(item.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [dismiss, item.id]);
  return (
    <div className="pointer-events-auto rounded-card bg-fg/90 px-4 py-3 text-[14px] leading-5 font-medium text-white">
      {item.message}
    </div>
  );
}

/** 토스트 표시 + 저장소 복구 알림 구독 (SPEC 14장 "저장된 기록 일부를 복구하지 못했어요") */
export function ToastHost() {
  const toasts = useUiStore((s) => s.toasts);
  const showToast = useUiStore((s) => s.showToast);

  useEffect(() => subscribeRecovery(() => showToast(RECOVERY_MESSAGE)), [showToast]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(12px+env(safe-area-inset-top))] z-[60] mx-auto flex w-full max-w-app flex-col gap-2 px-4"
    >
      {toasts.map((t) => (
        <Toast key={t.id} item={t} />
      ))}
    </div>
  );
}
