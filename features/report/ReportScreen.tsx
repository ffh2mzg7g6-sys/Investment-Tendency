"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CircleCheck, FileSearch, Lightbulb, ShieldAlert } from "lucide-react";
import { Disclaimer } from "@/components/Disclaimer";
import { Badge, IconCircle, type Tone } from "@/components/IconCircle";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState, ErrorState, LoadingBlock } from "@/components/States";
import { typeVisual, TypeIcon } from "@/components/TypeIcon";
import { NO_REPRESENTATIVE_TITLE, SCORE_NOTE } from "@/data/copy/report";
import { CONFIDENCE_LABEL } from "@/features/home/summary";
import { useHistoryStore } from "@/stores";
import { formatDate, formatPct, formatRatio, formatWon, toneClass } from "@/utils/format";
import { isPremiumUnlocked } from "./premium";
import { PremiumSection } from "./PremiumSection";
import { RetakeButton } from "./RetakeButton";
import { buildReportView, type ReportView } from "./reportModel";

/** 결과 화면 상단은 대표 유형 컬러의 연한 배경 (SPEC 3장) */
const bandClass: Record<Tone, string> = {
  blue: "bg-blue-tint",
  orange: "bg-orange-tint",
  green: "bg-green-tint",
  purple: "bg-purple-tint",
  red: "bg-red-tint",
  gray: "bg-surface-sub",
};

function SectionGap() {
  return <div aria-hidden className="my-8 h-2 bg-surface-sub" />;
}

function SectionTitle({ id, children, sub }: { id: string; children: React.ReactNode; sub?: string }) {
  return (
    <div className="mb-3">
      <h2 id={id} className="text-[17px] font-semibold text-fg">
        {children}
      </h2>
      {sub && <p className="mt-0.5 text-[13px] leading-5 break-keep text-fg-sub">{sub}</p>}
    </div>
  );
}

/* ───────── 1. 대표 투자 성향 ───────── */

/** 대표 유형 컬러 (미선정이면 회색). 이 화면의 보조 컬러는 대표 유형·개선할 점(오렌지)·잠금(퍼플)으로 제한한다 */
const repTone = (view: ReportView): Tone =>
  view.representative.kind === "SELECTED" ? typeVisual(view.representative.types[0]!.typeCode).tone : "gray";

