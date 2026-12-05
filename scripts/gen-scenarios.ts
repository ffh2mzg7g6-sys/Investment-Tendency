/**
 * 시나리오 JSON 생성기. `npm run gen:scenarios` (출력 폴더를 인자로 주면 그곳에 쓴다)
 *
 * 턴 수익률(r)·뉴스 배치는 아래 SPECS에 손으로 설계하고, 봉 모양·거래량·프리히스토리만 spec.seed 난수로 만든다.
 * 같은 SPECS에는 항상 같은 JSON이 나온다(결정적). data/scenarios/*.json을 덮어쓰므로
 * 시나리오 수치는 JSON이 아니라 여기서 고친 뒤 다시 생성한다.
 * 생성 후 반드시 `npm run validate`로 변동폭·신호 불일치·경로 쏠림을 확인한다.
 * 새 시나리오를 추가하면 data/scenarios/index.ts에도 등록한다.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { mulberry32 } from "@/utils/random";

type Sig = "positive" | "negative" | "uncertain";
const P = "positive" as const;
const N = "negative" as const;
const U = "uncertain" as const;

/** 공용 뉴스 문구. 같은 문구를 여러 시나리오에서 서로 다른 결과로 쓴다 */
const NEWS: Record<string, [string, Sig]> = {
  // 개별 기업
  contract: ["기업의 신규 공급 계약이 발표되었습니다.", P],
  earnBeat: ["분기 실적이 시장 예상보다 좋게 나왔습니다.", P],
  earnMiss: ["분기 실적이 시장 예상에 못 미쳤습니다.", N],
  partner: ["주요 고객사와의 협력을 넓힌다는 소식이 전해졌습니다.", P],
  launch: ["새 제품의 출시 일정이 공개되었습니다.", P],
  target: ["증권사들이 이 기업의 목표 가격을 올렸습니다.", P],
  profitTake: ["최근 많이 오른 만큼 이익을 챙기려는 매도 주문이 나오고 있습니다.", N],
  cost: ["원자재 가격이 올라 비용 부담이 커질 수 있다는 분석이 나왔습니다.", N],
  orderCut: ["주요 고객사의 주문이 줄었다는 소식이 전해졌습니다.", N],
  insiderSell: ["대주주가 보유 주식 일부를 팔았다는 공시가 나왔습니다.", N],
  volumeUp: ["거래량이 평소보다 크게 늘었습니다.", U],
  earnTomorrow: ["회사가 내일 실적 발표를 할 예정입니다.", U],
  newCeo: ["새 경영진이 선임되었다는 소식이 전해졌습니다.", U],
  lawsuit: ["기업이 특허 관련 소송에 휘말렸다는 소식이 전해졌습니다.", N],
  buyback: ["기업이 자기 주식을 사들이겠다고 발표했습니다.", P],
  // 시장 전체
  recovery: ["경기가 회복될 것이라는 기대감이 커지고 있습니다.", P],
  jobs: ["고용 지표가 예상보다 좋게 나왔습니다.", P],
  rateCutHope: ["중앙은행이 금리를 내릴 수 있다는 기대가 커졌습니다.", P],
  foreignBuy: ["해외 투자자들의 매수가 이어지고 있습니다.", P],
  exports: ["수출 실적이 지난달보다 늘었다는 발표가 나왔습니다.", P],
  sentiment: ["소비 심리 지표가 좋아졌습니다.", P],
  slowdown: ["경기가 둔화될 수 있다는 우려가 커지고 있습니다.", N],
  inflation: ["물가 상승률이 예상보다 높게 나왔습니다.", N],
  rateHike: ["금리가 더 오를 수 있다는 전망이 나왔습니다.", N],
  factory: ["제조업 경기 지표가 기준선 아래로 내려갔습니다.", N],
  foreignSell: ["해외 투자자들의 매도가 이어지고 있습니다.", N],
  dataTomorrow: ["내일 중요한 경제지표 발표가 예정되어 있습니다.", U],
  rateDecision: ["중앙은행의 금리 결정 발표를 앞두고 있습니다.", U],
  mixed: ["시장 참여자들의 의견이 엇갈리고 있습니다.", U],
  overseas: ["해외 시장의 가격 변동이 커지고 있습니다.", U],
  asExpected: ["발표된 수치가 시장 예상과 거의 같았습니다.", U],
  sectorActive: ["관련 업종 전체의 거래가 활발해졌습니다.", U],
};

