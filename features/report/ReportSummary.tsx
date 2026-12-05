"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { FileSearch } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState, LoadingBlock } from "@/components/States";
import { typeVisual, TypeIcon } from "@/components/TypeIcon";
import { CONFIDENCE_LABEL } from "@/features/home/summary";
import { findDiagnosis, useHistoryStore } from "@/stores";
import { formatDate, formatPct, formatWon, toneClass } from "@/utils/format";

const STATUS_LABEL = { WATCH: "관망 전략", INSUFFICIENT: "진단 데이터 부족" } as const;

/**
 * 임시 결과 요약 (/report?id=...). 본 리포트는 STEP 5에서 만든다.
 * 저장된 분석 결과를 표시만 한다.
 */
export function ReportSummary() {
  const params = useSearchParams();
  const id = params.get("id");
  const hydrated = useHistoryStore((s) => s.hydrated);
  const record = useHistoryStore((s) => findDiagnosis(s.diagnoses, id));

  if (!hydrated) return <LoadingBlock className="px-5 pt-8" />;

  if (!record) {
    return (
      <>
        <PageHeader title="진단 결과" />
        <EmptyState
          icon={FileSearch}
          title="결과를 찾을 수 없어요"
          description="기록이 지워졌거나 주소가 올바르지 않아요."
          action={
            <Link href="/" className="inline-flex min-h-touch items-center rounded-card bg-primary px-4 text-[15px] font-semibold text-white">
              홈으로 가기
            </Link>
          }
        />
      </>
    );
  }

  const { result } = record;
  const reps = result.representativeTypes;

  return (
    <>
      <PageHeader title="진단 결과" />
      <div className="px-5">
        <p className="text-[13px] text-fg-sub">{formatDate(record.completedAt)} 진단</p>

        {reps.length > 0 ? (
          <div className="mt-3 flex items-center gap-3">
            <div className="flex -space-x-2">
              {reps.map((c) => (
                <TypeIcon key={c} code={c} solid size={48} />
              ))}
            </div>
            <div>
              <p className="text-[19px] leading-7 font-bold text-fg">
                {reps.map((c) => typeVisual(c).name).join(" · ")}
              </p>
              {result.confidence && (
                <p className="text-[13px] text-fg-sub">진단 신뢰도 {CONFIDENCE_LABEL[result.confidence.level]}</p>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-3 text-[17px] leading-7 font-bold break-keep text-fg">
            이번 테스트에서는 대표 유형을 정하기 어려웠어요
          </p>
        )}

        <section className="mt-8" aria-labelledby="rank-title">
          <h2 id="rank-title" className="text-[17px] font-semibold text-fg">
            이번 시뮬레이션 강점 점수
          </h2>
          {result.ranking.length === 0 ? (
            <p className="mt-2 text-[14px] text-fg-sub">점수가 계산된 유형이 없어요.</p>
          ) : (
            <ol className="mt-3 flex flex-col gap-3">
              {result.ranking.map((r) => (
                <li key={r.typeCode}>
                  <div className="flex items-baseline justify-between text-[15px]">
                    <span className="text-fg">
                      <span className="mr-2 text-[13px] text-fg-sub tabular-nums">{r.rank}위</span>
                      {typeVisual(r.typeCode).name}
                    </span>
                    <span className="font-semibold text-fg tabular-nums">{r.displayScore}점</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-sub" aria-hidden>
                    <div className="h-full rounded-full bg-primary" style={{ width: `${r.displayScore}%` }} />
                  </div>
                </li>
              ))}
            </ol>
          )}
          {result.excluded.length > 0 && (
            <ul className="mt-4 flex flex-col gap-1 text-[14px] text-fg-sub">
              {result.excluded.map((e) => (
                <li key={e.typeCode}>
                  {typeVisual(e.typeCode).name} · {STATUS_LABEL[e.status]}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-8" aria-labelledby="round-title">
          <h2 id="round-title" className="text-[17px] font-semibold text-fg">
            라운드별 결과
          </h2>
          <ul className="mt-2 divide-y divide-line">
            {record.rounds.map((r) => (
              <li key={r.round} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-[13px] text-fg-sub">라운드 {r.round}</p>
                  <p className="text-[15px] text-fg">{r.exposedName}</p>
                </div>
                <div className="text-right tabular-nums">
                  <p className={`text-[15px] font-semibold ${toneClass(r.settlement.returnPct)}`}>
                    {formatPct(r.settlement.returnPct)}
                  </p>
                  <p className="text-[13px] text-fg-sub">{formatWon(r.settlement.finalEquity)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <p className="mt-6 rounded-card bg-surface-sub px-4 py-3 text-[13px] leading-5 break-keep text-fg-sub">
          강점 점수는 이번 시뮬레이션의 가능한 모든 매매 경로와 비교한 상대 점수예요. 자세한 분석 리포트는 곧 열려요.
        </p>

        <Link
          href="/"
          className="mt-6 flex min-h-14 w-full items-center justify-center rounded-card bg-surface-sub text-[17px] font-semibold text-fg"
        >
          홈으로
        </Link>
      </div>
    </>
  );
}
