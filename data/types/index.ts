/**
 * 투자 성향 유형 (SPEC 2장). 새 유형은 이 배열에 항목을 추가해 늘린다.
 * 배열 순서가 유형 번호 순서이며, 동점 표시 순서에도 쓴다.
 */
import { palette } from "@/config/theme";
import type { TypeCode } from "@/types/assessment";
import type { ScenarioType } from "@/types/scenario";

export interface InvestmentType {
  code: TypeCode;
  /** TYPE 01 → 1 */
  number: number;
  name: string;
  englishName: string;
  category: string;
  coreAbility: string;
  color: { solid: string; tint: string };
  /** Lucide 아이콘 이름 */
  icon: string;
  /** 평가 라운드 번호 */
  round: number;
  /** 이 유형을 평가하는 시나리오 유형 */
  scenarioType: ScenarioType;
  description: string;
}

export const INVESTMENT_TYPES: readonly InvestmentType[] = [
  {
    code: "TYPE_01",
    number: 1,
    name: "기회 발굴가",
    englishName: "Stock Picker",
    category: "개별주형",
    coreAbility: "기업 실적·이슈 해석, 종목 상승 기회 포착",
    color: { solid: palette.blue.solid, tint: palette.blue.tint },
    icon: "TrendingUp",
    round: 1,
    scenarioType: "stock",
    description: "기업과 시장의 변화를 관찰하고 개별 종목에서 기회를 발견하는 유형",
  },
  {
    code: "TYPE_02",
    number: 2,
    name: "추세 포착가",
    englishName: "Trend Rider",
    category: "레버리지형",
    coreAbility: "시장 방향성 판단, 추세 진입·청산",
    color: { solid: palette.orange.solid, tint: palette.orange.tint },
    icon: "Zap",
    round: 2,
    scenarioType: "leverage",
    description: "시장의 방향성과 추세 변화를 빠르게 파악하는 유형",
  },
  {
    code: "TYPE_03",
    number: 3,
    name: "위기 전략가",
    englishName: "Risk Controller",
    category: "인버스·방어형",
    coreAbility: "하락 신호 포착, 위험 관리, 자금 방어",
    color: { solid: palette.green.solid, tint: palette.green.tint },
    icon: "Shield",
    round: 3,
    scenarioType: "inverse",
    description: "불확실한 시장에서 위험을 관리하고 대응 기회를 발견하는 유형",
  },
  {
    code: "TYPE_04",
    number: 4,
    name: "타이밍 헌터",
    englishName: "Volatility Hunter",
    category: "변동성형",
    coreAbility: "단기 변동 대응, 매수·매도 타이밍",
    color: { solid: palette.purple.solid, tint: palette.purple.tint },
    icon: "Activity",
    round: 4,
    scenarioType: "volatility",
    description: "빠르게 변하는 시장에서 적절한 진입과 청산 시점을 탐색하는 유형",
  },
];

export function getInvestmentType(code: TypeCode): InvestmentType {
  const found = INVESTMENT_TYPES.find((t) => t.code === code);
  if (!found) throw new Error(`알 수 없는 유형이에요: ${code}`);
  return found;
}

export function typeForScenario(scenarioType: ScenarioType): InvestmentType {
  const found = INVESTMENT_TYPES.find((t) => t.scenarioType === scenarioType);
  if (!found) throw new Error(`시나리오 유형에 맞는 투자 유형이 없어요: ${scenarioType}`);
  return found;
}