type Type = "stock" | "leverage" | "inverse" | "volatility";
type Pool = "diagnosis" | "challenge" | "training";
type Pattern = "up" | "down" | "sideways" | "reversal" | "spike";

interface Spec {
  id: string;
  pool: Pool;
  type: Type;
  pattern: Pattern;
  title: string;
  description: string;
  difficulty: 1 | 2 | 3;
  assetName: string;
  /** turns[0] 종가 */
  base: number;
  /** 프리히스토리 봉당 평균 수익률 (앞쪽 10봉, 뒤쪽 10봉) */
  drift: [number, number];
  /** 프리히스토리 봉당 변동 크기 */
  noise: number;
  /** 턴 1..5 종가 수익률 (레버리지·인버스는 기초지수) */
  r: [number, number, number, number, number];
  /** 판단 시점 0..4의 뉴스 키 */
  news: [string[], string[], string[], string[], string[]];
  volume: number;
  seed: number;
}

const productType: Record<Type, string> = {
  stock: "개별 주식",
  leverage: "지수 2배 레버리지 상품",
  inverse: "지수 -1배 인버스 상품",
  volatility: "개별 주식",
};
const multiplier: Record<Type, 1 | 2 | -1> = { stock: 1, volatility: 1, leverage: 2, inverse: -1 };

