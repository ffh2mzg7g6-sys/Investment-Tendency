"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ChevronRight, Sprout, Target } from "lucide-react";
import { Badge, IconCircle } from "@/components/IconCircle";
import { Button } from "@/components/Button";
import { ProgressBar } from "@/components/ProgressBar";
import { Skeleton } from "@/components/States";
import { typeVisual, TypeIcon } from "@/components/TypeIcon";
import { OnboardingCarousel } from "@/features/trading/play/OnboardingCarousel";
import { getSessionProgress } from "@/features/trading/play/session";
import { useStartTest } from "@/features/trading/play/useStartTest";
import { useKstDay } from "@/hooks/useToday";
import { selectLatestDiagnosis, useHistoryStore, useTestStore, useUserStore } from "@/stores";
import { formatDate } from "@/utils/format";
import { CONFIDENCE_LABEL, pickBriefing, summarizeGrowth, summarizeRepresentative } from "./summary";

const reportHref = (id: string) => `/report?id=${encodeURIComponent(id)}`;

/** 섹션 사이 굵은 구분 (카드를 쌓지 않고 면으로 나눈다) */
function SectionGap() {
  return <div aria-hidden className="my-8 h-2 bg-surface-sub" />;
}

function useHomeReady() {
  const a = useUserStore((s) => s.hydrated);
  const b = useHistoryStore((s) => s.hydrated);
  const c = useTestStore((s) => s.hydrated);
  return a && b && c;
}

/* ───────── 나의 대표 투자 성향 + 메인 CTA ───────── */

