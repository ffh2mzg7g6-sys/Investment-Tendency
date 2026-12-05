# features/assessment/

투자 성향 분석 엔진 (SPEC 9장, PLAN 6장). React와 무관한 순수 함수이며, 매매 계산은 모두 매매 엔진(`features/trading/engine`)을 그대로 호출한다. `index.ts`에서 가져온다.

| 모듈 | 내용 |
| --- | --- |
| `paths.ts` | `enumeratePaths(resolved)`: `getAvailableActions`·`applyAction`·`advanceTurn`으로 5턴 × 5행동을 DFS 탐색(불가 행동은 가지치기, 같은 부모에서 체결 결과가 같은 행동은 하나로 병합) → 남은 경로마다 `simulatePath`. 키 `scenarioId@version#seed`로 LRU 16개 메모이즈 |
| `scores.ts` | 중간 순위 백분위, R(수익률), K(평균 비중 ±0.2, 30개 미만이면 ±0.3 안에서 MDD 낮을수록), T(`Σ (w_t − 0.5) × sign(r_t)`), 강점 점수(`config/assessment.ts` 가중치) |
| `judge.ts` | 판정(WATCH·INSUFFICIENT·SCORED), 공동 순위, 대표 성향(SCORED 2개 미만이면 없음), 신뢰도(이전 결과 배열로 누적 상향), 누적 평균 |
| `metrics.ts` | 보조 지표(승률·매매 횟수·보유 턴·평균 비중·하락 턴 비중·매수↔매도 반복·수수료), 관망 전략 분석(놓친 상승폭·피한 하락폭) |
| `analyze.ts` | `analyzeRound(input)`, `analyzeAssessment(rounds, priors)` |
| `insights.ts` | `generateInsights(result)`: `data/copy/templates.ts`에서 근거 수치가 있는 문장만 고른다 |

- 점수는 실수로 저장하고 표시할 때만 반올림한다. 순위·신뢰도는 반올림한 정수 점수로 판단한다 (PLAN D-5).
- WATCH·INSUFFICIENT 라운드는 `scores`가 `null`이고 순위에서 제외된다.
- 결제·광고 여부는 입력에 없으므로 점수에 영향을 줄 수 없다.