const SPECS: Spec[] = [
  // ───────── 진단: 개별주 ─────────
  {
    id: "dx-stock-01", pool: "diagnosis", type: "stock", pattern: "up", difficulty: 1,
    title: "부품 기업의 발표 주간", assetName: "가상 부품기업 A",
    description: "계약·실적 호재로 오르다 마지막 턴에 호재 뉴스에도 밀리는 상승장",
    base: 24_500, drift: [0.001, 0.003], noise: 0.012, volume: 820_000, seed: 101,
    r: [0.06, -0.045, 0.07, 0.03, -0.05],
    news: [["contract"], ["profitTake"], ["earnBeat"], ["volumeUp", "target"], ["partner"]],
  },
  {
    id: "dx-stock-02", pool: "diagnosis", type: "stock", pattern: "sideways", difficulty: 2,
    title: "소재 기업의 발표 주간", assetName: "가상 소재기업 B",
    description: "호재와 악재가 번갈아 나오지만 가격은 제자리를 맴도는 횡보장. 뉴스와 반대로 움직이는 턴이 많다",
    base: 41_200, drift: [0.0, 0.0], noise: 0.011, volume: 540_000, seed: 102,
    r: [0.04, -0.05, 0.03, -0.035, 0.02],
    news: [["contract"], ["earnBeat"], ["cost"], ["mixed"], ["insiderSell"]],
  },
  {
    id: "dx-stock-03", pool: "diagnosis", type: "stock", pattern: "reversal", difficulty: 3,
    title: "식품 기업의 발표 주간", assetName: "가상 식품기업 C",
    description: "실적 부진으로 밀리다가 신제품 소식 이후 되돌아 오르는 반전장",
    base: 18_300, drift: [-0.002, -0.003], noise: 0.012, volume: 690_000, seed: 103,
    r: [-0.07, -0.05, 0.02, 0.09, 0.06],
    news: [["earnMiss"], ["contract"], ["newCeo"], ["launch", "volumeUp"], ["profitTake"]],
  },
  // ───────── 진단: 레버리지 ─────────
  {
    id: "dx-lev-01", pool: "diagnosis", type: "leverage", pattern: "up", difficulty: 1,
    title: "봄철 지수 시장", assetName: "가상지수 2배 상품",
    description: "경기 회복 기대로 오르는 추세장. 중간에 한 번 크게 밀린다",
    base: 2_150, drift: [0.0005, 0.002], noise: 0.006, volume: 3_400_000, seed: 201,
    r: [0.03, 0.025, -0.035, 0.04, -0.02],
    news: [["recovery"], ["jobs"], ["foreignBuy"], ["rateCutHope"], ["exports"]],
  },
  {
    id: "dx-lev-02", pool: "diagnosis", type: "leverage", pattern: "down", difficulty: 2,
    title: "여름철 지수 시장", assetName: "가상지수 2배 상품",
    description: "경기 둔화 우려로 내려가는 추세장. 중간 반등이 섞여 있다",
    base: 2_480, drift: [0.001, -0.001], noise: 0.006, volume: 3_100_000, seed: 202,
    r: [-0.03, 0.035, -0.045, 0.025, -0.025],
    news: [["slowdown"], ["recovery"], ["rateHike"], ["foreignSell", "dataTomorrow"], ["exports"]],
  },
  {
    id: "dx-lev-03", pool: "diagnosis", type: "leverage", pattern: "sideways", difficulty: 3,
    title: "가을철 지수 시장", assetName: "가상지수 2배 상품",
    description: "오르내림을 반복해 지수는 제자리인데 2배 상품은 손실이 나기 쉬운 횡보장",
    base: 1_870, drift: [0.0, 0.0], noise: 0.007, volume: 2_900_000, seed: 203,
    r: [0.04, -0.035, 0.03, -0.04, 0.01],
    news: [["rateCutHope"], ["jobs"], ["factory"], ["overseas"], ["inflation"]],
  },
  // ───────── 진단: 인버스 ─────────
  {
    id: "dx-inv-01", pool: "diagnosis", type: "inverse", pattern: "down", difficulty: 1,
    title: "1분기 말 지수 시장", assetName: "가상지수 인버스 상품",
    description: "고점을 만든 뒤 경제지표 부진으로 내려가는 하락 전환장",
    base: 2_630, drift: [0.003, 0.001], noise: 0.006, volume: 3_600_000, seed: 301,
    r: [-0.025, -0.04, 0.035, -0.03, 0.025],
    news: [["dataTomorrow"], ["factory"], ["slowdown"], ["rateHike"], ["foreignBuy"]],
  },
  {
    id: "dx-inv-02", pool: "diagnosis", type: "inverse", pattern: "reversal", difficulty: 2,
    title: "2분기 말 지수 시장", assetName: "가상지수 인버스 상품",
    description: "물가 부담으로 밀리다가 바닥을 찍고 반등하는 반전장",
    base: 2_310, drift: [0.0, -0.002], noise: 0.006, volume: 3_300_000, seed: 302,
    r: [-0.035, -0.02, 0.04, 0.03, -0.01],
    news: [["inflation"], ["slowdown"], ["rateHike"], ["sentiment"], ["recovery"]],
  },
  {
    id: "dx-inv-03", pool: "diagnosis", type: "inverse", pattern: "spike", difficulty: 3,
    title: "3분기 말 지수 시장", assetName: "가상지수 인버스 상품",
    description: "금리 결정을 전후로 크게 오르내리는 급등락장",
    base: 2_050, drift: [0.001, 0.0], noise: 0.008, volume: 3_800_000, seed: 303,
    r: [0.05, -0.07, 0.06, -0.05, 0.02],
    news: [["jobs"], ["rateDecision"], ["inflation"], ["rateCutHope"], ["overseas"]],
  },
  // ───────── 진단: 변동성 ─────────
  {
    id: "dx-vol-01", pool: "diagnosis", type: "volatility", pattern: "spike", difficulty: 2,
    title: "실적 발표를 앞둔 게임 기업", assetName: "가상 게임기업 D",
    description: "실적 발표 직후 급등했다가 곧바로 급락하는 이벤트 급등락장",
    base: 33_800, drift: [0.0, 0.001], noise: 0.014, volume: 1_150_000, seed: 401,
    r: [0.02, 0.15, -0.18, 0.07, -0.04],
    news: [["earnTomorrow"], ["earnBeat"], ["profitTake", "volumeUp"], ["target"], ["volumeUp", "partner"]],
  },
  {
    id: "dx-vol-02", pool: "diagnosis", type: "volatility", pattern: "reversal", difficulty: 3,
    title: "금리 발표를 앞둔 지수 시장", assetName: "가상지수 추종 상품",
    description: "금리 결정 전 불안으로 밀렸다가 결과 발표 후 크게 되돌리는 반전장",
    base: 12_400, drift: [0.0, -0.001], noise: 0.008, volume: 2_200_000, seed: 402,
    r: [-0.03, -0.06, 0.1, 0.04, -0.05],
    news: [["rateDecision"], ["rateHike"], ["asExpected"], ["rateCutHope"], ["sentiment"]],
  },
  {
    id: "dx-vol-03", pool: "diagnosis", type: "volatility", pattern: "down", difficulty: 2,
    title: "신제품 발표를 앞둔 가전 기업", assetName: "가상 가전기업 E",
    description: "신제품 기대로 오르다가 실적 발표에서 크게 무너지는 하락장",
    base: 56_700, drift: [0.001, 0.003], noise: 0.013, volume: 760_000, seed: 403,
    r: [0.06, -0.12, 0.07, -0.09, 0.04],
    news: [["launch"], ["earnTomorrow"], ["earnMiss"], ["orderCut"], ["mixed"]],
  },
  // ───────── 챌린지 ─────────
  {
    id: "ch-01", pool: "challenge", type: "stock", pattern: "down", difficulty: 2,
    title: "화학 기업의 한 주", assetName: "가상 화학기업 F",
    description: "비용 부담과 소송 이슈로 내려가는 하락장. 중간 반등이 있다",
    base: 47_900, drift: [0.001, -0.001], noise: 0.011, volume: 480_000, seed: 501,
    r: [-0.05, 0.055, -0.06, 0.04, -0.03],
    news: [["cost"], ["buyback"], ["lawsuit"], ["orderCut"], ["target"]],
  },
  {
    id: "ch-02", pool: "challenge", type: "leverage", pattern: "reversal", difficulty: 2,
    title: "겨울철 지수 시장", assetName: "가상지수 2배 상품",
    description: "하락 뒤 바닥을 다지고 오르는 반전장",
    base: 1_960, drift: [-0.001, -0.002], noise: 0.006, volume: 3_000_000, seed: 502,
    r: [-0.03, -0.025, 0.035, 0.03, -0.015],
    news: [["foreignSell"], ["rateCutHope"], ["dataTomorrow"], ["jobs"], ["sentiment"]],
  },
  {
    id: "ch-03", pool: "challenge", type: "inverse", pattern: "up", difficulty: 2,
    title: "연초 지수 시장", assetName: "가상지수 인버스 상품",
    description: "악재 뉴스에도 지수가 꾸준히 오르는 상승장. 인버스 보유가 불리하다",
    base: 2_210, drift: [0.0, 0.001], noise: 0.006, volume: 3_200_000, seed: 503,
    r: [0.025, -0.035, 0.03, -0.02, 0.025],
    news: [["slowdown"], ["foreignSell"], ["inflation"], ["exports"], ["mixed"]],
  },
  {
    id: "ch-04", pool: "challenge", type: "volatility", pattern: "spike", difficulty: 3,
    title: "임상 결과를 앞둔 바이오 기업", assetName: "가상 바이오기업 G",
    description: "발표를 전후로 하루하루 크게 출렁이는 급등락장",
    base: 21_600, drift: [0.0, 0.002], noise: 0.016, volume: 1_400_000, seed: 504,
    r: [0.1, -0.14, 0.08, -0.06, 0.12],
    news: [["volumeUp"], ["earnTomorrow"], ["mixed"], ["partner"], ["newCeo"]],
  },
  {
    id: "ch-05", pool: "challenge", type: "stock", pattern: "spike", difficulty: 2,
    title: "조선 기업의 한 주", assetName: "가상 조선기업 H",
    description: "수주 발표에 급등한 뒤 차익 매물로 밀리고 다시 출렁이는 급등락장",
    base: 15_800, drift: [0.0, 0.001], noise: 0.013, volume: 1_050_000, seed: 505,
    r: [0.12, -0.08, -0.05, 0.1, -0.06],
    news: [["contract"], ["profitTake"], ["target"], ["orderCut", "volumeUp"], ["sectorActive"]],
  },
  {
    id: "ch-06", pool: "challenge", type: "leverage", pattern: "sideways", difficulty: 1,
    title: "장마철 지수 시장", assetName: "가상지수 2배 상품",
    description: "작게 오르내리며 방향이 없는 횡보장",
    base: 2_340, drift: [0.0, 0.0], noise: 0.005, volume: 2_700_000, seed: 506,
    r: [0.02, -0.03, 0.025, -0.02, -0.01],
    news: [["exports"], ["mixed"], ["slowdown"], ["recovery"], ["asExpected"]],
  },
  {
    id: "ch-07", pool: "challenge", type: "inverse", pattern: "sideways", difficulty: 1,
    title: "연말 지수 시장", assetName: "가상지수 인버스 상품",
    description: "위험 신호와 완화 신호가 번갈아 나오는 횡보장",
    base: 2_520, drift: [0.001, 0.0], noise: 0.006, volume: 3_000_000, seed: 507,
    r: [-0.025, 0.02, -0.015, 0.03, -0.02],
    news: [["factory"], ["foreignSell"], ["sentiment"], ["rateHike"], ["recovery"]],
  },
  // ───────── 훈련 ─────────
  {
    id: "tr-stock-01", pool: "training", type: "stock", pattern: "up", difficulty: 1,
    title: "전자 기업 관찰 연습", assetName: "가상 전자기업 I",
    description: "실적과 계약 소식이 이어지는 상승장. 중간 조정이 한 번 있다",
    base: 28_900, drift: [0.001, 0.002], noise: 0.011, volume: 900_000, seed: 601,
    r: [0.05, -0.04, 0.06, -0.05, 0.045],
    news: [["earnBeat"], ["contract"], ["target", "partner"], ["newCeo"], ["buyback"]],
  },
  {
    id: "tr-stock-02", pool: "training", type: "stock", pattern: "reversal", difficulty: 2,
    title: "유통 기업 관찰 연습", assetName: "가상 유통기업 J",
    description: "오르다가 고점을 찍고 꺾이는 반전장",
    base: 36_400, drift: [0.001, 0.002], noise: 0.011, volume: 610_000, seed: 602,
    r: [0.06, 0.04, -0.08, -0.05, 0.02],
    news: [["buyback"], ["sectorActive"], ["insiderSell"], ["launch"], ["orderCut"]],
  },
  {
    id: "tr-lev-01", pool: "training", type: "leverage", pattern: "down", difficulty: 1,
    title: "추세 판단 연습 1", assetName: "가상지수 2배 상품",
    description: "해외 매도와 경기 우려로 내려가는 하락장",
    base: 2_270, drift: [0.0, -0.001], noise: 0.006, volume: 3_000_000, seed: 701,
    r: [-0.025, 0.035, -0.04, 0.03, -0.03],
    news: [["foreignSell"], ["slowdown"], ["exports"], ["sentiment"], ["factory"]],
  },
  {
    id: "tr-lev-02", pool: "training", type: "leverage", pattern: "spike", difficulty: 3,
    title: "추세 판단 연습 2", assetName: "가상지수 2배 상품",
    description: "하루 단위로 크게 오르내리는 급등락장. 2배 상품의 변동성 끌림을 체험한다",
    base: 2_080, drift: [0.0, 0.0], noise: 0.008, volume: 3_500_000, seed: 702,
    r: [0.06, -0.07, 0.05, -0.06, 0.04],
    news: [["rateCutHope"], ["jobs"], ["foreignSell"], ["overseas"], ["inflation"]],
  },
  {
    id: "tr-inv-01", pool: "training", type: "inverse", pattern: "down", difficulty: 1,
    title: "위험 관리 연습 1", assetName: "가상지수 인버스 상품",
    description: "제조업 부진과 금리 우려로 내려가는 하락장",
    base: 2_590, drift: [0.002, 0.0], noise: 0.006, volume: 3_300_000, seed: 801,
    r: [-0.03, 0.025, -0.04, -0.02, 0.03],
    news: [["factory"], ["jobs"], ["rateHike"], ["mixed"], ["slowdown"]],
  },
  {
    id: "tr-inv-02", pool: "training", type: "inverse", pattern: "reversal", difficulty: 2,
    title: "위험 관리 연습 2", assetName: "가상지수 인버스 상품",
    description: "오르다가 고점을 만들고 하락으로 돌아서는 반전장",
    base: 2_400, drift: [0.001, 0.002], noise: 0.006, volume: 3_100_000, seed: 802,
    r: [0.02, 0.03, -0.04, -0.035, 0.015],
    news: [["recovery"], ["inflation"], ["foreignBuy"], ["dataTomorrow"], ["foreignSell"]],
  },
  {
    id: "tr-vol-01", pool: "training", type: "volatility", pattern: "spike", difficulty: 3,
    title: "타이밍 연습 1", assetName: "가상 반도체기업 K",
    description: "실적 발표 전후로 급락·급등이 이어지는 급등락장",
    base: 44_300, drift: [0.0, 0.001], noise: 0.015, volume: 1_300_000, seed: 901,
    r: [-0.12, 0.16, -0.05, 0.09, -0.1],
    news: [["earnTomorrow"], ["earnMiss"], ["target"], ["volumeUp"], ["buyback"]],
  },
  {
    id: "tr-vol-02", pool: "training", type: "volatility", pattern: "sideways", difficulty: 2,
    title: "타이밍 연습 2", assetName: "가상지수 추종 상품",
    description: "경제지표 발표마다 크게 흔들리지만 제자리로 돌아오는 횡보장",
    base: 11_800, drift: [0.0, 0.0], noise: 0.008, volume: 2_000_000, seed: 902,
    r: [0.07, -0.08, 0.06, -0.07, 0.03],
    news: [["dataTomorrow"], ["jobs"], ["inflation", "asExpected"], ["rateHike"], ["rateDecision"]],
  },
];

