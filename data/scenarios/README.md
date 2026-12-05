# data/scenarios/

시나리오 JSON (SPEC 15장). 로딩 시 Zod 스키마(`types/scenario.ts`)로 검증한다.

수량: 진단용 유형별 3개 이상(12개 이상), 챌린지용 7개, 훈련용 유형별 2개. 실존 기업·지수 이름 금지.

## 파일

| 접두사 | pool | 내용 |
| --- | --- | --- |
| `dx-<유형>-NN` | diagnosis | 유형별 3개, 같은 유형 안에서 패턴이 모두 다름 |
| `ch-NN` | challenge | 7개, 유형 섞음 |
| `tr-<유형>-NN` | training | 유형별 2개, 패턴 다름 |

- 파일 이름 = `scenarioId`
- 레버리지·인버스는 `underlying`(가상 지수)만 넣는다. 상품 가격은 엔진(`resolveScenario`)이 계산한다
- 뉴스는 판단 시점(turns[0..4])마다 1~2개, 마지막 시점(turns[5])은 비워 둔다

## 생성기

이 폴더의 JSON은 `scripts/gen-scenarios.ts`가 만든다(`npm run gen:scenarios`). 턴 수익률·뉴스 배치는 생성기의 `SPECS`에 있고, 다시 생성하면 JSON을 덮어쓰므로 수치는 생성기에서 고친다.

## 새 시나리오 추가

1. `scripts/gen-scenarios.ts`의 `SPECS`에 항목을 더하고 `npm run gen:scenarios` (또는 JSON 파일을 직접 이 폴더에 둔다)
2. `index.ts`에 import 한 줄과 `RAW_SCENARIOS` 항목을 더한다 (정적 export라 폴더를 런타임에 읽을 수 없다)
3. `npm run validate`와 `npm run test`를 돌린다. index.ts 누락은 둘 다 실패로 잡는다

## 검증 규칙 (`npm run validate`)

- 오류: 스키마, OHLC, 직전 종가 대비 변동폭(지수 ±25%, 배율 1 상품 ±30%), 신호-가격 불일치 턴 없음, 수량·패턴 중복, 노출 이름의 방향 암시 단어, 실존 이름
- 경고: 비교 경로(분석 엔진) 수익률의 90% 이상이 같은 부호, 여러 시나리오에 쓴 뉴스 문구가 항상 같은 방향으로 이어짐

## 조회 (`index.ts`)

`SCENARIOS`, `getScenarios({ pool, type })`, `getScenariosByPool`, `getScenariosByType`, `getScenarioById`.
