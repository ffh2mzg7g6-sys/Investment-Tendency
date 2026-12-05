"use client";

import Link from "next/link";
import { ChevronRight, Lock } from "lucide-react";
import { IconCircle } from "@/components/IconCircle";
import { TIMING_NOTE, PREMIUM_LOCKED_TEXT } from "@/data/copy/report";
import { formatPct, formatSignedWon } from "@/utils/format";
import type { PremiumView } from "./reportModel";
import { TradeReplay } from "./TradeReplay";

export const PREMIUM_SECTION_TITLES = [
  "턴별 매매 복기",
  "손실이 발생한 구간",
  "최대 손실 노출 시점",
  "매수·매도 타이밍 분석",
  "반복적으로 나타난 매매 행동",
  "유형별 세부 점수 (R·K·T)",
  "강점·약점 분석",
  "맞춤 훈련 추천",
] as const;

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-5 first:border-t-0 first:pt-0">
      <h3 className="text-[15px] font-semibold text-fg">{title}</h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Sentences({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <p className="text-[14px] leading-6 text-fg-sub">{empty}</p>;
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((t) => (
        <li key={t} className="text-[14px] leading-6 break-keep text-fg">
          {t}
        </li>
      ))}
    </ul>
  );
}

function ScoreCell({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div>
      <dt className="text-[12px] text-fg-sub">{label}</dt>
      <dd className="text-[15px] font-semibold text-fg tabular-nums">{Math.round(value)}점</dd>
      {note && <dd className="mt-0.5 text-[11px] leading-4 break-keep text-fg-sub">{note}</dd>}
    </div>
  );
}

