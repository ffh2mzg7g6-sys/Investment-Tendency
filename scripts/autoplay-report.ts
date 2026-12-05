/**
 * 개발용 자동 플레이: 같은 시나리오·시드에서 세 가지 방식으로 4라운드 20턴을 플레이하고
 * 결과 리포트 데이터(buildReportView)를 나란히 출력한다. `npm run autoplay [-- 시드]`
 *
 * - buyAndHold: 첫 턴 전액 매수 후 보유
 * - watchOnly: 20턴 모두 관망 → 대표 성향이 정해지지 않아야 한다
 * - mixed: 매수 50% → 관망 → 50% 매도 → 매수 100% → 전량 매도
 *
 * 실행할 수 없는 행동(살 현금·팔 수량 없음)은 관망으로 바꾼다. 같은 검사는 tests/report.test.ts에도 있다.
 */
import { buildReportView } from "@/features/report/reportModel";
import {
  acknowledgeGuide,
  buildDiagnosisRecord,
  computeScreen,
  createDiagnosisSession,
  moveToNextRound,
  planDiagnosisRounds,
  recordAction,
} from "@/features/trading/play/session";
import type { DiagnosisSession } from "@/types/session";
import type { Action } from "@/types/trading";
import { mulberry32 } from "@/utils/random";

const T = new Date().toISOString();
const seedBase = Number(process.argv[2] ?? 42);

const strategies: Record<string, (turn: number) => Action> = {
  buyAndHold: (turn) => (turn === 1 ? "BUY_100" : "HOLD"),
  watchOnly: () => "HOLD",
  mixed: (turn) => (["BUY_50", "HOLD", "SELL_50", "BUY_100", "SELL_ALL"] as const)[turn - 1]!,
};

function newSession(): DiagnosisSession {
  const rng = mulberry32(seedBase);
  const plans = planDiagnosisRounds({ random: rng, nextSeed: () => Math.floor(rng() * 0xffffffff) });
  return createDiagnosisSession({ sessionId: `autoplay-${seedBase}`, startedAt: T, plans });
}

function autoPlay(strategy: (turn: number) => Action): DiagnosisSession {
  let s = newSession();
  for (let r = 0; r < s.rounds.length; r += 1) {
    s = acknowledgeGuide(s);
    for (let turn = 1; turn <= 5; turn += 1) {
      const screen = computeScreen(s);
      if (screen.stage !== "DECIDE") throw new Error(`판단 단계가 아니에요: ${screen.stage}`);
      const wanted = strategy(turn);
      const ok = screen.play.buttons.find((b) => b.action === wanted)?.available;
      s = recordAction(s, ok ? wanted : "HOLD", turn, T)!;
    }
    if (r < s.rounds.length - 1) s = moveToNextRound(s)!;
  }
  return s;
}

const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;

console.log(`시나리오: ${newSession().rounds.map((r) => `${r.scenarioId}#${r.seed}`).join(", ")}\n`);

for (const [name, strategy] of Object.entries(strategies)) {
  const record = buildDiagnosisRecord(autoPlay(strategy), [], { id: name, completedAt: T });
  const view = buildReportView(record);
  const rep = view.representative;
  console.log(`■ ${name}`);
  console.log(
    `  대표 성향: ${rep.kind === "SELECTED" ? `${rep.types.map((t) => t.name).join(" · ")} ${rep.displayScore}점 (신뢰도 ${rep.confidence?.level ?? "-"})` : "미선정"}`,
  );
  if (rep.kind === "NONE") console.log(`  사유: ${rep.reason}`);
  console.log(`  순위: ${view.ranking.map((r) => `${r.tied ? "공동 " : ""}${r.rank}위 ${r.name} ${r.displayScore}점`).join(" / ") || "없음"}`);
  if (view.excluded.length > 0) {
    console.log(
      `  제외: ${view.excluded
        .map((e) => `${e.name}(${e.statusLabel}${e.watch ? `, 놓친 상승 ${pct(e.watch.missedRisePct)}, 피한 하락 ${pct(-e.watch.avoidedDropPct)}` : ""})`)
        .join(" / ")}`,
    );
  }
  console.log(`  라운드 수익률: ${view.basic.rounds.map((r) => pct(r.returnPct)).join(", ")}`);
  const t = view.basic.totals;
  console.log(
    `  매매 ${t.tradeCount}회 · 승률 ${t.winRate === null ? "측정 불가" : `${Math.round(t.winRate * 100)}%`} · 평균 MDD ${t.avgMddPct.toFixed(2)}% · 평균 비중 ${Math.round(t.avgWeight * 100)}%`,
  );
  console.log(`  강점: ${view.basic.strengths.join(" | ") || "-"}`);
  console.log(`  개선: ${view.basic.improvement ?? "-"}`);
  console.log(`  추천 훈련: ${view.premium.training?.reason ?? "-"}\n`);
}