function RepresentativeSection() {
  const latest = useHistoryStore(selectLatestDiagnosis);
  const summary = useMemo(() => summarizeRepresentative(latest), [latest]);

  if (summary.state === "NONE") {
    return (
      <div>
        <p className="text-[19px] leading-7 font-bold text-fg">아직 발견하지 못한 나의 투자 강점</p>
        <p className="mt-1 text-[15px] leading-6 break-keep text-fg-sub">
          4가지 시장을 경험하고 나의 투자 유형을 확인해 보세요.
        </p>
      </div>
    );
  }

  if (summary.state === "NO_REPRESENTATIVE") {
    return (
      <div>
        <p className="text-[19px] leading-7 font-bold break-keep text-fg">
          이번 테스트에서는 대표 유형을 정하기 어려웠어요
        </p>
        <p className="mt-1 text-[15px] leading-6 break-keep text-fg-sub">
          점수를 낼 수 있었던 라운드가 2개보다 적었어요. 사고파는 판단을 조금 더 해 보면서 다시 도전해 보세요.
        </p>
        <Link
          href={reportHref(summary.diagnosisId)}
          className="mt-3 inline-flex min-h-touch items-center text-[14px] font-medium text-fg-sub"
        >
          {formatDate(summary.completedAt)} 결과 보기
          <ChevronRight aria-hidden size={16} />
        </Link>
      </div>
    );
  }

  const names = summary.types.map((c) => typeVisual(c).name);
  return (
    <div>
      <div className="flex items-center gap-3">
        <div className="flex -space-x-2">
          {summary.types.map((c) => (
            <TypeIcon key={c} code={c} solid size={48} />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[19px] leading-7 font-bold text-fg">{names.join(" · ")}</p>
          <p className="text-[13px] text-fg-sub">
            {summary.types.length > 1 ? "공동 대표 유형" : "대표 유형"}
            {summary.confidence && ` · 신뢰도 ${CONFIDENCE_LABEL[summary.confidence]}`}
          </p>
        </div>
        <p className="shrink-0 text-right">
          <span className="text-[28px] leading-9 font-bold text-fg tabular-nums">{summary.displayScore}</span>
          <span className="ml-0.5 text-[15px] font-semibold text-fg">점</span>
          <span className="block text-[12px] text-fg-sub">강점 점수</span>
        </p>
      </div>
      <p className="mt-4 text-[15px] leading-6 break-keep text-fg">{summary.strengthLine}</p>
      <div className="mt-2 flex items-center justify-between">
        <span className="text-[13px] text-fg-sub">최근 진단 {formatDate(summary.completedAt)}</span>
        <Link
          href={reportHref(summary.diagnosisId)}
          className="inline-flex min-h-touch items-center text-[14px] font-medium text-primary"
        >
          결과 리포트 다시 보기
          <ChevronRight aria-hidden size={16} />
        </Link>
      </div>
    </div>
  );
}

function MainCta() {
  const session = useTestStore((s) => s.session);
  const { requestStart, resume, onboarding } = useStartTest();
  const progress = session ? getSessionProgress(session) : null;

  return (
    <div className="mt-6">
      {progress ? (
        <>
          <div className="mb-2 flex items-baseline justify-between text-[13px]">
            <span className="font-medium text-fg">
              {progress.roundFinished ? `라운드 ${progress.round} 결과 확인 중` : `라운드 ${progress.round} · 턴 ${progress.turn}`}
            </span>
            <span className="text-fg-sub tabular-nums">
              {progress.completedTurns}/{progress.totalTurns}턴
            </span>
          </div>
          <ProgressBar value={progress.completedTurns} max={progress.totalTurns} label="테스트 진행률" className="mb-4" />
          <Button block onClick={resume}>
            이어서 테스트하기
          </Button>
        </>
      ) : (
        <Button block onClick={requestStart}>
          3,000만 원으로 투자 강점 테스트 시작하기
        </Button>
      )}
      <OnboardingCarousel {...onboarding} />
    </div>
  );
}

/* ───────── 오늘의 투자 챌린지 (STEP 6에서 구현) ───────── */

function ChallengePlaceholder() {
  return (
    <section aria-labelledby="challenge-title" className="flex items-center gap-3 px-5">
      <IconCircle icon={Target} tone="orange" size={40} />
      <div className="min-w-0 flex-1">
        <h2 id="challenge-title" className="text-[16px] font-semibold text-fg">
          오늘의 투자 챌린지
        </h2>
        <p className="text-[13px] leading-5 text-fg-sub">하루 한 번, 5턴으로 짧게 연습해요</p>
      </div>
      <Badge tone="gray">준비 중</Badge>
    </section>
  );
}

/* ───────── 가상 시장 브리핑 ───────── */

function BriefingSection() {
  const day = useKstDay();
  const briefing = day === null ? undefined : pickBriefing(day);

  return (
    <section aria-labelledby="briefing-title" className="mt-6 px-5">
      <h2 id="briefing-title" className="sr-only">
        오늘의 시장 한 줄 브리핑
      </h2>
      <Badge tone="green">가상 시장 브리핑</Badge>
      {briefing === undefined ? (
        <Skeleton className="mt-2 h-6 w-full" />
      ) : briefing === null ? (
        <p className="mt-2 text-[14px] text-fg-sub">오늘의 브리핑을 불러오지 못했어요.</p>
      ) : (
        <p className="mt-2 text-[15px] leading-6 break-keep text-fg">{briefing.text}</p>
      )}
      <p className="mt-1 text-[12px] text-fg-sub">실제 시장 소식이 아니라 학습을 위해 만든 가상의 이야기예요.</p>
    </section>
  );
}

/* ───────── 나의 투자 성장 기록 ───────── */

function DeltaText({ delta }: { delta: number | null }) {
  if (delta === null) return <span className="text-fg-sub">-</span>;
  if (delta === 0) return <span className="text-fg-sub">변화 없음</span>;
  return (
    <span className={delta > 0 ? "text-rise" : "text-fall"}>
      {delta > 0 ? "▲" : "▼"} {Math.abs(delta)}
    </span>
  );
}

function GrowthSection() {
  const diagnoses = useHistoryStore((s) => s.diagnoses);
  const growth = useMemo(() => summarizeGrowth(diagnoses), [diagnoses]);

  return (
    <section aria-labelledby="growth-title" className="px-5">
      <h2 id="growth-title" className="text-[17px] font-semibold text-fg">
        나의 투자 성장 기록
      </h2>

      <dl className="mt-4 grid grid-cols-3 text-center">
        <div>
          <dt className="text-[12px] text-fg-sub">전체 플레이</dt>
          <dd className="mt-0.5 text-[17px] font-bold text-fg tabular-nums">{growth.totalPlays}회</dd>
        </div>
        <div className="border-x border-line">
          <dt className="text-[12px] text-fg-sub">최근 강점 점수</dt>
          <dd className="mt-0.5 text-[17px] font-bold text-fg tabular-nums">
            {growth.latestScore === null ? "-" : `${growth.latestScore}점`}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] text-fg-sub">완료한 챌린지</dt>
          <dd className="mt-0.5 text-[17px] font-bold text-fg tabular-nums">{growth.completedChallenges}회</dd>
        </div>
      </dl>

      {growth.entries.length === 0 ? (
        <div className="mt-4 rounded-card bg-surface-sub">
          <p className="flex items-start gap-2 px-4 py-4 text-[14px] leading-5 break-keep text-fg-sub">
            <Sprout aria-hidden size={18} className="mt-0.5 shrink-0" />
            첫 테스트를 마치면 이곳에 진단 결과와 점수 변화가 쌓여요.
          </p>
        </div>
      ) : (
        <>
          {growth.typeChanges && (
            <div className="mt-6">
              <h3 className="text-[14px] font-semibold text-fg">유형별 점수 변화</h3>
              <p className="text-[12px] text-fg-sub">직전 진단과 비교했어요</p>
              <ul className="mt-2 divide-y divide-line">
                {growth.typeChanges.map((c) => (
                  <li key={c.typeCode} className="flex items-center justify-between py-2.5 text-[14px]">
                    <span className="text-fg">{c.name}</span>
                    <span className="flex items-center gap-3 tabular-nums">
                      <span className="font-semibold text-fg">{c.latest === null ? "점수 없음" : `${c.latest}점`}</span>
                      <span className="w-16 text-right text-[13px]">
                        <DeltaText delta={c.delta} />
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6">
            <h3 className="text-[14px] font-semibold text-fg">이전 진단 결과</h3>
            <ul className="mt-1 divide-y divide-line">
              {growth.entries.slice(0, 5).map((e) => (
                <li key={e.id}>
                  <Link href={reportHref(e.id)} className="flex min-h-14 items-center gap-3 py-2">
                    <span className="w-24 shrink-0 text-[13px] text-fg-sub tabular-nums">{formatDate(e.completedAt)}</span>
                    <span className="min-w-0 flex-1 truncate text-[15px] text-fg">
                      {e.types.length > 0 ? e.types.map((c) => typeVisual(c).name).join(" · ") : "대표 유형 미선정"}
                    </span>
                    <span className="shrink-0 text-[15px] font-semibold text-fg tabular-nums">
                      {e.topScore === null ? "-" : `${e.topScore}점`}
                    </span>
                    <ChevronRight aria-hidden size={16} className="shrink-0 text-fg-sub" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}

/* ───────── 홈 ───────── */

export function HomeScreen() {
  const ready = useHomeReady();

  return (
    <>
      <div className="bg-blue-band px-5 pt-8 pb-7">
        <h1 className="text-[22px] leading-8 font-bold break-keep text-fg">나에게 가장 잘 맞는 투자 방식은?</h1>
        <p className="mt-1 text-[15px] leading-6 break-keep text-fg-sub">
          3,000만 원의 가상 자금으로 나만의 투자 강점을 발견해 보세요.
        </p>
      </div>

      <section aria-labelledby="rep-title" className="px-5 pt-7">
        <h2 id="rep-title" className="mb-3 text-[13px] font-medium text-fg-sub">
          나의 대표 투자 성향
        </h2>
        {ready ? (
          <>
            <RepresentativeSection />
            <MainCta />
          </>
        ) : (
          <div role="status" aria-label="불러오는 중이에요" className="flex flex-col gap-3">
            <Skeleton className="h-7 w-3/4" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="mt-3 h-14 w-full" />
          </div>
        )}
      </section>

      <SectionGap />
      <ChallengePlaceholder />
      <BriefingSection />
      <SectionGap />

      {ready ? (
        <GrowthSection />
      ) : (
        <div className="px-5">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="mt-4 h-20 w-full" />
        </div>
      )}
    </>
  );
}
