/**
 * 시나리오·브리핑 데이터 검증 (SPEC 15장). `npm run validate`
 *
 * 오류(종료 코드 1)
 * - data/scenarios/*.json이 Zod 스키마를 통과하지 못함, ID 중복, 파일 이름 ≠ scenarioId
 * - data/scenarios/index.ts가 폴더의 JSON을 모두 불러오지 않음
 * - OHLC 규칙(고가 ≥ max(시가,종가), 저가 ≤ min(시가,종가)) 위반
 * - 직전 종가 대비 변동폭 초과: 지수(레버리지·인버스 underlying) ±25%, 배율 1 상품 ±30%
 * - 판단 시점 뉴스 1~2개가 아님, 신호와 가격이 어긋나는 턴이 없음
 * - pool·유형별 수량 부족, 같은 pool·유형 안에서 패턴 중복
 * - 노출 이름·상품명·뉴스·브리핑에 방향 암시 단어나 실존 기업·지수 이름
 * - 시드 변형 후 가격 계산 실패
 * - briefings.json 스키마 위반 또는 30개가 아님
 *
 * 경고
 * - 비교 경로(STEP 2 분석 엔진) 수익률의 90% 이상이 같은 부호
 * - 여러 시나리오에 쓴 뉴스 문구가 항상 같은 방향 결과로 이어짐
 */
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { enumeratePaths } from "@/features/assessment";
import { resolveScenario } from "@/features/trading/engine";
import { BriefingListSchema } from "@/types/briefing";
import { ScenarioSchema, type PriceSeries, type Scenario, type ScenarioPool, type ScenarioType } from "@/types/scenario";

const root = fileURLToPath(new URL("../", import.meta.url));
const scenarioDir = join(root, "data", "scenarios");
const briefingFile = join(root, "data", "mock", "briefings.json");

/** 비교 경로를 만들 시드. 시드 변형 범위 안에서 결과가 쏠리지 않는지 본다 */
const SEEDS = [1, 7, 42, 2026, 31337];
const SKEW_THRESHOLD = 0.9;
const MAX_MOVE = { index: 0.25, single: 0.3 } as const;
const REQUIRED: Record<ScenarioPool, Partial<Record<ScenarioType, number>> & { total?: number }> = {
  diagnosis: { stock: 3, leverage: 3, inverse: 3, volatility: 3 },
  challenge: { total: 7 },
  training: { stock: 2, leverage: 2, inverse: 2, volatility: 2 },
};

/** 노출 이름에 쓰면 방향을 암시하는 단어 */
const DIRECTION_WORDS = [
  "상승", "하락", "급등", "급락", "폭등", "폭락", "반등", "반전", "랠리", "붕괴", "호황", "불황", "위기",
  "강세", "약세", "돌파", "추락", "회복", "침체", "고점", "저점", "바닥", "천장", "대박", "공포", "환희",
];
/** 실존 지수·기업 이름 (대표적인 것만 막는다) */
const REAL_NAMES = [
  "코스피", "kospi", "코스닥", "kosdaq", "나스닥", "nasdaq", "s&p", "다우", "dow jones", "니케이", "nikkei",
  "항셍", "삼성", "현대", "lg", "sk", "카카오", "네이버", "naver", "애플", "apple", "테슬라", "tesla",
  "엔비디아", "nvidia", "구글", "google", "아마존", "amazon", "마이크로소프트", "microsoft", "셀트리온",
  "포스코", "posco", "한화", "롯데", "기아", "토스", "쿠팡",
];

const errors: string[] = [];
const warnings: string[] = [];
const err = (id: string, msg: string) => errors.push(`[${id}] ${msg}`);
const warn = (id: string, msg: string) => warnings.push(`[${id}] ${msg}`);