interface Bar { open: number; high: number; low: number; close: number; volume: number }

function build(spec: Spec) {
  const rng = mulberry32(spec.seed);
  const u = () => rng();
  const isIndex = spec.type === "leverage" || spec.type === "inverse";
  const decimals = isIndex ? 2 : 0;
  const rp = (x: number) => Number(x.toFixed(decimals));
  const wickScale = isIndex ? 0.004 : 0.008;

  const mkBar = (open: number, close: number, volFactor: number, wick: number): Bar => {
    const o = rp(open);
    const c = rp(close);
    let h = rp(Math.max(o, c) * (1 + u() * wick + wick * 0.2));
    let l = rp(Math.min(o, c) * (1 - u() * wick - wick * 0.2));
    if (h < Math.max(o, c)) h = Math.max(o, c);
    if (l > Math.min(o, c)) l = Math.min(o, c);
    return { open: o, high: h, low: l, close: c, volume: Math.round(spec.volume * volFactor / 100) * 100 };
  };

  // turns[0]: 시가는 직전 종가 근처
  const t0Move = (u() - 0.5) * spec.noise;
  const t0Open = spec.base / (1 + t0Move);
  const turns: Bar[] = [mkBar(t0Open, spec.base, 0.9 + u() * 0.3, wickScale)];

  // 프리히스토리: turns[0] 시가에서 거꾸로 거슬러 만든다
  const preCloses: number[] = new Array(20);
  let next = t0Open;
  for (let k = 19; k >= 0; k -= 1) {
    const drift = k < 10 ? spec.drift[0] : spec.drift[1];
    const g = drift + (u() - 0.5) * 2 * spec.noise;
    preCloses[k] = next / (1 + g);
    next = preCloses[k]!;
  }
  const preHistory: Bar[] = preCloses.map((close, k) => {
    const prevClose = k === 0 ? close * (1 + (u() - 0.5) * spec.noise) : preCloses[k - 1]!;
    const open = prevClose * (1 + (u() - 0.5) * spec.noise * 0.3);
    const ret = Math.abs(close / prevClose - 1);
    return mkBar(open, close, 0.75 + u() * 0.4 + ret * 8, wickScale * 0.8);
  });
  // 프리히스토리 마지막 종가 = turns[0] 시가가 되도록 맞춘다
  preHistory[19]!.close = rp(t0Open);
  const last = preHistory[19]!;
  last.high = Math.max(last.high, last.open, last.close);
  last.low = Math.min(last.low, last.open, last.close);

  let prev = spec.base;
  spec.r.forEach((r) => {
    const close = prev * (1 + r);
    const gap = r * (0.15 + u() * 0.35);
    const open = prev * (1 + gap);
    const wick = wickScale * (1 + Math.abs(r) * 15);
    turns.push(mkBar(open, close, 0.9 + u() * 0.3 + Math.abs(r) * 10, wick));
    prev = turns[turns.length - 1]!.close;
  });

  const withNews = turns.map((bar, i) => ({
    ...bar,
    news:
      i < 5
        ? spec.news[i]!.map((key, j) => {
            const entry = NEWS[key];
            if (!entry) throw new Error(`unknown news key ${key}`);
            return { id: `${spec.id}-t${i}-n${j + 1}`, text: entry[0], signal: entry[1] };
          })
        : [],
  }));

  const series = { preHistory, turns: withNews };
  return {
    scenarioId: spec.id,
    scenarioVersion: 1,
    scenarioType: spec.type,
    pool: spec.pool,
    title: spec.title,
    description: spec.description,
    difficulty: spec.difficulty,
    pattern: spec.pattern,
    assetName: spec.assetName,
    productType: productType[spec.type],
    leverageMultiplier: multiplier[spec.type],
    ...(isIndex ? { underlying: series } : series),
    variation: { min: 0.8, max: 1.2 },
  };
}

