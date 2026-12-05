# features/trading/engine/

가상 매매 엔진 (SPEC 8장). React와 무관한 **순수 TypeScript 함수**만 둔다.
같은 입력에는 항상 같은 결과를 낸다(결정적). UI와 분석 엔진은 이 함수만 호출한다. `index.ts`에서 가져온다.

| 모듈 | 내용 |
| --- | --- |
| `resolve.ts` | `resolveScenario(scenario, seed)`: Zod 검증 → 시드 변형 → (레버리지·인버스) ±25% 제한·상품 가격 계산 → 원 단위 반올림한 확정 가격 경로 |
| `variation.ts` | 시드 변형: 종가 수익률 × f(0.8~1.2), OHLC 같은 비율, preHistory는 `turns[0]`에서 거꾸로 계산 |
| `leverage.ts` | `capIndexMoves`(지수 ±25% 제한), `deriveLeveragedSeries`(복리, 인버스 고가·저가 교환) |
| `order.ts` | `calcFee`, `calcBuyQty`, `quoteAction`, `getAvailableActions`, `applyAction` |
| `round.ts` | `createRoundState`, `advanceTurn`(다음 가격 공개), `settleRound`(자동 전량 매도) |
| `metrics.ts` | 총자산, 투자 비중, 평가손익, 수익률, MDD |
| `simulate.ts` | `simulatePath(resolved, actions)`: 행동 5개 → 라운드 전체 결과 (분석 엔진 재사용) |

라운드 단계: `DECIDE` →(applyAction)→ `REVEAL` →(advanceTurn)→ `DECIDE` … 5턴 후 `FINISHED` →(settleRound)→ `SETTLED`.
불가능한 행동·잘못된 단계·잘못된 가격은 `TradingError`(`code`로 구분)를 던진다.