const pct = (x: number, digits = 1) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(digits)}%`;
const containsAny = (text: string, words: readonly string[]) => {
  const lower = text.toLowerCase();
  // 영문 약칭(lg, sk 등)은 단어 경계로만 찾는다
  return words.filter((w) => (/^[a-z&]{1,3}$/.test(w) ? new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(lower) : lower.includes(w)));
};

function seriesOf(s: Scenario): PriceSeries {
  return s.leverageMultiplier === 1 ? { preHistory: s.preHistory!, turns: s.turns! } : s.underlying!;
}

// ───────── 1. 스키마 ─────────
const files = readdirSync(scenarioDir).filter((f) => f.endsWith(".json")).sort();
const scenarios: Scenario[] = [];
const seenIds = new Set<string>();
for (const file of files) {
  const id = basename(file, ".json");
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(join(scenarioDir, file), "utf8"));
  } catch (e) {
    err(id, `JSON 파싱 실패: ${(e as Error).message}`);
    continue;
  }
  const parsed = ScenarioSchema.safeParse(json);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) err(id, `스키마: ${issue.path.join(".")} ${issue.message}`);
    continue;
  }
  const s = parsed.data;
  if (s.scenarioId !== id) err(id, `파일 이름과 scenarioId(${s.scenarioId})가 달라요`);
  if (seenIds.has(s.scenarioId)) err(id, "scenarioId가 겹쳐요");
  seenIds.add(s.scenarioId);
  scenarios.push(s);
}

// ───────── 2. index.ts가 모두 불러오는지 ─────────
try {
  const index = await import("@/data/scenarios");
  const loaded = new Set(index.SCENARIOS.map((s) => s.scenarioId));
  for (const id of seenIds) if (!loaded.has(id)) err(id, "data/scenarios/index.ts에서 불러오지 않아요");
  for (const id of loaded) if (!seenIds.has(id)) err(id, "index.ts에는 있지만 JSON 파일이 없어요");
} catch (e) {
  err("index.ts", `불러오기 실패: ${(e as Error).message}`);
}

// ───────── 3. 시나리오별 데이터 규칙 ─────────
interface Row {
  id: string;
  pool: ScenarioPool;
  type: ScenarioType;
  pattern: string;
  indexChange: number;
  productChange: number;
  mismatches: number;
  paths: number;
  worstShare: number;
  worstSign: string;
  worstSeed: number;
  notes: string[];
}
const rows: Row[] = [];
/** 뉴스 문구 → (시나리오 ID, 다음 가격 방향) */
const newsOutcomes = new Map<string, { id: string; dir: number }[]>();
const newsIds = new Set<string>();

for (const s of scenarios) {
  const id = s.scenarioId;
  const series = seriesOf(s);
  const bars = [...series.preHistory, ...series.turns];
  const limit = s.leverageMultiplier === 1 ? MAX_MOVE.single : MAX_MOVE.index;

  bars.forEach((b, i) => {
    const where = i < series.preHistory.length ? `preHistory[${i}]` : `turns[${i - series.preHistory.length}]`;
    if (!(b.high >= Math.max(b.open, b.close) && b.low <= Math.min(b.open, b.close))) err(id, `${where} OHLC 규칙 위반`);
    if (b.volume <= 0) err(id, `${where} 거래량이 0이에요`);
    if (i === 0) return;
    const ref = bars[i - 1]!.close;
    for (const [label, v] of [["종가", b.close], ["고가", b.high], ["저가", b.low], ["시가", b.open]] as const) {
      const move = v / ref - 1;
      if (Math.abs(move) > limit + 1e-9) err(id, `${where} ${label}가 직전 종가 대비 ${pct(move)} (한도 ±${limit * 100}%)`);
    }
  });

  let mismatches = 0;
  series.turns.slice(0, 5).forEach((turn, t) => {
    if (turn.news.length < 1 || turn.news.length > 2) err(id, `turns[${t}] 뉴스가 ${turn.news.length}개예요 (1~2개)`);
    const dir = Math.sign(series.turns[t + 1]!.close - turn.close);
    let mismatch = false;
    for (const n of turn.news) {
      if (newsIds.has(n.id)) err(id, `뉴스 ID ${n.id}가 겹쳐요`);
      newsIds.add(n.id);
      if ((n.signal === "positive" && dir < 0) || (n.signal === "negative" && dir > 0)) mismatch = true;
      const list = newsOutcomes.get(n.text) ?? [];
      list.push({ id, dir });
      newsOutcomes.set(n.text, list);
      for (const w of containsAny(n.text, REAL_NAMES)) err(id, `뉴스에 실존 이름 "${w}"`);
    }
    if (mismatch) mismatches += 1;
  });
  if (series.turns[5]!.news.length > 2) err(id, "turns[5] 뉴스가 2개를 넘어요");
  if (mismatches === 0) err(id, "신호와 가격이 어긋나는 턴이 없어요");

  for (const w of containsAny(s.title, DIRECTION_WORDS)) err(id, `title에 방향 암시 단어 "${w}"`);
  for (const w of containsAny(`${s.title} ${s.assetName}`, REAL_NAMES)) err(id, `title·assetName에 실존 이름 "${w}"`);

  // 시드 변형 없는 기준 경로의 등락률
  const t0 = series.turns[0]!.close;
  const indexChange = series.turns[5]!.close / t0 - 1;
  let productChange = indexChange;
  try {
    const exact = resolveScenario({ ...s, variation: { min: 1, max: 1 } }, 0);
    productChange = exact.prices[5]! / exact.prices[0]! - 1;
  } catch (e) {
    err(id, `가격 계산 실패: ${(e as Error).message}`);
  }

  // 비교 경로 수익률 분포
  const row: Row = {
    id, pool: s.pool, type: s.scenarioType, pattern: s.pattern, indexChange, productChange, mismatches,
    paths: 0, worstShare: 0, worstSign: "-", worstSeed: 0, notes: [],
  };
  for (const seed of SEEDS) {
    let paths;
    try {
      paths = enumeratePaths(resolveScenario(s, seed)).paths;
    } catch (e) {
      err(id, `시드 ${seed} 가격 계산 실패: ${(e as Error).message}`);
      continue;
    }
    const counts = { "+": 0, "-": 0, "0": 0 };
    for (const p of paths) counts[p.returnPct > 0 ? "+" : p.returnPct < 0 ? "-" : "0"] += 1;
    const [sign, count] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]!;
    const share = count / paths.length;
    if (share > row.worstShare) Object.assign(row, { worstShare: share, worstSign: sign, worstSeed: seed, paths: paths.length });
  }
  if (row.worstShare >= SKEW_THRESHOLD) {
    const msg = `비교 경로 ${row.paths}개 중 ${(row.worstShare * 100).toFixed(1)}%가 '${row.worstSign}' 수익률 (시드 ${row.worstSeed})`;
    warn(id, msg);
    row.notes.push("경로 쏠림");
  }
  rows.push(row);
}

// ───────── 4. 수량·패턴 구성 ─────────
for (const [pool, req] of Object.entries(REQUIRED) as [ScenarioPool, (typeof REQUIRED)[ScenarioPool]][]) {
  const inPool = scenarios.filter((s) => s.pool === pool);
  if (req.total !== undefined && inPool.length < req.total) err(pool, `${req.total}개 이상 필요한데 ${inPool.length}개예요`);
  for (const type of ["stock", "leverage", "inverse", "volatility"] as const) {
    const ofType = inPool.filter((s) => s.scenarioType === type);
    const need = req[type];
    if (need !== undefined && ofType.length < need) err(pool, `${type} ${need}개 이상 필요한데 ${ofType.length}개예요`);
    const patterns = ofType.map((s) => s.pattern);
    const dup = patterns.filter((p, i) => patterns.indexOf(p) !== i);
    if (pool !== "challenge" && dup.length > 0) err(pool, `${type} 패턴이 겹쳐요: ${[...new Set(dup)].join(", ")}`);
  }
}
const titles = scenarios.map((s) => s.title);
for (const t of new Set(titles.filter((t, i) => titles.indexOf(t) !== i))) err("title", `노출 이름이 겹쳐요: ${t}`);

// ───────── 5. 같은 문구, 다른 결과 ─────────
let reused = 0;
let varied = 0;
for (const [text, list] of newsOutcomes) {
  if (new Set(list.map((o) => o.id)).size < 2) continue;
  reused += 1;
  if (new Set(list.map((o) => o.dir)).size >= 2) varied += 1;
  else warn("news", `"${text}"가 ${list.length}번 모두 같은 방향(${list[0]!.dir > 0 ? "+" : "-"})으로 이어져요`);
}

// ───────── 6. 브리핑 ─────────
try {
  const briefings = BriefingListSchema.parse(JSON.parse(readFileSync(briefingFile, "utf8")));
  if (briefings.length !== 30) err("briefings", `30개여야 하는데 ${briefings.length}개예요`);
  for (const b of briefings) for (const w of containsAny(b.text, REAL_NAMES)) err(b.id, `브리핑에 실존 이름 "${w}"`);
} catch (e) {
  err("briefings", `검증 실패: ${(e as Error).message}`);
}

// ───────── 출력 ─────────
const header = ["시나리오", "pool", "유형", "패턴", "지수·주가", "상품", "불일치턴", "경로수", "최대 같은부호", "비고"];
console.log(`| ${header.join(" | ")} |`);
console.log(`|${header.map(() => "---").join("|")}|`);
for (const r of rows) {
  const product = r.type === "leverage" || r.type === "inverse" ? pct(r.productChange) : "-";
  console.log(
    `| ${r.id} | ${r.pool} | ${r.type} | ${r.pattern} | ${pct(r.indexChange)} | ${product} | ${r.mismatches} | ${r.paths} | ` +
      `${(r.worstShare * 100).toFixed(1)}% (${r.worstSign}) | ${r.notes.join(", ") || "-"} |`,
  );
}
console.log(`\n시나리오 ${scenarios.length}개 / 여러 시나리오에 쓴 뉴스 문구 ${reused}개 중 결과가 갈린 문구 ${varied}개`);
console.log(`비교 경로 시드: ${SEEDS.join(", ")} (가장 쏠린 시드 기준으로 표시)`);

if (warnings.length > 0) {
  console.log(`\n경고 ${warnings.length}건`);
  for (const w of warnings) console.log(`  ⚠ ${w}`);
}
if (errors.length > 0) {
  console.error(`\n오류 ${errors.length}건`);
  for (const e of errors) console.error(`  ✖ ${e}`);
  process.exit(1);
}
console.log("\n검증 통과");
