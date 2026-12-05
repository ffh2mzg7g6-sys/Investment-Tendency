# 구현 계획서 (PLAN)

- 기준 문서: `docs/SPEC.md` (SPEC v2, 2026-12-05)
- 작성일: 2026-12-05
- 이 문서는 SPEC을 어떻게 구현할지 정리한다. 요구사항 자체는 SPEC이 기준이며, SPEC과 이 문서가 다르면 SPEC을 따른다.
- 모호하거나 충돌하는 부분은 [11. 질문 목록](#11-질문-목록)에 남겼고, 모든 질문의 답은 [12. 결정 사항](#12-결정-사항)에 정리했다(2026-12-05). 본문 설계는 결정 사항에 맞춰 고쳤다. SPEC 본문과 다른 점은 SPEC 21장 변경 이력(v2.1)에 기록했다.

---

## 1. 전체 아키텍처

### 1.1 실행 환경

| 항목 | 결정 | 근거 |
| --- | --- | --- |
| 빌드 | Next.js 16 App Router, `output: 'export'`, `trailingSlash: true` | SPEC 14장. 정적 파일 폴더를 앱인토스 WebView에 올린다 |
| 금지 | SSR, API Routes, 서버 액션, `next/image` 최적화, 미들웨어, 동적 경로 | SPEC 14장. 상세 화면은 `/report?id=...`처럼 쿼리 파라미터로 연다 |
| 렌더링 | 모든 페이지는 정적 HTML 셸 + 클라이언트 컴포넌트. 데이터는 클라이언트에서 읽는다 | 서버가 없다 |
| 언어 | TypeScript 6.0 (strict, `noUncheckedIndexedAccess`) | typescript-eslint·eslint-config-next가 6.1 미만만 지원한다 |
| 스타일 | Tailwind CSS v4 (`@theme`에 토큰 등록), Pretendard Variable (dynamic subset) | SPEC 3장 |
| 상태 | Zustand 5. persist 미들웨어 없이 `services/storage`를 직접 호출 | SPEC 14장 |
| 차트 | lightweight-charts 5. 라이선스 출처 표기(기본 attribution 로고)를 끄지 않는다 | SPEC 14장 |
| 검증 | Zod 4. 시나리오 JSON과 저장 데이터 모두 검증 | SPEC 14·15장 |
| 테스트 | Vitest 5 (node 환경) | SPEC 14장 |
| 린트 | ESLint 9 + eslint-config-next (flat config) | eslint-plugin-react가 ESLint 10을 아직 지원하지 않는다 |

### 1.2 계층 구조

```text
┌──────────────────────────────────────────────────────────┐
│ app/ (라우트·화면 조립)   components/ (공통 UI)           │  ← React. 금액·점수 계산 금지
├──────────────────────────────────────────────────────────┤
│ features/*/ UI (play, report, training, league)          │
│ hooks/   stores/ (Zustand: 공개된 데이터와 진행 상태만)   │
├──────────────────────────────────────────────────────────┤
│ features/trading/engine   features/assessment            │  ← 순수 TS. React·브라우저 API 의존 없음
│ (매매·가격 변환·시드 변형)  (경로·점수·신뢰도·설명)        │
├──────────────────────────────────────────────────────────┤
│ data/ (시나리오·유형·문구·mock JSON) + Zod 스키마         │
│ services/ (storage, ads, payments, analytics, share, stats) ← 인터페이스 + MVP 구현체
│ config/ (theme, trading, assessment, monetization, navigation)
└──────────────────────────────────────────────────────────┘
```

의존 방향은 위에서 아래로만 흐른다. 엔진과 분석은 `config`와 `types`만 import한다. 그래서 Vitest에서 브라우저 없이 전부 검증할 수 있다.

### 1.3 미래 데이터 차단 (SPEC 7장, 20장)

- 시나리오 원본은 `features/trading/engine/scenarioRuntime`(가칭)이 메모리에 들고 있다. 이 객체는 Zustand store 밖의 모듈 내부 변수다.
- store에 들어가는 값은 `revealPoints(runtime, upToTurn)`가 돌려준 **공개된 봉과 뉴스만**이다. 매 턴 공개 범위를 1칸씩 넓힌다.
- 라운드 중간 결과 화면에서만 해당 라운드 전체 가격 흐름을 공개한다.
- 한계: 정적 앱이므로 시나리오 JSON은 번들에 들어 있다. 개발자 도구로 볼 수 있는 것은 막을 수 없다. 서버 점수 검증은 Phase 4 범위다.

### 1.4 외부 의존 교체 지점

| 인터페이스 | MVP 구현 | Phase 4 교체 대상 |
| --- | --- | --- |
| `StorageService` (`get/set/remove`, 키별 Zod 스키마·`schemaVersion`·마이그레이션) | localStorage | 토스 저장소 SDK, Supabase |
| `AdsService.showRewarded()` | 모의 시트 → resolve | 앱인토스 광고 SDK |
| `PaymentsService.purchase(productId)` | 모의 시트 → resolve | 토스 인앱결제 |
| `AnalyticsService.track(name, props)` | localStorage 최근 1,000건 | 분석 도구 |
| `ShareService` | canvas PNG, clipboard, `navigator.share` | 앱인토스 공유 |
| `StatsService` | `data/mock/stats.json` | 통계 API |
| `LeagueService` | `data/mock/league.json` | 서버 랭킹 |

---

## 2. 페이지·컴포넌트 구조

### 2.1 라우트

| 경로 | 화면 | 네비 | 단계 |
| --- | --- | --- | --- |
| `/` | 홈 | 표시 | STEP 0 빈 화면 → STEP 4 |
| `/test` | 테스트 탭: 온보딩(최초 1회, 다시 보기), 시작·이어하기, 재진단 잠금 | 표시 | STEP 0 → STEP 4 |
| `/play?mode=diagnosis\|challenge\|training&...` | 플레이 (상품 안내 카드, 턴 진행, 라운드 중간 결과) | **숨김** | STEP 4 |
| `/report?id=<diagnosisId>` | 결과 리포트 | 표시 | STEP 5 |
| `/training` | 훈련소: 유형별 훈련, 약점 훈련, 오늘의 챌린지 진입, 투자 성향 통계 | 표시 | STEP 0 → STEP 6 |
| `/league` | 리그 탭, 내 점수 카드, 예시 랭킹, 광고 슬롯 | 표시 | STEP 0 → STEP 7 |

플레이 화면은 한 라우트에서 모드만 바꿔 진단·챌린지·훈련을 모두 처리한다. 챌린지 진입은 홈 카드에서만 한다(SPEC 5장, D-17). 코드는 `features/training`에 둔다.

### 2.2 컴포넌트

| 위치 | 컴포넌트 |
| --- | --- |
| `components/` | `AppShell`, `BottomNav`, `Disclaimer`, `PageHeader` (STEP 0 완료) / `Button`(variant: primary·buy·sell·hold·secondary), `Sheet`(바텀 시트), `ProgressBar`, `EmptyState`, `Badge`, `IconCircle`(연한 원 + 진한 아이콘), `Toast`, `Skeleton`, `ErrorState` |
| `features/trading/play/` | `PlayHeader`(라운드 n/4·턴 n/5·진행률·나가기), `AssetSummary`(총자산·수익률 + 접힘 상세), `PriceChart`(캔들+거래량+마커, 상품/기초지수 토글), `NewsList`, `TradeButtons`(5개, 비활성 사유, 중복 체결 잠금), `ProductGuideCard`(R2·R3 시작 전), `RoundResult`, `OnboardingCarousel`, `ExitConfirmSheet` |
| `features/report/` | `RepresentativeCard`, `StrengthRanking`(가로 바 + 제외 유형), `BasicAnalysis`, `PremiumSection`(잠금·흐린 미리보기), `UnlockSheet`, `TradeReplay`, `ShareCard`(canvas), `RetakeButton` |
| `features/training/` | `TrainingList`, `WeaknessRecommendation`, `DailyChallengeCard`, `StatsPanel`("예시 통계" 배지), `TrainingResult` |
| `features/league/` | `LeagueTabs`, `MyScoreCard`("정식 출시 후 공개"), `RankingList`("예시 랭킹"), `MedalBadge`, `AdSlot`("광고" 표기) |
| 홈 (`app/page.tsx` 조립) | `HomeHero`, `RepresentativeSummary`(진단 전·후·미선정 3상태), `MainCta`, `DailyChallengeCard`, `BriefingCard`("가상 시장 브리핑"), `GrowthHistory` |

### 2.3 스토어 (`stores/`)

| 스토어 | 담는 것 | 저장 키 |
| --- | --- | --- |
| `useUserStore` | 닉네임, 온보딩 완료 여부 | `user` |
| `usePlayStore` | 진행 중인 세션(모드, 라운드 계획: 시나리오 ID·버전·시드 × 4, 현재 라운드·턴, 공개된 봉·뉴스, 현재 포트폴리오, 체결 잠금 플래그) | `activeSession` |
| `useHistoryStore` | 매매 내역, 진단 결과, 유형별 누적 평균, 챌린지·훈련 기록 | `trades`, `diagnoses`, `typeStats`, `challenges`, `trainings` |
| `useEntitlementStore` | 모의 프리미엄 잠금 해제(진단 ID별), 진단 시작 횟수, 재진단 이용권, 약점 훈련 무료 사용일(KST) | `entitlements` |

모든 스토어 액션은 엔진 함수를 호출한 뒤, 결과를 `services/storage`에 저장하고 상태를 바꾼다.

---

## 3. 화면 이동 흐름

```text
홈 ──[테스트 시작 / 이어서 테스트하기]──▶ /test
/test ── 최초 1회 ──▶ 온보딩(≤3장, 건너뛰기) ──▶ 시작
       └─ 2회차 이상 진단 ─▶ 재진단 잠금 시트(모의 광고 / 모의 500원) ─▶ 시작   (freeRetakes 반영, "시작" 시점에 차감, D-7)
시작: 4라운드 시나리오 ID·버전·시드 확정·저장 ──▶ /play?mode=diagnosis
/play R1: 턴1~5 ──▶ 라운드 중간 결과 ──[다음 라운드]──▶
      R2: 상품 안내 카드 ──▶ 턴1~5 ──▶ 중간 결과 ──▶
      R3: 상품 안내 카드 ──▶ 턴1~5 ──▶ 중간 결과 ──▶
      R4: 턴1~5 ──▶ 중간 결과 ──[결과 보기]──▶ 분석 실행·진단 저장 ──▶ /report?id=...
/play 나가기 ──▶ "진행 상태는 자동 저장돼요" 시트 ──▶ 직전 탭(기본 /test). 홈 CTA가 "이어서 테스트하기 (라운드 n · 턴 n)"로 바뀜
/report ── 상세 분석 열기 ──▶ 잠금 해제 시트(모의) ──▶ 프리미엄 섹션 펼침
        ── 다시 도전하기 ──▶ /test (재진단 규칙 적용, 새 시나리오·시드)
        ── 공유 ──▶ PNG 저장 / 텍스트 복사 / Web Share
홈 ── 오늘의 챌린지 ──▶ /play?mode=challenge ──▶ 챌린지 결과 ──▶ 홈
/training ── 유형별 기본 훈련(무료·무제한) ──▶ /play?mode=training&type=... ──▶ 훈련 결과(R·K·T + 피드백) ──▶ /training
          ── 추천 약점 훈련 ── 오늘 첫 회: 무료 / 그 이후: 모의 광고 시트 ──▶ /play?mode=training&type=...&weak=1
          ── 고급 시나리오 ──▶ 잠금 카드만 표시 (MVP 기능 없음)
홈 ── 결과 리포트 다시 보기 / 성장 기록 항목 ──▶ /report?id=...
```

- 새로고침·재접속: `/play`에 들어오면 `activeSession`을 읽는다. 저장된 시나리오 ID·버전·시드로 같은 가격 경로를 다시 만들고, 마지막 체결 다음 턴부터 이어간다.
- 테스트 중 다른 탭: 플레이 화면에서는 네비가 숨겨지므로 나가기 버튼으로만 이동한다. 세션은 저장되어 유지된다.
- 진행 중인 진단이 있는데 챌린지·훈련을 시작하는 경우: 세션을 모드별로 따로 저장한다. 그래서 진단 진행이 사라지지 않는다(D-18).

---

## 4. 시나리오 데이터 구조

### 4.1 Zod 스키마 초안 (`types/scenario.ts`)

```ts
const Candle = z.object({ open: z.number().positive(), high: z.number().positive(),
  low: z.number().positive(), close: z.number().positive(), volume: z.number().int().nonnegative() })
  .refine(c => c.high >= Math.max(c.open, c.close) && c.low <= Math.min(c.open, c.close));

const NewsItem = z.object({ id: z.string(), text: z.string().min(1),
  signal: z.enum(["positive", "negative", "uncertain"]) });

const TurnPoint = Candle.and(z.object({ news: z.array(NewsItem).max(2) }));

const PriceSeries = z.object({ preHistory: z.array(Candle).length(20),
  turns: z.array(TurnPoint).length(6) });

const Scenario = z.object({
  scenarioId: z.string(), scenarioVersion: z.number().int().positive(),
  scenarioType: z.enum(["stock", "leverage", "inverse", "volatility"]),
  pool: z.enum(["diagnosis", "challenge", "training"]),
  title: z.string(), description: z.string(), difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  pattern: z.enum(["up", "down", "sideways", "reversal", "spike"]),   // 상승/하락/횡보/반전/급등락
  assetName: z.string(), productType: z.string(),
  leverageMultiplier: z.union([z.literal(1), z.literal(2), z.literal(-1)]),
  initialCapital: z.number().int().positive().optional(),
  feeRate: z.number().min(0).max(0.01).optional(),
  preHistory: z.array(Candle).length(20).optional(),   // 배율 1일 때 필수 (superRefine)
  turns: z.array(TurnPoint).length(6).optional(),       // 배율 1일 때 필수, 레버리지·인버스는 생략, 뉴스는 underlying.turns[].news에 둔다(D-15)
  underlying: PriceSeries.optional(),                   // 배율 2·-1일 때 필수
  variation: z.object({ min: z.number().default(0.8), max: z.number().default(1.2) }).default({}),
  benchmarkData: z.unknown().optional(),                // MVP에서는 만들지도 읽지도 않는다 (D-1)
}).superRefine(/* 배율 ↔ underlying 필수 여부, 뉴스 1~2개 (t=0..4), 신호-가격 불일치 턴 ≥ 1 */);
```

- `pattern`의 내부 값 이름(영문)은 제안이다. SPEC은 한글 이름만 정했다.
- 뉴스는 판단 시점 `turns[0..4]`에 1~2개 둔다. `turns[5]`(최종 가격)에는 뉴스를 0~2개 허용하고, 라운드 중간 결과 화면에서만 보여준다(D-14).

### 4.2 라운드 설정 (`config/rounds.ts`, STEP 3)

```ts
type Product = { productType: string; leverageMultiplier: 1 | 2 | -1 };
type RoundConfig = { round: 1|2|3|4; typeCode: "TYPE_01"|...; exposedName: string;
  scenarioType: Scenario["scenarioType"]; products: Product[]; showProductGuide: boolean };
```

MVP는 `products.length === 1`이다. 나중에 여러 상품 중 고르는 테스트를 추가할 수 있게 배열로 둔다(SPEC 6장).

### 4.3 투자 유형 데이터 (`data/types/types.json`)

`{ code, name, nameEn, category, ability, color: "blue"|"orange"|"green"|"purple", icon: "TrendingUp"|..., round, description }`. 아이콘은 이름 문자열로 저장하고, UI의 매핑 테이블에서 lucide 컴포넌트로 바꾼다. 유형을 추가할 때는 데이터만 늘린다.

### 4.4 시드 변형 (`engine/variation.ts`)

1. 시드: 진단·훈련은 시작 시 `seed = uint32`(crypto.getRandomValues)를 정해 저장한다. **챌린지는 KST 날짜(`YYYYMMDD` 정수)를 시드로 쓴다**(D-3). 같은 날에는 모두 같은 가격 경로가 된다.
2. `rng = mulberry32(seed ^ hash(scenarioId))`.
3. **턴 구간**: t = 1..5마다 `f_t = min + rng() × (max − min)`. 기준 가격(배율 1은 상품, 배율 2·-1은 기초지수)의 종가 수익률 `r_t`를 `r_t × f_t`로 바꾼다(방향 유지). 그 턴의 시가·고가·저가는 직전 변형 종가를 기준으로 같은 비율로 늘이거나 줄인다. 거래량은 그대로 둔다.
4. **preHistory**: 같은 방식으로 봉마다 `f`를 뽑아 변동폭을 변형한다. 시작 시점 `turns[0]`에 이어지도록 `turns[0]`에서 과거 방향으로 거슬러 계산한다. `turns[0]`은 변형하지 않는다(D-3, D-23).
5. **뉴스 문구는 변형하지 않는다**(D-3).
6. 레버리지·인버스는 변형된 기초지수에서 ±25% 제한을 적용한 뒤 상품 가격을 계산한다(8장 순서, D-10).
7. 결과 가격 경로는 `(scenarioId, version, seed)`에 대해 결정적이다. 플레이 기록에는 이 경로 자체를 함께 저장한다(SPEC 8장 "결과를 플레이 기록에 고정 저장").

### 4.5 필요한 시나리오 수 (STEP 3)

| 풀 | stock | leverage | inverse | volatility | 합계 |
| --- | --- | --- | --- | --- | --- |
| diagnosis | ≥3 | ≥3 | ≥3 | ≥3 | ≥12 |
| challenge | | | | | 7 (4유형을 2·2·2·1로 고르게 섞는다. 1개인 유형은 STEP 3에서 정한다, D-16) |
| training | 2 | 2 | 2 | 2 | 8 |

유형마다 패턴 5종(상승·하락·횡보·반전·급등락)이 섞이게 하고, 테스트로 분포를 검사한다.

---

## 5. 매매 엔진 설계 (`features/trading/engine`)

### 5.1 시점 모델

```text
preHistory[0..19]  |  p0  p1  p2  p3  p4  p5      (p_i = turns[i])
                      ↑판단1 ↑판단2 ...  ↑판단5  ↑최종 가격, 자동 청산
판단 t(1..5): 가격 close(p_{t-1})에 체결 → p_t 공개 → E_t 계산
```

- `r_t = close(p_t) / close(p_{t-1}) − 1` (상품 가격 기준)
- `w_t` = 판단 t 체결 직후 투자 비중 = `close(p_{t-1}) × qty ÷ (cash + close(p_{t-1}) × qty)`
- `E_t` = 판단 t 체결 후 `cash + close(p_t) × qty`. `E_5`는 자동 청산 후 현금이다.

### 5.2 타입

```ts
type Action = "BUY_50" | "BUY_100" | "HOLD" | "SELL_50" | "SELL_ALL";
type Portfolio = { cash: number; qty: number; avgPrice: number };      // 모두 정수 원·주 (avgPrice는 실수 허용)
type Fill = { action: Action; qty: number; price: number; amount: number; fee: number };
type TradeRecord = { /* SPEC 8장 "저장할 매매 데이터" 전 필드 */ };
```

### 5.3 함수 (모두 순수 함수, 입력을 바꾸지 않는다)

| 함수 | 규칙 |
| --- | --- |
| `calcFee(amount, feeRate)` | `Math.floor(amount × feeRate)` |
| `maxBuyQty(budget, price, feeRate, cash)` | `qty = floor(budget / (price × (1+feeRate)))`, 이후 `qty × price + fee > budget`이면 1씩 감소. 매수 100%는 `budget = cash`이므로 SPEC과 같다(D-9) |
| `quoteOrder(portfolio, action, price, cfg)` | 체결 전 미리보기: 수량, 주문·매도 금액, 수수료, 가능 여부·불가 사유(`NO_CASH`, `NO_HOLDING`, `LESS_THAN_2`) |
| `executeOrder(portfolio, action, price, cfg)` | 체결. 불가능한 행동이면 오류 결과를 돌려준다(예외 아님). 매수: `cash -= qty×price+fee`. 매도: `cash += qty×price−fee` |
| 평균 단가 | 매수: `(avg×q0 + price×q) / (q0+q)` (수수료 제외). 일부 매도: 유지. 전량 매도: 0 |
| `liquidate(portfolio, finalPrice, cfg)` | 보유 수량 전량 매도(수수료 포함) |
| `valuation(portfolio, price)` | 총자산, 평가손익, 투자 비중 (평가 시 수수료 미반영) |
| `returnPct(final, initial)` | `(final − initial) / initial × 100` |
| `maxDrawdown(equity[])` | `max_t (peak_t − E_t) / peak_t`, 0 이상 |
| `simulateRound(series, actions[], cfg)` | 5개 행동을 순서대로 적용하고 자동 청산. 턴별 레코드, `E_0..E_5`, `w_1..w_5`, `r_1..r_5`, 매수 체결 수를 반환. **UI와 분석 엔진이 같은 함수를 쓴다** |
| `deriveLeveragedSeries(underlying, L, cfg)` | 아래 5.4 |

### 5.4 레버리지·인버스 가격

- 기초지수 종가 수익률 `r_t`를 `±maxIndexMovePerTurn`(0.25)으로 제한한다. 제한하면 지수 종가를 다시 계산한다.
- 상품 종가 `P_t = P_{t-1} × (1 + L × r_t)`. 복리로 누적한다.
- 상품 시가·고가·저가는 `P_{t-1} × (1 + L × (지수X_t / 지수Close_{t-1} − 1))`로 만든다. 인버스(L<0)는 고가와 저가를 맞바꾼다.
- 상품 가격은 **반올림 없이 복리로 누적**한다. **각 턴의 체결 가격만 원 단위로 반올림**한다(D-2). 화면에 보이는 현재가와 차트 OHLC도 반올림 값을 쓴다. 그래야 보이는 가격과 체결 가격이 같다(D-24).
- 상품 시작 가격은 **10,000원**이다(D-2). preHistory 첫 봉 종가 `P_(-20)` = 10,000원에서 시작해 preHistory 20봉과 턴 6시점에 같은 방식을 적용한다. STEP 1에서 `config/trading.ts`에 `leveragedProductBasePrice: 10_000`을 추가한다. 시나리오 JSON에 필드는 추가하지 않는다.
- 거래량은 기초지수 거래량을 그대로 쓴다(D-2).
- 매매 엔진에 들어가는 `price`는 반올림한 정수 원이다. 그래서 8장 체결 규칙(정수 수량·원 단위 수수료)이 그대로 적용된다. `r_t`(분석용 상품 가격 변화율)도 체결 가격 기준으로 계산한다.

### 5.5 불변식 (테스트로 강제)

`cash ≥ 0`, `qty ≥ 0` 정수, `qty × price + fee ≤ cash`(매수 시), 같은 입력이면 같은 출력, 50% 매도는 `qty ≥ 2`일 때만, 체결가 = 해당 턴 현재 종가.

---

## 6. 분석 엔진 설계 (`features/assessment`)

### 6.1 비교 경로 (`paths.ts`)

1. 5개 행동 × 5턴을 DFS로 탐색한다(최대 3,125). 각 단계에서 `executeOrder`가 불가를 돌려주면 그 가지를 잘라낸다.
2. 경로 키 = 턴별 `(qty, cash)` 나열 문자열. 같은 키는 하나로 합친다.
3. 각 고유 경로의 `returnPct`, `mdd`, `avgWeight = mean(w_1..w_5)`, `T_raw`를 계산한다.
4. 메모이즈 키: 시드 변형으로 가격이 달라지므로 `scenarioId@version#seed`를 쓴다. 보관은 모듈 내 LRU(예: 16개)로 하고, **실행 중 메모이즈만** 한다. 빌드 캐시(`benchmarkData`)는 MVP에서 만들지 않는다(D-1).

### 6.2 점수 (`scores.ts`)

- 중간 순위 백분위: `pct(x, values, higherIsBetter) = 100 × (나쁜 쪽 개수 + 0.5 × 같은 개수) / N`. 실수 비교는 `|a−b| < 1e-9`이면 같다고 본다.
- **R**: 사용자 수익률의 백분위(전체 N개 경로).
- **K**: `|avgWeight_path − avgWeight_user| ≤ 0.2`인 경로 집합. 30개 미만이면 0.3으로 넓힌다. 그 안에서 MDD가 낮을수록 높은 백분위. 0.3으로도 30개 미만이면 그 안의 경로로 그대로 계산한다(최소 사용자 자신 1개, D-13).
- **T**: `T_raw = Σ (w_t − 0.5) × sign(r_t)`의 백분위. `sign(0) = 0`.
- **강점 점수** = `R×0.5 + K×0.3 + T×0.2` (`config/assessment.ts`). 저장은 실수로, 표시는 반올림 정수로 한다. 같은 표시 점수는 공동 순위다.
- 사용자 경로는 항상 비교 집합 안에 있다(같은 행동 열은 같은 키).

### 6.3 판정·대표 성향·신뢰도 (`judge.ts`)

| 순서 | 판정 |
| --- | --- |
| 1 | 라운드 매수 체결 0회 → `WATCH_ONLY` (놓친 상승폭 = 최대 누적 상승, 피한 하락폭 = 최대 누적 하락) |
| 2 | 매수 체결 있음 & `mean(w_1..w_5) < 0.2` → `INSUFFICIENT` |
| 3 | 그 외 → `SCORED` |

- `SCORED` 유형이 2개 미만이면 대표 성향 없음(사유 포함).
- **1위 동점**(반올림 정수 점수 기준): 동점인 유형을 모두 **공동 대표 유형**으로 표시한다. 홈 카드에는 유형 번호(TYPE 01 → 04) 순서로 나열한다(D-5). 저장 구조는 `representativeTypes: TypeCode[]`(빈 배열 = 미선정)이다.
- 신뢰도: `gap = 1위 − 2위` (**반올림한 정수 점수의 차이**, D-5). `gap > 15` 높음, `5 ≤ gap ≤ 15` 보통, `gap < 5` 낮음(D-12). 1위가 동점이면 `gap = 0`이므로 "낮음"이 된다. 이번 진단을 포함한 누적 진단이 3회 이상이고 같은 유형이 1위를 2회 이상 했으면 한 단계 올린다(최대 높음). 공동 1위는 해당 유형들이 각각 1위를 1회 한 것으로 센다. 다만 1위가 동점인 회차는 상향하지 않고 "낮음"으로 유지한다(D-22).
- 누적 평균: 유형별 `{ count, sum, mean }`. `SCORED`인 회차만 반영한다.
- **종합 강점 점수**(리그용) = 그 진단에서 `SCORED`인 유형 점수(실수)의 평균. 표시할 때 반올림한다. `SCORED` 유형이 없으면 리그 점수는 없다. 유형별 리그는 해당 유형 점수를 쓰고, 그 유형이 `SCORED`가 아니면 점수가 없다(D-4). 대표 성향이 없는 진단(SCORED 1개)도 종합 점수는 있다.

### 6.4 보조 지표 (`metrics.ts`)

| 지표 | 정의 |
| --- | --- |
| 승률 | 사이클 = 보유 0 → 매수 → … → 보유 0. 실현손익 = 사이클 내 매도 금액 − 매수 금액 − 수수료 합. **자동 청산으로 끝난 사이클도 포함**한다(D-6). 0회면 "측정 불가" |
| 매매 횟수 | **사용자가 직접 누른 매수·매도 체결 수**. 관망과 자동 청산은 세지 않는다(D-6) |
| 보유 턴 수 | `w_t > 0`인 t의 수 |
| 평균 투자 비중 | `mean(w_1..w_5)` |
| 손실 구간 노출 | `r_t < 0`인 턴들의 `w_t` 평균. 해당 턴이 없으면 표시하지 않는다 |
| 매수↔매도 반복 | 연속한 두 판단이 (매수 계열 → 매도 계열) 또는 (매도 계열 → 매수 계열)인 횟수 |

### 6.5 개인화 설명 (`copy.ts`)

- `data/copy/templates.ts`: `{ id, when: (facts) => boolean, render: (facts) => string }`. 근거 수치가 없으면 `when`이 false가 되어 문장을 만들지 않는다.
- 문장에는 확률이나 "적합"을 쓰지 않는다. "이번 시뮬레이션에서 ○○형 강점 점수는 N점" 형식이다. 타이밍 문장에는 "사후 관찰된 가격 흐름 기준" 주석을 붙인다.
- 결제·광고 여부는 분석 함수의 입력에 넣지 않는다. 그래서 구조적으로 점수에 영향을 줄 수 없다.

### 6.6 성능

경로 3,125개 × 5턴 ≈ 1.6만 번 체결 계산으로, 저사양 모바일에서도 수십 ms 수준이다. 4라운드 분석은 결과 화면 전환 시 1회 실행한다. 필요하면 `requestIdleCallback`으로 나눈다. 빌드 캐시는 쓰지 않는다(D-1).

---

## 7. 디자인 시스템

### 7.1 토큰 (STEP 0 완료)

- 원본: [config/theme.ts](../config/theme.ts). Tailwind 등록: [app/globals.css](../app/globals.css)의 `@theme`. 두 파일의 일치 여부는 `tests/config/theme.test.ts`가 검사한다.
- Tailwind 기본 색 팔레트는 `--color-*: initial`로 지웠다. 토큰 밖의 색은 클래스로 쓸 수 없다.

| 클래스 | 값 | 용도 |
| --- | --- | --- |
| `bg-primary` / `text-primary` | #3182F6 | 일반 CTA, 활성 탭 |
| `bg-surface` / `bg-surface-sub` | #FFFFFF / #F4F6F8 | 본문 / 보조 배경 |
| `text-fg` / `text-fg-sub` | #191F28 / #8B95A1 | 본문 / 보조 텍스트 |
| `border-line` | #E5E8EB | 구분선 |
| `text-rise` / `text-fall` | #F04452 / #3182F6 | 상승·수익 / 하락·손실 |
| `bg-buy` `bg-sell` `bg-hold` (+ `-fg`) | 빨강 / 파랑 / 회색 | 매매 버튼 전용 |
| `{blue,orange,green,purple,red}` + `-tint` 등 | SPEC 3장 표 | 아이콘·배지·강조 영역 |
| `bg-gold` `bg-silver` `bg-bronze` | 메달 | 리그 1~3위 |
| `rounded-card` / `rounded-card-lg` | 16 / 20px | 카드 |
| `max-w-app`, `h-nav`, `min-h-touch`, `pb-safe-nav`, `pb-safe` | 480px, 64px, 44px, Safe Area | 레이아웃 |

### 7.2 타이포그래피 (제안)

| 역할 | 크기/굵기 |
| --- | --- |
| 화면 제목 | 22px / Bold |
| 총자산 숫자 | 28px / Bold, `tabular-nums` |
| 섹션 제목 | 17px / SemiBold |
| 본문 | 15px / Regular |
| 보조 | 13px / Regular |
| 캡션·네비 라벨 | 11~12px / Medium |

### 7.3 규칙

- 카드는 정보 묶음이 필요한 곳에만 쓴다. 나머지는 여백과 구분선으로 위계를 만든다. 그림자와 그라데이션은 쓰지 않는다.
- 보조 컬러는 한 화면에 3개 이하로 쓴다. 플레이 화면은 블루와 매수·매도 색만 쓴다.
- 아이콘: 기본은 `IconCircle`(tint 원 + solid 아이콘), 대표 유형 강조만 solid 원 + 흰 아이콘.
- 숫자: 원화는 `toLocaleString('ko-KR')` + "원", 수익률은 소수 둘째 자리 + 부호 + 색(상승 빨강, 하락 파랑).
- 접근성: 터치 영역 44×44 이상, 버튼에 비활성 사유 텍스트 표시, 진행률에 `aria-valuenow`, 차트는 텍스트 요약을 함께 제공.
- 대비: `#8B95A1`(보조 텍스트)은 흰 배경에서 약 3.0:1, 흰 글자 + `#F04452`/`#3182F6` 버튼은 약 3.7:1이다. 본문 4.5:1 기준과 충돌한다. 결정: 토큰은 SPEC 그대로 둔다. 매매 버튼 라벨은 굵고 크게(큰 텍스트 3:1 기준) 쓰고, 보조 텍스트는 필수가 아닌 정보에만 쓴다(D-11).
- 상태 화면: 모든 데이터 영역은 로딩(Skeleton), 오류(ErrorState + 다시 시도), 빈 데이터(EmptyState)를 갖는다(SPEC 20장).

### 7.4 레이아웃 (STEP 0 완료)

- `AppShell`: 가운데 정렬 `max-w-app` 컬럼, `min-h-dvh`. 네비가 보이면 `pb-safe-nav`, 숨김이면 `pb-safe`.
- `BottomNav`: `fixed bottom-0`, 컬럼 폭에 맞춘다. 테두리 1px 포함 64px + Safe Area. `viewport-fit=cover`로 `env(safe-area-inset-bottom)`이 동작하게 했다.
- `Disclaimer`: 네비가 보이는 모든 화면의 콘텐츠 하단에 표시한다. 결과 화면에서는 리포트 하단에 따로 배치한다. 플레이 화면에는 표시하지 않는다(D-19).

---

## 8. 저장소 설계 (`services/storage`)

- 키 prefix `it:`(investment tendency). 키마다 `{ schemaVersion, data }` 형태로 저장한다.
- 읽기 순서: JSON 파싱 → 버전 확인 → 낮으면 마이그레이션 함수 체인 실행 → Zod 검증. 실패하면 **해당 키만** 삭제하고 기본값을 쓴 뒤 `recoveryNotice` 이벤트를 낸다. 화면에는 토스트로 "저장된 기록 일부를 복구하지 못했어요"를 띄운다.
- 쓰기: 직렬화 후 `setItem`. QuotaExceeded가 나면 이벤트 로그부터 오래된 순으로 줄인다.
- 키: `user`, `activeSession`, `trades`, `diagnoses`, `typeStats`, `challenges`, `trainings`, `entitlements`, `events`(최근 1,000건).
- localStorage를 쓸 수 없는 환경(사파리 프라이빗 등)에서는 메모리 구현체로 대체한다.

---

## 9. 단계별 구현 계획

STEP 번호는 구현 프롬프트 번호(STEP 0~8)를 따른다. 커밋 메시지도 같은 번호를 쓴다(예: "STEP 2: 분석 엔진").

| STEP | 범위 | 완료 조건 |
| --- | --- | --- |
| **0** 세팅 (완료) | Next.js 정적 export, Tailwind 토큰, Pretendard, 폴더 구조, config 4종, AppShell·BottomNav·Disclaimer, 빈 탭 4개, PLAN.md | build·lint·test 통과, 390px 탭 이동 |
| **1** 매매 엔진 (완료) | `engine/` 전 함수, `simulateRound`, MDD, 레버리지·인버스 변환, mulberry32·시드 변형 | SPEC 8장 검증 예시 4건, 무작위 1,000회 불변식, 레버리지·인버스 수식 테스트 |
| **2** 분석 엔진 (완료) | 경로 생성·중복 제거·메모이즈, R·K·T, 판정, 대표 성향, 신뢰도, 보조 지표, 설명 템플릿 | 관망 전용 K 만점 방지, 시나리오별 점수 차이, 판정 규칙, 3,125 상한 테스트 |
| **3** 시나리오 데이터 | Zod 스키마, 로더(`import.meta.glob` 대신 정적 import 목록 자동 생성 스크립트 또는 index), 라운드 설정, 유형 데이터, 시나리오 27개 이상, 브리핑 mock | 모든 JSON 스키마 통과, 수량·패턴 분포·신호 불일치 턴·금지어 검사 |
| **4** 저장소·플레이·홈 | `services/storage`·analytics, 스토어, `/test`(온보딩), `/play`(헤더·자산·차트·뉴스·버튼·상품 안내·중간 결과·나가기), 이어하기, 홈 3상태·CTA·브리핑·성장 기록(진단 기록 비교 포함) | 20턴 완주, 새로고침 후 같은 경로로 이어하기, store에 미래 데이터 없음, 손상 데이터 복구 |
| **5** 결과 리포트 (완료) | `/report` 무료 분석·순위·대표 성향·신뢰도, 재도전, 상세 매매 복기 | Phase 1 완료 기준, 재도전 후 이전 기록 유지 |
| **6** 훈련소·챌린지 | 오늘의 챌린지, 훈련소(유형별·약점), 예시 통계 | 챌린지 하루 1회, 기록 분리 저장, 약점 추천 |
| **7** 리그·수익화·공유·이벤트 | 리그·예시 랭킹·광고 슬롯, 모의 광고·결제 시트, 프리미엄 잠금 해제, 재진단 잠금, 결과 카드 공유(PNG·복사·Web Share), 이벤트 13종 | 실제 과금 없이 잠금 해제, 광고 표기·위치 규칙, PNG·복사 동작 |
| **8** 최종 점검·README | 360·390·430px 점검, 로딩·오류·빈 상태 점검, 접근성 점검, README 정리 | SPEC 20장 체크리스트 전체 |

---

## 10. 테스트 계획

### 10.1 자동 테스트 (Vitest, `tests/`)

| 파일 | 내용 | STEP |
| --- | --- | --- |
| `config/theme.test.ts` | 토큰 값, `globals.css`와 `theme.ts` 일치 | 0 ✅ |
| `config/settings.test.ts` | 매매·분석·수익화 설정값, 네비 경로 판정, 안내 문구 원문 | 0 ✅ |
| `engine/order.test.ts` | **SPEC 8장 검증 예시 4건 그대로**: 매수100% → 2,998주·수수료 14,990·잔여 5,010 / 매수50% → 1,499주·7,495·15,002,505 / 10,500원 평가 → 31,484,010 / 전량 매도 → 수수료 15,739·현금 31,468,271·수익률 4.89% | 1 ✅ |
| `engine/invariants.test.ts` | 고정 시드 무작위 행동 1,000회: 음수 현금·수량 없음, 정수 수량, 잔고 초과 매수 없음, 비활성 조건과 엔진 판정 일치 | 1 ✅ |
| `engine/leverage.test.ts` | 2배·-1배 복리, 인버스 고저 교환, ±25% 제한, 0 이하 가격 없음 | 1 ✅ |
| `engine/variation.test.ts` | 같은 시드 → 같은 경로, 다른 시드 → 다른 경로, 방향 유지, 0.8~1.2 범위 | 1 ✅ |
| `engine/mdd.test.ts` | 단조 증가 0%, 알려진 수열 기대값 | 1 ✅ |
| `scenarios/schema.test.ts` | `data/scenarios/*.json` 전부 Zod 통과, 풀·유형별 수량, 패턴 분포, 신호-가격 불일치 턴 ≥1, 실존 이름 금지어 목록 | 3 |
| `assessment/paths.test.ts` | 경로 수 ≤ 3,125, 불가 경로 제외, 중복 제거, 결정성 | 2 ✅ |
| `assessment/scores.test.ts` | 중간 순위 백분위, **관망 경로는 K 만점 불가(관망 전략 판정)**, 같은 행동 열이 시나리오마다 다른 점수, 가중치 합산 | 2 ✅ |
| `assessment/judge.test.ts` | 관망 전략·데이터 부족·정상 판정, 대표 성향 미선정(<2), 신뢰도 경계값(5, 15) 및 상향 | 2 ✅ |
| `assessment/copy.test.ts` | 근거 없는 문장 미출력, 금지 표현("적합", "%" 확률) 없음 | 2 ✅ |
| `storage/storage.test.ts` | 손상 JSON·스키마 불일치 시 해당 키만 초기화, 마이그레이션, 메모리 대체 | 4 |
| `play/session.test.ts` | 공개 범위 함수가 미래 봉·뉴스를 돌려주지 않음, 재로딩 후 같은 경로 | 4 |
| `monetization/entitlement.test.ts` | 재진단 규칙(`freeRetakes`), 잠금 해제가 점수에 영향 없음 | 7 |

STEP 1·2 테스트는 위 파일들로 나누지 않고 `tests/trading.test.ts`(engine/*)와 `tests/assessment.test.ts`(assessment/*)에 모았다.

### 10.2 빌드·정적 검사

- `npm run build`: 정적 export 성공. `out/`에 서버 함수가 생기지 않는다(동적 라우트가 생기면 빌드가 실패한다).
- `npm run lint`: ESLint (next core-web-vitals + typescript).
- TypeScript strict는 build 단계에서 검사한다.

### 10.3 수동·브라우저 점검 (단계마다)

- 360 / 390 / 430px에서 가로 스크롤 없음, 하단 네비가 콘텐츠를 가리지 않음, 터치 영역 44px.
- 실제 기기(iOS Safari, Android Chrome)에서 Safe Area, 새로고침 후 이어하기를 확인한다.
- STEP 0 점검 결과: headless Edge 390×844에서 네 탭을 터치해 경로·제목·활성 색(#3182F6)이 맞게 바뀌는 것, 가로 스크롤 없음, 네비 64px을 확인했다.

---

## 11. 질문 목록

> **상태: 모든 질문이 결정되었다(2026-12-05).** 결정 내용은 [12. 결정 사항](#12-결정-사항)을 본다. 아래는 질문 당시 원문과 잠정안을 기록용으로 남긴 것이다. 아래 잠정안과 12장이 다르면 12장을 따른다.

SPEC에서 모호하거나 서로 충돌하는 부분이다.

### 매매 엔진

- **Q-1. 매수 50%의 수량 보정 한도.** SPEC 8장은 "`qty × price + fee > cash`이면 qty를 1씩 줄인다"라고 하고, 매수 50%는 "나머지는 매수 100%와 같은 방식"이라고 한다. 매수 50%에서 비교 대상이 `cash`(전체 현금)인지 `budget`(현금의 50%)인지 불명확하다. `cash`로 비교하면 예산을 수수료만큼 넘겨 체결될 수 있다. 검증 예시(1,499주)는 두 방식 모두 같다. → 잠정: `budget`.
- **Q-2. 색 대비 4.5:1과 토큰 충돌.** 보조 텍스트 `#8B95A1`은 흰 배경에서 약 3.0:1이다. 매수(#F04452)·매도(#3182F6) 버튼의 흰 글자는 약 3.7:1이다. SPEC 3장의 "본문 대비 4.5:1 이상"을 지키지 못한다. 보조 텍스트를 캡션·비본문에만 쓰는 것으로 볼지, 본문용 더 진한 회색 토큰을 추가할지 정해야 한다. 버튼은 18.66px 이상 굵은 글씨(큰 텍스트, 3:1 기준)로 맞출지도 정해야 한다. → 잠정: 토큰은 SPEC 그대로 쓴다. 매매 버튼 라벨은 굵게 크게 쓰고, 보조 텍스트는 비필수 정보에만 쓴다.
- **Q-3. 레버리지·인버스 상품의 기준가와 거래량.** 상품 preHistory 첫 봉의 가격(예: 10,000원)이 SPEC에 없다. 상품 차트의 거래량도 무엇으로 할지 정해야 한다. → 잠정: 시나리오에 `productBasePrice` 필드를 추가하고(없으면 10,000원), 거래량은 기초지수 거래량을 쓴다.
- **Q-4. 상품 가격 반올림 시점.** "원 단위 반올림"을 매 턴 반올림한 값으로 다음 턴을 계산할지(오차 누적), 반올림 전 값으로 누적하고 표시·체결만 반올림할지 정해야 한다. → 잠정: 반올림 전 값으로 누적한다.
- **Q-5. 시드 변형 범위.** "턴별 변동폭 ×0.8~1.2, 방향 유지"를 종가 수익률에만 적용할지, 시가·고가·저가·거래량에도 적용할지, preHistory도 변형할지 정해야 한다. 지수 ±25% 제한을 변형 전·후 중 언제 적용할지도 정해야 한다. → 잠정: 4.4절 방식(종가 수익률 + 같은 비율로 OHLC, preHistory 미변형, 제한은 변형 후).
- **Q-6. 메모이즈·benchmarkData와 시드 변형의 충돌.** SPEC 9장은 비교 경로 결과를 "시나리오 ID·버전별로" 메모이즈한다고 했다. 15장 `benchmarkData`는 빌드 스크립트가 계산한 캐시다. 그런데 시드마다 가격이 달라지면 경로 통계도 달라지므로 ID·버전만으로는 캐시할 수 없다. → 잠정: 키에 시드를 포함하고, 실행 시 계산한다. `benchmarkData`는 스키마에만 두고 쓰지 않는다.

### 분석 엔진

- **Q-7. K의 범위를 ±0.3으로 넓혀도 경로가 30개 미만일 때.** → 잠정: 있는 경로로 그대로 계산한다(최소 사용자 자신 1개).
- **Q-8. 최종 시점(`turns[5]`)의 뉴스.** 판단은 5번이라 `turns[5]` 뉴스는 판단에 쓰이지 않는다. 중간 결과 화면에 "결과 뉴스"로 보여줄지, 비워 둘지 정해야 한다. → 잠정: 스키마는 0~2개를 허용하고, 중간 결과 화면에서만 보여준다.
- **Q-9. 레버리지·인버스 시나리오의 뉴스 위치.** `turns`(상품)는 엔진이 계산하므로 뉴스를 `underlying.turns[].news`에 둘지, 별도 필드에 둘지 정해야 한다. → 잠정: `underlying.turns[].news`에 둔다.
- **Q-10. 1위 동점.** 표시 점수(정수)로 1위가 동점이면 대표 성향을 무엇으로 할지 정해야 한다. 공동 대표, 실수 점수로 결정, 미선정 중 하나다. → 잠정: 실수 점수로 정하고, 그것도 같으면 R → K → T 순으로 비교한다. 신뢰도는 "낮음"이 된다.
- **Q-11. 신뢰도 점수 차 계산 기준.** 반올림한 표시 점수의 차이인지 실수 점수의 차이인지 정해야 한다. 경계값 5와 15가 "보통"에 포함되는지도 확인이 필요하다(SPEC "5~15점 = 보통"). → 잠정: 표시 점수 차이로 계산하고, 5와 15는 보통에 포함한다.
- **Q-15. 자동 청산과 매매 횟수·승률.** 최종 자동 청산을 "매매 횟수"에 넣을지 정해야 한다. 자동 청산으로 끝난 매수→매도 사이클을 승률 계산에 넣을지도 정해야 한다. 여러 번 나눠 사고판 경우 "사이클"의 정의(보유 0 → 0)를 확인해야 한다. → 잠정: 매매 횟수에서는 제외하고, 승률 사이클에는 포함한다. 사이클은 보유 0에서 다시 0이 될 때까지로 본다.
- **Q-18. "종합 강점 점수"의 정의.** 12장 리그와 랭킹에 쓰이는데, 9장에는 유형별 강점 점수만 정의되어 있다. 대표 유형 점수인지, 점수가 계산된 유형들의 평균인지 정해야 한다. 대표 성향이 없을 때의 값도 정해야 한다. → 잠정: 대표 유형의 강점 점수로 하고, 대표가 없으면 "기록 없음"으로 표시한다.
- **Q-19. 훈련·챌린지에서의 판정 규칙.** 훈련(1라운드)에도 관망 전략·데이터 부족 판정을 적용하는지 정해야 한다. 챌린지 "오늘 결과"에 무엇을 보여줄지도 정해야 한다(수익률만 또는 R·K·T). → 잠정: 둘 다 9장 판정을 적용한다. 챌린지는 수익률과 강점 점수를 보여준다.

### 화면·흐름

- **Q-12. 챌린지 시나리오 7개의 유형 구성과 날짜 기준.** 7개가 요일 순환인지, 유형 구성이 어떤지 정해야 한다. 날짜 기준 시간대(KST 자정 리셋)도 확인이 필요하다. → 잠정: KST 날짜의 일련번호 mod 7로 고르고, 유형은 4종을 고르게 섞는다.
- **Q-13. 오늘의 챌린지 진입점.** SPEC 5장은 홈에 두고, 16장은 `features/training/`에 "훈련소, 오늘의 챌린지"를 둔다. 훈련소 탭에도 챌린지 카드를 노출할지 정해야 한다. → 잠정: 홈에만 노출하고, 코드는 `features/training`에 둔다.
- **Q-14. 진단 진행 중에 챌린지·훈련 시작.** 진행 중인 진단 세션이 있을 때 챌린지·훈련을 동시에 진행할 수 있는지 정해야 한다(세션 1개 vs 모드별 1개씩). → 잠정: 모드별로 세션을 따로 저장해 진단 진행을 잃지 않게 한다.
- **Q-16. 안전 안내 문구 위치.** "서비스 하단"이 모든 탭 화면 콘텐츠 하단을 뜻하는지, 홈 하단만인지 정해야 한다. 플레이 화면에 표시할지도 정해야 한다(SPEC 7장 "광고 금지" 외 언급 없음). → 잠정(STEP 0 구현): 네비가 보이는 모든 화면의 콘텐츠 하단에 두고, 플레이 화면에는 두지 않는다. 결과 화면에는 별도로 배치한다.
- **Q-17. STEP 번호 겹침.** SPEC 19장에서 STEP 5가 Phase 1(STEP 0~5)과 Phase 2(STEP 5~6)에 모두 들어 있다. 9장처럼 STEP 5에서 리포트 본체와 공유·상세 복기를 함께 하는 것으로 이해했다. 맞는지 확인이 필요하다.
- **Q-20. 재진단 횟수 산정.** 진단을 중간에 포기(`test_abandon`)하고 새로 시작하면 재진단으로 셀지 정해야 한다. "2회차"는 완료한 진단 기준인지, 시작한 진단 기준인지 확인해야 한다. → 잠정: **완료된 진단이 1건 이상**이면 다음 시작부터 재진단으로 본다. 진행 중인 세션을 이어하는 것은 무료다.
- **Q-21. 유료 범위 경계.** 13장에서 "유형별 기본 훈련"은 무료, "추가 약점 집중 훈련"은 유료다. 11장의 "개인화 약점 훈련"(추천 1개)이 어느 쪽인지 정해야 한다. "고급 시나리오"의 정의도 없다. → 잠정: 추천 약점 훈련 1회는 무료로 하고, 같은 약점 훈련 반복을 "추가 약점 집중 훈련"(유료)으로 본다. 고급 시나리오는 Phase 3에서 다시 논의한다.
- **Q-22. 리그 탭별 "내 점수".** 개별주·레버리지 등 유형 탭에서 내 점수는 해당 유형 점수이고, 전체 탭은 종합 강점 점수(Q-18)인지 확인이 필요하다. → 잠정: 그렇게 한다.
- **Q-23. 무료 분석의 "최대 낙폭·평균 비중·보유 턴 수" 집계 단위.** 라운드별로 보여줄지, 4라운드 합산(평균)으로 보여줄지 정해야 한다. → 잠정: 라운드별로 보여주고 평균을 함께 표시한다.

---

## 12. 결정 사항

결정일: 2026-12-05. SPEC 본문과 다른 항목은 SPEC 21장 변경 이력(v2.1)에도 기록했다. 구현과 테스트는 이 표를 따른다.

### 12.1 직접 결정

| ID | 질문 | 결정 | 반영 위치 |
| --- | --- | --- | --- |
| D-1 | Q-6 | **비교 경로 캐시**: MVP에서는 빌드 캐시(`benchmarkData`)를 만들지 않는다. 실행 중 메모이즈만 하고, 키는 `시나리오 ID + 버전 + 시드`로 한다. `benchmarkData` 필드는 스키마에 선택 항목으로만 남긴다 | 4.1, 6.1, 6.6 |
| D-2 | Q-3, Q-4 | **레버리지·인버스 상품**: 시작 가격 10,000원. 거래량은 기초지수 거래량을 그대로 쓴다. 가격은 반올림 없이 복리로 누적하고, 각 턴의 체결 가격만 원 단위로 반올림한다. 시작 가격은 시나리오 필드가 아니라 `config/trading.ts`에 둔다(STEP 1에서 추가) | 5.4 |
| D-3 | Q-5 | **시드 변형**: 턴별 변동폭(×0.8~1.2, 방향 유지)과 preHistory 생성에만 적용한다. 뉴스 문구는 바꾸지 않는다. 챌린지는 날짜(KST `YYYYMMDD`)를 시드로 쓴다 | 4.4 |
| D-4 | Q-18, Q-22 | **종합 강점 점수(리그용)**: `SCORED` 유형 점수의 평균. 유형별 리그는 그 유형 점수를 쓴다. `SCORED` 유형이 없으면 리그 점수는 없다 | 6.3 |
| D-5 | Q-10, Q-11 | **1위 동점**: 공동 대표 유형으로 모두 표시한다. 홈 카드에는 유형 번호 순서로 나열한다. **신뢰도**: 반올림한 정수 점수의 차이로 계산하고, 1위가 동점이면 "낮음"이다 | 6.3 |
| D-6 | Q-15 | **자동 청산**: 승률 계산에는 포함한다. 매매 횟수는 사용자가 직접 누른 매수·매도만 센다 | 6.4 |
| D-7 | Q-20 | **재진단 차감**: 테스트를 "시작"할 때 차감한다. 중간에 그만둬도 1회를 쓴 것으로 본다. 최초 진단은 무료이고, 그 뒤 시작부터는 `freeRetakes`(기본 0)를 넘으면 모의 광고·모의 500원으로 연다. 진행 중인 세션을 이어하는 것은 새 시작이 아니다 | 3, 2.3 |
| D-8 | Q-21 | **유료 범위**: 유형별 기본 훈련 4종은 무료·무제한이다. 추천 약점 훈련은 하루(KST) 1회 무료이고, 그 이상은 모의 광고를 본다. "고급 시나리오"는 MVP에서 잠금 카드 자리만 둔다 | 3, 2.3 |

### 12.2 잠정안대로 확정

| ID | 질문 | 결정 | 반영 위치 |
| --- | --- | --- | --- |
| D-9 | Q-1 | 매수 50%의 수량 보정 한도는 `budget = floor(cash × 0.5)`. 매수 100%는 `budget = cash` | 5.3 |
| D-10 | Q-5 (D-3이 정하지 않은 부분) | 변동폭 배율은 종가 수익률에 적용한다. 시가·고가·저가는 같은 비율로 조정하고 거래량은 바꾸지 않는다. 지수 ±25% 제한은 변형 **후**에 적용한다 | 4.4 |
| D-11 | Q-2 | 색 토큰은 SPEC 그대로 둔다. 매매 버튼 라벨은 굵고 크게(큰 텍스트 3:1 기준) 쓰고, `#8B95A1` 보조 텍스트는 필수가 아닌 정보에만 쓴다 | 7.3 |
| D-12 | Q-11 (D-5가 정하지 않은 부분) | 신뢰도 경계값: 점수 차 5와 15는 "보통"에 포함한다(`>15` 높음, `5~15` 보통, `<5` 낮음) | 6.3 |
| D-13 | Q-7 | K의 범위를 ±0.3으로 넓혀도 경로가 30개 미만이면, 그 안의 경로로 그대로 계산한다 | 6.2 |
| D-14 | Q-8 | `turns[5]` 뉴스는 0~2개를 허용하고 라운드 중간 결과 화면에서만 보여준다 | 4.1 |
| D-15 | Q-9 | 레버리지·인버스 시나리오의 뉴스는 `underlying.turns[].news`에 둔다 | 4.1 |
| D-16 | Q-12 | 챌린지 시나리오는 KST 날짜 일련번호 mod 7로 고른다. 7개는 4유형을 고르게(2·2·2·1) 섞는다. 리셋은 KST 자정이다 | 4.5 |
| D-17 | Q-13 | 오늘의 챌린지 카드는 홈에만 노출한다. 코드는 `features/training`에 둔다 | 2.1 |
| D-18 | Q-14 | 진행 세션은 모드별(진단·챌린지·훈련)로 따로 저장한다 | 3 |
| D-19 | Q-16 | 안전 안내 문구는 네비가 보이는 모든 화면의 콘텐츠 하단과 결과 화면에 표시하고, 플레이 화면에는 표시하지 않는다(STEP 0 구현 그대로) | 7.4 |
| D-20 | Q-17 | STEP 5에서 결과 리포트 본체와 홈(Phase 1), 상세 매매 복기와 결과 카드 공유(Phase 2)를 함께 진행한다. **단계 번호 정리 후 변경**: 홈은 STEP 4, 결과 카드 공유는 STEP 7로 옮겼다. STEP 5는 리포트 본체와 상세 매매 복기다 | 9 |
| D-21 | Q-19, Q-23 | 훈련·챌린지에도 9장 판정(관망 전략·데이터 부족)을 적용한다. 챌린지 결과는 수익률과 강점 점수를 보여준다. 무료 분석의 MDD·평균 비중·보유 턴 수는 라운드별로 보여주고 평균을 함께 표시한다 | 6.3, 6.4 |
### 12.3 결정에서 파생된 해석 (확인 권장)

위 결정만으로는 정해지지 않아 구현하려면 정해야 했던 부분이다. 다르게 원하면 알려주면 된다.

| ID | 관련 | 해석 |
| --- | --- | --- |
| D-22 | D-5 | 신뢰도 "한 단계 상향"(누적 3회 이상, 같은 유형 1위 2회 이상)을 셀 때, 공동 1위 회차는 해당 유형들이 각각 1위를 1회 한 것으로 센다. 1위가 동점인 이번 회차는 상향 조건을 만족해도 "낮음"으로 둔다 |
| D-23 | D-3 | "preHistory 생성에 적용"은 JSON의 20봉을 시드 배율로 변형하는 것으로 해석했다. 시작 시점 `turns[0]`과 끊기지 않도록 `turns[0]`에서 과거 방향으로 거슬러 계산하고, `turns[0]`은 변형하지 않는다 |
| D-24 | D-2 | 레버리지·인버스 상품의 화면 표시 가격(현재가, 차트 OHLC)도 체결 가격과 같은 반올림 값을 쓴다. 분석용 `r_t`도 반올림된 체결 가격 기준으로 계산한다 |