function RepresentativeBlock({ view }: { view: ReportView }) {
  const rep = view.representative;
  const tone = repTone(view);

  return (
    <section aria-labelledby="rep-title" className={`${bandClass[tone]} px-5 pt-6 pb-7`}>
      <p className="text-[13px] text-fg-sub">{formatDate(view.completedAt)} 진단</p>
      <h1 id="rep-title" className="mt-1 text-[13px] font-medium text-fg-sub">
        이번 시뮬레이션의 대표 투자 성향
      </h1>

      {rep.kind === "SELECTED" ? (
        <>
          <div className="mt-3 flex items-center gap-3">
            <div className="flex -space-x-2">
              {rep.types.map((t) => (
                <TypeIcon key={t.typeCode} code={t.typeCode} solid size={52} />
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[22px] leading-8 font-bold break-keep text-fg">
                {rep.types.map((t) => t.name).join(" · ")}
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {rep.types.length > 1 && (
                  <span className="rounded-md bg-surface px-2 py-0.5 text-[12px] font-semibold text-fg">공동 대표 유형</span>
                )}
                {rep.confidence && (
                  <span className="rounded-md bg-surface px-2 py-0.5 text-[12px] font-semibold text-fg">
                    진단 신뢰도 {CONFIDENCE_LABEL[rep.confidence.level]}
                  </span>
                )}
                <span className="rounded-md bg-surface px-2 py-0.5 text-[12px] font-semibold text-fg">
                  점수 계산 라운드 {rep.scoredRounds}/{rep.totalRounds}
                </span>
              </div>
            </div>
          </div>
          <p className="mt-4 text-fg">
            <span className="text-[13px] text-fg-sub">이번 시뮬레이션 강점 점수 </span>
            <span className="text-[28px] leading-9 font-bold tabular-nums">{rep.displayScore}</span>
            <span className="ml-0.5 text-[15px] font-semibold">점</span>
          </p>
          <div className="mt-3 flex flex-col gap-1.5">
            {[...rep.descriptions, ...rep.summary].map((t) => (
              <p key={t} className="text-[15px] leading-6 break-keep text-fg">
                {t}
              </p>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="mt-3 text-[20px] leading-8 font-bold break-keep text-fg">{NO_REPRESENTATIVE_TITLE}</p>
          <span className="mt-2 inline-block rounded-md bg-surface px-2 py-0.5 text-[12px] font-semibold text-fg">
            점수 계산 라운드 {rep.scoredRounds}/{rep.totalRounds}
          </span>
          <p className="mt-3 text-[15px] leading-6 break-keep text-fg">{rep.reason}</p>
          <div className="mt-1.5 flex flex-col gap-1.5">
            {rep.summary.map((t) => (
              <p key={t} className="text-[15px] leading-6 break-keep text-fg">
                {t}
              </p>
            ))}
          </div>
          <a href="#retake" className="mt-3 inline-flex min-h-touch items-center text-[14px] font-semibold text-primary">
            다시 도전하기로 이동
          </a>
        </>
      )}

      {rep.traits.length > 0 && (
        <div className="mt-5 rounded-card bg-surface px-4 py-3">
          <h2 className="text-[14px] font-semibold text-fg">투자 판단 특징</h2>
          <ul className="mt-1.5 flex flex-col gap-1">
            {rep.traits.map((t) => (
              <li key={t} className="text-[14px] leading-6 break-keep text-fg">
                {t}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/* ───────── 2. 투자 강점 순위 ───────── */

function RankingBlock({ view }: { view: ReportView }) {
  return (
    <section aria-labelledby="rank-title" className="px-5">
      <SectionTitle id="rank-title" sub={SCORE_NOTE}>
        투자 강점 순위
      </SectionTitle>
      {view.ranking.length === 0 ? (
        <p className="text-[14px] text-fg-sub">이번 진단에서는 점수를 계산한 유형이 없어요.</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {view.ranking.map((r) => (
            <li key={r.typeCode}>
              <div>
                <div>
                  <div className="flex items-baseline justify-between gap-2 text-[15px]">
                    <span className="min-w-0 truncate text-fg">
                      <span className="mr-1.5 text-[13px] text-fg-sub tabular-nums">
                        {r.tied ? `공동 ${r.rank}위` : `${r.rank}위`}
                      </span>
                      {r.name}
                    </span>
                    <span className="shrink-0 font-semibold text-fg tabular-nums">{r.displayScore}점</span>
                  </div>
                  <div
                    role="meter"
                    aria-label={`${r.name} 이번 시뮬레이션 강점 점수`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={r.displayScore}
                    className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-sub"
                  >
                    <div className="h-full rounded-full bg-primary" style={{ width: `${r.displayScore}%` }} />
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      {view.excluded.length > 0 && (
        <div className="mt-6">
          <h3 className="text-[14px] font-semibold text-fg">순위에서 제외된 유형</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {view.excluded.map((e) => (
              <li key={e.typeCode} className="rounded-card bg-surface-sub px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-semibold text-fg">{e.name}</span>
                  <Badge tone="gray">{e.statusLabel}</Badge>
                </div>
                {e.status === "WATCH" && e.watch ? (
                  <>
                    <dl className="mt-3 grid grid-cols-2 gap-2">
                      <div className="rounded-[12px] bg-surface px-3 py-2">
                        <dt className="text-[12px] text-fg-sub">놓친 상승폭</dt>
                        <dd className="text-[16px] font-semibold text-rise tabular-nums">
                          최대 {formatPct(e.watch.missedRisePct)}
                        </dd>
                      </div>
                      <div className="rounded-[12px] bg-surface px-3 py-2">
                        <dt className="text-[12px] text-fg-sub">피한 하락폭</dt>
                        <dd className="text-[16px] font-semibold text-fall tabular-nums">
                          최대 {formatPct(-e.watch.avoidedDropPct)}
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-2 text-[13px] leading-5 break-keep text-fg-sub">
                      매수 없이 관망해서 점수 대신 관망 전략으로 분석했어요. 라운드 동안 가격은{" "}
                      {formatPct(e.watch.periodReturnPct)} 움직였어요.
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-[13px] leading-5 break-keep text-fg-sub">
                    {e.note ?? `평균 투자 비중이 ${formatRatio(e.avgWeight)}라 점수를 계산하지 않았어요.`}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/* ───────── 3. 무료 기본 분석 ───────── */

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] text-fg-sub">{label}</dt>
      <dd className="text-[14px] font-semibold text-fg tabular-nums">{value}</dd>
    </div>
  );
}

const winRateText = (rate: number | null) => (rate === null ? "측정 불가" : formatRatio(rate));

function BasicBlock({ view, tone }: { view: ReportView; tone: Tone }) {
  const { basic } = view;
  return (
    <section aria-labelledby="basic-title" className="px-5">
      <SectionTitle
        id="basic-title"
        sub={
          basic.initialCapital !== null
            ? `라운드마다 ${formatWon(basic.initialCapital)}의 가상 자금으로 시작했어요.`
            : "라운드마다 새 가상 자금으로 시작했어요."
        }
      >
        기본 분석
      </SectionTitle>

      <ul className="divide-y divide-line border-y border-line">
        {basic.rounds.map((r) => (
          <li key={r.round} className="py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[12px] text-fg-sub">
                  라운드 {r.round} · {r.exposedName}
                </p>
                <p className="truncate text-[15px] font-semibold text-fg">{r.name}</p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className={`text-[15px] font-semibold ${toneClass(r.returnPct)}`}>{formatPct(r.returnPct)}</p>
                <p className="text-[12px] text-fg-sub">{formatWon(r.finalEquity)}</p>
              </div>
            </div>
            <dl className="mt-2 grid grid-cols-5 gap-1">
              <Metric label="매매" value={`${r.tradeCount}회`} />
              <Metric label="승률" value={winRateText(r.winRate)} />
              <Metric label="최대 낙폭" value={`${r.mddPct.toFixed(2)}%`} />
              <Metric label="평균 비중" value={formatRatio(r.avgWeight)} />
              <Metric label="보유" value={`${r.holdingTurns}턴`} />
            </dl>
          </li>
        ))}
      </ul>

      <dl className="mt-4 grid grid-cols-3 gap-y-3 rounded-card bg-surface-sub px-4 py-3">
        <Metric label="전체 매매 횟수" value={`${basic.totals.tradeCount}회`} />
        <Metric
          label="전체 승률"
          value={
            basic.totals.winRate === null
              ? "측정 불가"
              : `${formatRatio(basic.totals.winRate)} (${basic.totals.winningCycles}/${basic.totals.closedCycles})`
          }
        />
        <Metric label="평균 최대 낙폭" value={`${basic.totals.avgMddPct.toFixed(2)}%`} />
        <Metric label="평균 투자 비중" value={formatRatio(basic.totals.avgWeight)} />
        <Metric label="평균 보유 턴" value={`${basic.totals.avgHoldingTurns.toFixed(1)}턴`} />
      </dl>
      {basic.totals.winRate === null && (
        <p className="mt-2 text-[12px] leading-5 break-keep text-fg-sub">
          승률은 매수 후 매도(자동 청산 포함)로 마무리한 매매가 있을 때만 계산해요.
        </p>
      )}

      <div className="mt-6">
        <h3 className="flex items-center gap-2 text-[14px] font-semibold text-fg">
          <IconCircle icon={CircleCheck} tone={tone} size={28} />
          대표 강점
        </h3>
        {basic.strengths.length === 0 ? (
          <p className="mt-2 text-[14px] leading-6 break-keep text-fg-sub">
            점수를 계산한 라운드에서 강점으로 볼 근거 수치가 나오지 않았어요.
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1.5">
            {basic.strengths.map((t) => (
              <li key={t} className="text-[15px] leading-6 break-keep text-fg">
                {t}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-5 rounded-card bg-orange-notice px-4 py-3">
        <h3 className="flex items-center gap-2 text-[14px] font-semibold text-fg">
          <IconCircle icon={Lightbulb} tone="orange" size={28} />
          개선할 점
        </h3>
        <p className="mt-2 text-[15px] leading-6 break-keep text-fg">
          {basic.improvement ?? "점수를 계산한 라운드에서 개선할 점으로 볼 근거 수치가 나오지 않았어요."}
        </p>
      </div>
    </section>
  );
}

/* ───────── 유형별 점수 변화 (진단 2회 이상) ───────── */

function HistoryBlock({ view }: { view: ReportView }) {
  const history = view.history;
  if (!history) return null;
  return (
    <>
      <SectionGap />
      <section aria-labelledby="history-title" className="px-5">
        <SectionTitle
          id="history-title"
          sub={`최근 ${history.points.length}번의 진단에서 유형별 강점 점수가 이렇게 바뀌었어요. (${history.points
            .map((p) => formatDate(p.completedAt))
            .join(" → ")})`}
        >
          유형별 점수 변화
        </SectionTitle>
        <ul className="divide-y divide-line">
          {history.rows.map((row) => (
            <li key={row.typeCode} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
              <span className="shrink-0 text-fg">{row.name}</span>
              <span className="flex min-w-0 items-center gap-3 tabular-nums">
                <span className="truncate text-fg-sub">
                  {row.scores.map((s) => (s === null ? "-" : `${s}`)).join(" → ")}
                </span>
                <span className="w-14 shrink-0 text-right text-[13px]">
                  {row.delta === null ? (
                    <span className="text-fg-sub">-</span>
                  ) : row.delta === 0 ? (
                    <span className="text-fg-sub">변화 없음</span>
                  ) : (
                    <span className={row.delta > 0 ? "text-rise" : "text-fall"}>
                      {row.delta > 0 ? "▲" : "▼"} {Math.abs(row.delta)}
                    </span>
                  )}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[12px] text-fg-sub">&quot;-&quot;는 그 회차에 점수가 계산되지 않은 유형이에요.</p>
      </section>
    </>
  );
}

/* ───────── 화면 ───────── */

function NotFound() {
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

/** 결과 리포트 (/report?id=..., SPEC 10장). 저장된 진단 기록만 읽어서 보여준다. */
export function ReportScreen() {
  const params = useSearchParams();
  const id = params.get("id");
  const hydrated = useHistoryStore((s) => s.hydrated);
  const diagnoses = useHistoryStore((s) => s.diagnoses);

  const built = useMemo((): { view: ReportView | null; failed: boolean } => {
    const record = id ? diagnoses.find((d) => d.id === id) : undefined;
    if (!record) return { view: null, failed: false };
    try {
      return { view: buildReportView(record, diagnoses), failed: false };
    } catch (error) {
      console.error(error);
      return { view: null, failed: true };
    }
  }, [id, diagnoses]);

  if (!hydrated) return <LoadingBlock className="px-5 pt-8" />;
  if (built.failed) {
    return (
      <ErrorState
        title="결과를 보여주지 못했어요"
        description="저장된 진단 기록을 읽는 중에 문제가 생겼어요."
        onRetry={() => window.location.reload()}
      />
    );
  }
  const view = built.view;
  if (!view) return <NotFound />;
  const tone = repTone(view);

  return (
    <>
      <RepresentativeBlock view={view} />
      <div className="pt-8">
        <RankingBlock view={view} />
      </div>
      <SectionGap />
      <BasicBlock view={view} tone={tone} />
      <HistoryBlock view={view} />
      <SectionGap />
      <PremiumSection premium={view.premium} unlocked={isPremiumUnlocked(view.id)} />
      <SectionGap />
      <section id="retake" aria-label="다시 도전하기" className="scroll-mt-4 px-5">
        <RetakeButton />
        <Link
          href="/"
          className="mt-3 flex min-h-14 w-full items-center justify-center rounded-card bg-surface-sub text-[17px] font-semibold text-fg"
        >
          홈으로
        </Link>
      </section>
      <div className="mx-5 mt-8 mb-6 flex gap-2 rounded-card border border-line px-4 py-3">
        <ShieldAlert aria-hidden size={16} className="mt-0.5 shrink-0 text-fg-sub" />
        <Disclaimer />
      </div>
    </>
  );
}
