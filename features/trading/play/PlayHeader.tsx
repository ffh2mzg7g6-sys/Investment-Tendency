import { X } from "lucide-react";
import { ProgressBar } from "@/components/ProgressBar";
import type { ScreenHeader } from "./session";

/** 상단: 라운드 n/4, 턴 n/5, 20턴 기준 진행률, 노출 이름, 나가기 (SPEC 7장) */
export function PlayHeader({ header, stageLabel, onExit }: { header: ScreenHeader; stageLabel?: string; onExit: () => void }) {
  return (
    <header className="sticky top-0 z-30 bg-surface pt-[env(safe-area-inset-top)]">
      <div className="flex h-14 items-center px-1">
        <button
          type="button"
          onClick={onExit}
          aria-label="나가기"
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-fg active:bg-surface-sub"
        >
          <X aria-hidden size={22} />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-[15px] leading-5 font-semibold text-fg">{header.exposedName}</p>
          <p className="text-[12px] leading-4 text-fg-sub tabular-nums">
            라운드 {header.round}/{header.roundCount}
            {" · "}
            {stageLabel ?? `턴 ${header.turn}/${header.turnsPerRound}`}
          </p>
        </div>
        <span className="size-11 shrink-0" aria-hidden />
      </div>
      <ProgressBar
        value={header.completedTurns}
        max={header.totalTurns}
        label={`전체 ${header.totalTurns}턴 중 ${header.completedTurns}턴 완료`}
        className="rounded-none"
      />
    </header>
  );
}
