"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/Button";
import { Sheet } from "@/components/Sheet";
import { RETAKE_GUIDE } from "@/data/copy/report";
import { OnboardingCarousel } from "@/features/trading/play/OnboardingCarousel";
import { useStartTest } from "@/features/trading/play/useStartTest";
import { useTestStore } from "@/stores";

/**
 * "새로운 시장에서 다시 도전하기" (SPEC 10장).
 * 기존 진단 기록은 그대로 두고, 직전 진단과 다른 시나리오·새 시드로 새 테스트를 만든다 (testStore.start).
 * 재진단 비용(모의 광고·결제) 조건은 STEP 7에서 이 버튼 앞에 붙인다.
 */
export function RetakeButton() {
  const hasSession = useTestStore((s) => s.session !== null);
  const { requestStart, resume, onboarding } = useStartTest();
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div>
      <Button block onClick={() => (hasSession ? setConfirmOpen(true) : requestStart())}>
        <RefreshCw aria-hidden size={18} />
        새로운 시장에서 다시 도전하기
      </Button>
      <p className="mt-2 text-[13px] leading-5 break-keep text-fg-sub">{RETAKE_GUIDE}</p>

      <Sheet
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="진행 중인 테스트가 있어요"
        description="새로 시작하면 진행 중인 테스트는 사라져요. 완료한 진단 기록은 그대로 남아요."
      >
        <div className="flex flex-col gap-2">
          <Button
            block
            onClick={() => {
              setConfirmOpen(false);
              resume();
            }}
          >
            이어서 테스트하기
          </Button>
          <Button
            block
            variant="secondary"
            onClick={() => {
              setConfirmOpen(false);
              requestStart();
            }}
          >
            새 시장에서 새로 시작하기
          </Button>
        </div>
      </Sheet>
      <OnboardingCarousel {...onboarding} />
    </div>
  );
}
