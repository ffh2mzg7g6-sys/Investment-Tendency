import { Badge } from "@/components/IconCircle";
import { Button } from "@/components/Button";
import { formatPct, formatPrice, formatQty, formatWon, toneClass } from "@/utils/format";
import { ChartSection } from "./ChartSection";
import { NewsList } from "./NewsList";
import type { RoundResultView, ScreenHeader } from "./session";

/**
 * 라운드 중간 결과 (SPEC 6장): 최종 자산, 수익률, 매매 횟수, 이 라운드의 가격 흐름 전체.
 * 유형 점수는 4라운드가 끝난 뒤에만 공개하므로 여기서는 보여주지 않는다.
 */
export function RoundResult({
  header,
  result,
  isLastRound,
  busy,
  onNext,
}: {
  header: ScreenHeader;
  result: RoundResultView;
  isLastRound: boolean;
  busy: boolean;
  onNext: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col px-5 pt-6 pb-6">
      <div className="flex items-center gap-2">
        <Badge tone="green">정산 완료</Badge>
        <span className="text-[13px] text-fg-sub">
          라운드 {header.round} · {header.exposedName}
        </span>
      </div>

      <p className="mt-5 text-[13px] text-fg-sub">최종 자산</p>
      <p className="text-[28px] leading-9 font-bold text-fg tabular-nums">{formatWon(result.finalEquity)}</p>
      <p className={`text-[17px] font-semibold tabular-nums ${toneClass(result.returnPct)}`}>
        {formatPct(result.returnPct)}
        <span className="ml-1.5 text-[13px] font-normal text-fg-sub">시작 {formatWon(result.initialCapital)}</span>
      </p>

      <dl className="mt-6 grid grid-cols-3 border-y border-line py-4 text-center">
        <div>
          <dt className="text-[12px] text-fg-sub">매매 횟수</dt>
          <dd className="mt-0.5 text-[16px] font-bold text-fg tabular-nums">{result.tradeCount}회</dd>
        </div>
        <div className="border-x border-line">
          <dt className="text-[12px] text-fg-sub">시작 가격</dt>
          <dd className="mt-0.5 text-[16px] font-bold text-fg tabular-nums">{formatPrice(result.startPrice)}</dd>
        </div>
        <div>
          <dt className="text-[12px] text-fg-sub">최종 가격</dt>
          <dd className={`mt-0.5 text-[16px] font-bold tabular-nums ${toneClass(result.periodChangePct)}`}>
            {formatPrice(result.endPrice)}
          </dd>
        </div>
      </dl>
      {result.liquidatedQty > 0 && (
        <p className="mt-3 text-[13px] leading-5 text-fg-sub">
          보유하던 {formatQty(result.liquidatedQty)}는 최종 가격으로 자동 매도했어요.
        </p>
      )}

      <div className="mt-8">
        <h2 className="mb-3 text-[17px] font-semibold text-fg">이번 라운드 가격 흐름</h2>
        <ChartSection product={result.product} chart={result.chart} height={200} />
        <p className="mt-2 text-[13px] text-fg-sub">
          라운드 동안 가격은 {formatPct(result.periodChangePct)} 움직였어요.
        </p>
      </div>

      {result.finalNews.length > 0 && (
        <div className="mt-8">
          <NewsList title="라운드가 끝난 뒤 소식" news={result.finalNews} />
        </div>
      )}

      <p className="mt-8 text-[13px] leading-5 break-keep text-fg-sub">
        {isLastRound
          ? "모든 라운드가 끝났어요. 4라운드 기록을 바탕으로 투자 강점을 분석해요."
          : "유형별 강점 점수는 4라운드를 모두 마친 뒤에 공개돼요."}
      </p>
      <div className="mt-auto pt-6">
        <Button block onClick={onNext} disabled={busy}>
          {isLastRound ? "결과 보기" : "다음 라운드"}
        </Button>
      </div>
    </div>
  );
}
