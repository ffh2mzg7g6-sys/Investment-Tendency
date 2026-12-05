"use client";

import { useState } from "react";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/Button";
import { PageHeader } from "@/components/PageHeader";
import { ProgressBar } from "@/components/ProgressBar";
import { Sheet } from "@/components/Sheet";
import { LoadingBlock } from "@/components/States";
import { diagnosisRounds } from "@/config/rounds";
import { useTestStore, useUserStore } from "@/stores";
import { OnboardingCarousel } from "./OnboardingCarousel";
import { getSessionProgress } from "./session";
import { useStartTest } from "./useStartTest";

/** 테스트 탭 (/test): 테스트 소개, 시작·이어하기, 온보딩 다시 보기 */
export function TestIntroScreen() {
  const testHydrated = useTestStore((s) => s.hydrated);
  const userHydrated = useUserStore((s) => s.hydrated);
  const hydrated = testHydrated && userHydrated;
  const session = useTestStore((s) => s.session);
  const error = useTestStore((s) => s.error);
  const { requestStart, resume, openOnboardingReview, onboarding } = useStartTest();
  const [confirmRestart, setConfirmRestart] = useState(false);

  const progress = session ? getSessionProgress(session) : null;

  return (
    <>
      <PageHeader title="테스트" />
      <div className="px-5">
        <p className="text-[17px] leading-7 font-semibold break-keep text-fg">
          4가지 가상 시장에서 직접 사고팔며 나에게 맞는 투자 방식을 찾아요.
        </p>

        <dl className="mt-6 grid grid-cols-3 border-y border-line py-4 text-center">
          <div>
            <dt className="text-[13px] text-fg-sub">판단 횟수</dt>
            <dd className="mt-0.5 text-[17px] font-bold text-fg">20번</dd>
          </div>
          <div className="border-x border-line">
            <dt className="text-[13px] text-fg-sub">걸리는 시간</dt>
            <dd className="mt-0.5 text-[17px] font-bold text-fg">3~5분</dd>
          </div>
          <div>
            <dt className="text-[13px] text-fg-sub">라운드 자금</dt>
            <dd className="mt-0.5 text-[17px] font-bold text-fg">3,000만 원</dd>
          </div>
        </dl>

        <section className="mt-8" aria-labelledby="rounds-title">
          <h2 id="rounds-title" className="text-[17px] font-semibold text-fg">
            이렇게 진행돼요
          </h2>
          <ol className="mt-3">
            {diagnosisRounds.map((r) => (
              <li key={r.round} className="flex items-baseline gap-4 py-2.5">
                <span className="w-16 shrink-0 text-[13px] font-medium text-fg-sub tabular-nums">라운드 {r.round}</span>
                <span className="text-[15px] text-fg">{r.exposedName}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[13px] leading-5 break-keep text-fg-sub">
            라운드마다 가상 자금 3,000만 원으로 새로 시작하고, 5번 판단한 뒤 자동으로 정산해요.
          </p>
        </section>

        <div className="mt-10">
          {!hydrated ? (
            <LoadingBlock />
          ) : session && progress ? (
            <div>
              <div className="flex items-baseline justify-between">
                <p className="text-[15px] font-semibold text-fg">
                  {progress.allFinished
                    ? "결과 분석만 남았어요"
                    : progress.roundFinished
                      ? `라운드 ${progress.round} 결과 확인 중`
                      : `라운드 ${progress.round} · 턴 ${progress.turn} 진행 중`}
                </p>
                <span className="text-[13px] text-fg-sub tabular-nums">
                  {progress.completedTurns}/{progress.totalTurns}
                </span>
              </div>
              <ProgressBar
                className="mt-2"
                value={progress.completedTurns}
                max={progress.totalTurns}
                label="테스트 진행률"
              />
              {error && (
                <p role="alert" className="mt-3 text-[14px] leading-5 break-keep text-rise">
                  진행 중인 테스트를 불러오지 못했어요. 처음부터 다시 시작해 주세요.
                </p>
              )}
              <div className="mt-5 flex flex-col gap-2">
                {!error && (
                  <Button block onClick={resume}>
                    이어서 테스트하기
                  </Button>
                )}
                <Button variant={error ? "primary" : "ghost"} block onClick={() => setConfirmRestart(true)}>
                  처음부터 다시 시작
                </Button>
              </div>
            </div>
          ) : (
            <Button block onClick={requestStart}>
              3,000만 원으로 테스트 시작하기
            </Button>
          )}
        </div>

        <button
          type="button"
          onClick={openOnboardingReview}
          className="mt-4 inline-flex min-h-touch items-center gap-1.5 text-[14px] font-medium text-fg-sub"
        >
          <BookOpen aria-hidden size={16} />
          진행 방식 다시 보기
        </button>
      </div>

      <Sheet
        open={confirmRestart}
        onClose={() => setConfirmRestart(false)}
        title="처음부터 다시 시작할까요?"
        description="지금까지 진행한 기록은 사라지고, 새로운 시장으로 다시 시작해요."
      >
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setConfirmRestart(false)}>
            취소
          </Button>
          <Button
            className="flex-1"
            onClick={() => {
              setConfirmRestart(false);
              useTestStore.getState().abandon();
              requestStart();
            }}
          >
            다시 시작
          </Button>
        </div>
      </Sheet>

      <OnboardingCarousel {...onboarding} />
    </>
  );
}
