"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useTestStore, useUserStore } from "@/stores";

type OnboardingMode = "start" | "review" | null;

/**
 * 테스트 시작 흐름: 온보딩을 본 적 없으면 온보딩 → 시작. 진행 중이면 이어하기.
 * 시작하면 4라운드 계획을 확정·저장하고 /play로 이동한다.
 */
export function useStartTest() {
  const router = useRouter();
  const onboardingCompleted = useUserStore((s) => s.onboardingCompleted);
  const completeOnboarding = useUserStore((s) => s.completeOnboarding);
  const [mode, setMode] = useState<OnboardingMode>(null);

  const begin = useCallback(() => {
    useTestStore.getState().start();
    if (useTestStore.getState().session) router.push("/play");
  }, [router]);

  const requestStart = useCallback(() => {
    if (onboardingCompleted) begin();
    else setMode("start");
  }, [onboardingCompleted, begin]);

  const resume = useCallback(() => router.push("/play"), [router]);

  const closeOnboarding = useCallback(() => {
    completeOnboarding();
    const was = mode;
    setMode(null);
    if (was === "start") begin();
  }, [completeOnboarding, mode, begin]);

  return {
    requestStart,
    resume,
    openOnboardingReview: () => setMode("review"),
    onboarding: {
      open: mode !== null,
      finishLabel: mode === "start" ? "테스트 시작하기" : "확인했어요",
      onClose: closeOnboarding,
    },
  };
}
