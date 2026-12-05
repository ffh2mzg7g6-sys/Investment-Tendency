"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { Button } from "@/components/Button";
import { Sheet } from "@/components/Sheet";
import { EmptyState, ErrorState, LoadingBlock } from "@/components/States";
import { useTestStore, useUiStore } from "@/stores";
import type { Action } from "@/types/trading";
import { AssetSummary } from "./AssetSummary";
import { ChartSection } from "./ChartSection";
import { NewsList } from "./NewsList";
import { PlayHeader } from "./PlayHeader";
import { ProductGuideCard } from "./ProductGuideCard";
import { RoundResult } from "./RoundResult";
import { TradeButtons } from "./TradeButtons";

/**
 * 플레이 화면 (/play, SPEC 7장). 하단 네비와 광고 없음.
 * 화면 데이터는 store의 screen(현재 턴까지)만 쓴다. 금액 계산은 하지 않는다.
 */
export function PlayScreen() {
  const router = useRouter();
  const hydrated = useTestStore((s) => s.hydrated);
  const session = useTestStore((s) => s.session);
  const screen = useTestStore((s) => s.screen);
  const error = useTestStore((s) => s.error);
  const submitting = useTestStore((s) => s.submitting);
  const finishing = useTestStore((s) => s.finishing);
  const lastTabPath = useUiStore((s) => s.lastTabPath);
  const [exitOpen, setExitOpen] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisFailed, setAnalysisFailed] = useState(false);

  const exitTo = lastTabPath ?? "/test";
  const leave = useCallback(() => router.push(exitTo), [router, exitTo]);

  // 라운드·단계·턴이 바뀌면 맨 위(가격·차트)로 올린다
  const positionKey = screen ? `${screen.stage}-${screen.header.round}-${screen.header.turn}` : "";
  useEffect(() => {
    if (!positionKey) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  }, [positionKey]);

  const onSelect = useCallback(
    (action: Action) => {
      const current = useTestStore.getState().screen;
      if (current?.stage !== "DECIDE") return;
      useTestStore.getState().act(action, current.header.turn);
    },
    [],
  );

  const onFinish = useCallback(() => {
    setAnalyzing(true);
    setAnalysisFailed(false);
    // 로딩 화면을 먼저 그린 뒤 분석한다
    setTimeout(() => {
      const id = useTestStore.getState().finish();
      if (id) {
        router.replace(`/report?id=${encodeURIComponent(id)}`);
      } else {
        setAnalyzing(false);
        setAnalysisFailed(true);
      }
    }, 50);
  }, [router]);

  if (!hydrated) {
    return <LoadingBlock className="px-5 pt-8" />;
  }

  if (analyzing || finishing) {
    return (
      <div role="status" aria-live="polite" className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <span aria-hidden className="size-8 animate-spin rounded-full border-[3px] border-line border-t-primary" />
        <p className="mt-5 text-[17px] font-semibold text-fg">투자 강점을 분석하고 있어요</p>
        <p className="mt-1 text-[14px] text-fg-sub">20번의 판단을 가능한 모든 매매 경로와 비교하는 중이에요.</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex min-h-dvh flex-col justify-center">
        <EmptyState
          icon={ClipboardList}
          title="진행 중인 테스트가 없어요"
          description="테스트 탭에서 새로 시작할 수 있어요."
          action={
            <Button size="md" onClick={() => router.push("/test")}>
              테스트 탭으로 가기
            </Button>
          }
        />
      </div>
    );
  }

  if (!screen) {
    return (
      <div className="flex min-h-dvh flex-col justify-center px-5">
        <ErrorState
          title="진행 중인 테스트를 불러오지 못했어요"
          description="시나리오가 바뀌었거나 저장된 기록이 손상되었어요. 처음부터 다시 시작해 주세요."
          retryLabel="처음부터 다시 시작"
          onRetry={() => useTestStore.getState().start()}
        >
          <Button variant="secondary" block onClick={leave}>
            나가기
          </Button>
        </ErrorState>
      </div>
    );
  }

  const header = screen.header;

  return (
    <div className="flex min-h-dvh flex-col">
      <PlayHeader
        header={header}
        stageLabel={screen.stage === "GUIDE" ? "상품 안내" : screen.stage === "ROUND_RESULT" ? "라운드 결과" : undefined}
        onExit={() => setExitOpen(true)}
      />

      {error && (
        <p role="alert" className="mx-5 mt-3 rounded-card bg-red-tint px-4 py-3 text-[14px] text-fg">
          {analysisFailed ? "결과를 분석하지 못했어요. 다시 시도해 주세요." : "처리하지 못했어요. 다시 시도해 주세요."}
        </p>
      )}

      {screen.stage === "GUIDE" && (
        <ProductGuideCard
          header={header}
          product={screen.product}
          guide={screen.guide}
          onConfirm={() => useTestStore.getState().acknowledgeGuide()}
        />
      )}

      {screen.stage === "DECIDE" && (
        <div className="flex flex-col gap-7 px-5 pt-4 pb-6">
          <AssetSummary asset={screen.play.asset} />
          <ChartSection
            product={screen.play.product}
            chart={screen.play.chart}
            price={screen.play.price}
            change={screen.play.change}
            animateReveal
          />
          <NewsList title="시장 정보" news={screen.play.news} />
          <TradeButtons buttons={screen.play.buttons} locked={submitting} onSelect={onSelect} />
        </div>
      )}

      {screen.stage === "ROUND_RESULT" && (
        <RoundResult
          header={header}
          result={screen.result}
          isLastRound={screen.isLastRound}
          busy={finishing || analyzing}
          onNext={() => (screen.isLastRound ? onFinish() : useTestStore.getState().nextRound())}
        />
      )}

      <Sheet
        open={exitOpen}
        onClose={() => setExitOpen(false)}
        title="테스트를 잠시 멈출까요?"
        description="진행 상태는 자동으로 저장돼요. 홈이나 테스트 탭에서 언제든 이어서 할 수 있어요."
      >
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={leave}>
            나가기
          </Button>
          <Button className="flex-1" onClick={() => setExitOpen(false)}>
            계속하기
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