function PremiumContent({ premium }: { premium: PremiumView }) {
  const [replayTitle, lossTitle, maxLossTitle, timingTitle, habitTitle, scoreTitle, swTitle, trainingTitle] =
    PREMIUM_SECTION_TITLES;
  return (
    <div className="flex flex-col gap-5">
      <Block title={replayTitle}>
        <TradeReplay replays={premium.replays} />
      </Block>

      <Block title={lossTitle}>
        {premium.lossSegments.length === 0 ? (
          <p className="text-[14px] text-fg-sub">판단 뒤 자산이 줄어든 구간이 없었어요.</p>
        ) : (
          <ul className="divide-y divide-line">
            {premium.lossSegments.map((s) => (
              <li key={`${s.round}-${s.fromTurn}`} className="flex items-center justify-between py-2 text-[14px]">
                <span className="text-fg">
                  {s.name} · {s.fromTurn === s.toTurn ? `${s.fromTurn}턴` : `${s.fromTurn}~${s.toTurn}턴`}
                </span>
                <span className="text-fall tabular-nums">
                  {formatSignedWon(s.lossWon)} ({formatPct(s.lossPct)})
                </span>
              </li>
            ))}
          </ul>
        )}
      </Block>

      <Block title={maxLossTitle}>
        <p className="text-[14px] leading-6 break-keep text-fg">
          {premium.maxLoss ? premium.maxLoss.text : "판단 뒤 자산이 줄어든 시점이 없었어요."}
        </p>
      </Block>

      <Block title={timingTitle}>
        <Sentences items={premium.timing.sentences} empty="매수·매도 기록이 없어 타이밍을 분석하지 않았어요." />
        {premium.timing.items.length > 0 && (
          <ul className="mt-2 divide-y divide-line">
            {premium.timing.items.map((i) => (
              <li key={`${i.round}-${i.turn}`} className="flex items-center justify-between gap-2 py-2 text-[13px]">
                <span className="min-w-0 truncate text-fg">
                  <span className={i.side === "buy" ? "text-rise" : "text-fall"}>{i.actionLabel}</span> · {i.name}{" "}
                  {i.turn}턴
                </span>
                <span className="shrink-0 text-fg-sub tabular-nums">
                  다음 턴 {formatPct(i.nextChangePct)} · 끝까지 {formatPct(i.toEndChangePct)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[12px] leading-5 break-keep text-fg-sub">{TIMING_NOTE}</p>
      </Block>

      <Block title={habitTitle}>
        <dl className="grid grid-cols-5 gap-1 text-center">
          {premium.habits.actionCounts.map((c) => (
            <div key={c.action} className="rounded-[12px] bg-surface-sub px-1 py-2">
              <dt className="text-[11px] leading-4 break-keep text-fg-sub">{c.label}</dt>
              <dd className="mt-0.5 text-[15px] font-semibold text-fg tabular-nums">{c.count}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3">
          <Sentences items={premium.habits.sentences} empty="반복해서 나타난 행동이 뚜렷하지 않았어요." />
        </div>
      </Block>

      <Block title={scoreTitle}>
        <ul className="flex flex-col gap-4">
          {premium.detailScores.map((d) => (
            <li key={d.typeCode}>
              <p className="text-[14px] font-semibold text-fg">
                {d.name}
                {d.scores && (
                  <span className="ml-2 text-[13px] font-normal text-fg-sub">
                    이번 시뮬레이션 강점 점수 {Math.round(d.scores.strength)}점
                  </span>
                )}
              </p>
              {d.scores ? (
                <dl className="mt-1.5 grid grid-cols-3 gap-2">
                  <ScoreCell label="수익 성과 R" value={d.scores.r} />
                  <ScoreCell label="위험 관리 K" value={d.scores.k} />
                  <ScoreCell label="매매 타이밍 T" value={d.scores.t} note="사후 가격 흐름에 대한 대응 결과" />
                </dl>
              ) : (
                <p className="mt-1 text-[13px] text-fg-sub">{d.statusLabel}이라 점수를 계산하지 않았어요.</p>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[12px] leading-5 break-keep text-fg-sub">
          R은 가능한 모든 매매 경로 대비 수익률, K는 비슷한 비중의 경로 대비 최대 낙폭, T는 오른 턴에 많이·내린 턴에 적게
          들고 있었던 정도를 백분위로 나타내요. T는 {TIMING_NOTE}
        </p>
      </Block>

      <Block title={swTitle}>
        <p className="text-[13px] font-semibold text-fg">강점</p>
        <div className="mt-1">
          <Sentences items={premium.strengths} empty="근거가 되는 기록이 부족해 강점 문장을 만들지 않았어요." />
        </div>
        <p className="mt-3 text-[13px] font-semibold text-fg">약점</p>
        <div className="mt-1">
          <Sentences items={premium.weaknesses} empty="근거가 되는 기록이 부족해 약점 문장을 만들지 않았어요." />
        </div>
      </Block>

      <Block title={trainingTitle}>
        {premium.training ? (
          <>
            <p className="text-[14px] leading-6 break-keep text-fg">{premium.training.reason}</p>
            <Link
              href="/training"
              className="mt-2 inline-flex min-h-touch items-center text-[14px] font-semibold text-primary"
            >
              {premium.training.trainingName} 보러 가기
              <ChevronRight aria-hidden size={16} />
            </Link>
          </>
        ) : (
          <p className="text-[14px] text-fg-sub">추천할 훈련을 정할 기록이 부족해요.</p>
        )}
      </Block>
    </div>
  );
}

/**
 * 프리미엄 상세 분석 (SPEC 10장). 내용은 모두 실제 기록에서 계산한다.
 * 잠금 상태에서는 제목과 흐린 미리보기만 보여주고, 미리보기는 조작·낭독되지 않게 막는다.
 */
export function PremiumSection({ premium, unlocked }: { premium: PremiumView; unlocked: boolean }) {
  return (
    <section aria-labelledby="premium-title" className="px-5">
      <div className="flex items-center gap-2">
        <h2 id="premium-title" className="text-[17px] font-semibold text-fg">
          상세 분석
        </h2>
        {!unlocked && <Lock aria-label="잠김" size={16} className="text-purple" />}
      </div>

      {unlocked ? (
        <div className="mt-4">
          <PremiumContent premium={premium} />
        </div>
      ) : (
        <div className="mt-3 overflow-hidden rounded-card-lg bg-purple-lock">
          <ul className="flex flex-wrap gap-1.5 px-4 pt-4">
            {PREMIUM_SECTION_TITLES.map((t) => (
              <li key={t} className="rounded-md bg-surface px-2 py-0.5 text-[12px] font-medium text-fg">
                {t}
              </li>
            ))}
          </ul>
          <div className="relative mt-4 max-h-[340px] overflow-hidden">
            <div inert aria-hidden className="pointer-events-none mx-4 rounded-card bg-surface p-4 blur-[4px] select-none">
              <PremiumContent premium={premium} />
            </div>
            <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 bg-purple-lock px-4 py-4">
              <IconCircle icon={Lock} tone="purple" size={36} />
              <p className="text-[14px] leading-5 break-keep text-fg">{PREMIUM_LOCKED_TEXT}</p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
