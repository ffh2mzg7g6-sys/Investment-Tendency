"use client";

import { useEffect, useId, useRef } from "react";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
}

/** 바텀 시트. 배경을 누르거나 Esc로 닫힌다 */
export function Sheet({ open, onClose, title, description, children }: SheetProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-fg/50" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative w-full max-w-app rounded-t-card-lg bg-surface px-5 pt-6 pb-[calc(20px+env(safe-area-inset-bottom))] outline-none"
      >
        <h2 id={titleId} className="text-[19px] leading-7 font-bold text-fg">
          {title}
        </h2>
        {description && <div className="mt-2 text-[15px] leading-6 break-keep text-fg-sub">{description}</div>}
        {children && <div className="mt-6">{children}</div>}
      </div>
    </div>
  );
}