/** JSON: 봉·뉴스 하나를 한 줄로 */
function format(obj: Record<string, unknown>): string {
  const inline = (v: unknown) => JSON.stringify(v).replace(/":/g, '": ').replace(/,"/g, ', "').replace(/^\{/, "{ ").replace(/\}$/, " }");
  const series = (s: { preHistory: Bar[]; turns: (Bar & { news: unknown[] })[] }, ind: string) => {
    const pre = s.preHistory.map((b) => `${ind}    ${inline(b)}`).join(",\n");
    const turns = s.turns
      .map(({ news, ...bar }) => {
        const head = inline(bar).replace(/ \}$/, ",");
        if (news.length === 0) return `${ind}    ${head} "news": [] }`;
        const items = news.map((n) => `${ind}        ${inline(n)}`).join(",\n");
        return `${ind}    ${head}\n${ind}      "news": [\n${items}\n${ind}      ]\n${ind}    }`;
      })
      .join(",\n");
    return `"preHistory": [\n${pre}\n${ind}  ],\n${ind}  "turns": [\n${turns}\n${ind}  ]`;
  };
  const lines: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (k === "preHistory") continue;
    if (k === "turns") {
      lines.push(`  ${series(obj as never, "")}`);
    } else if (k === "underlying") {
      lines.push(`  "underlying": {\n    ${series(v as never, "  ")}\n  }`);
    } else {
      lines.push(`  ${JSON.stringify(k)}: ${k === "variation" ? inline(v) : JSON.stringify(v)}`);
    }
  }
  return `{\n${lines.join(",\n")}\n}`;
}

const outDir = process.argv[2] ?? fileURLToPath(new URL("../data/scenarios", import.meta.url));
mkdirSync(outDir, { recursive: true });
for (const spec of SPECS) {
  writeFileSync(`${outDir}/${spec.id}.json`, format(build(spec)) + "\n", "utf8");
}
console.log(`wrote ${SPECS.length} scenarios`);
