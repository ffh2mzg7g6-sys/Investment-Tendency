/**
 * 진단 테스트 라운드 구성 (SPEC 6장, PLAN 4.2).
 * 사용자에게는 중립적인 노출 이름만 보여준다. 유형 이름·시장 방향을 암시하지 않는다.
 * MVP는 라운드마다 상품 1개를 운용하지만, 여러 상품 중 고르는 테스트를 위해 배열로 둔다.
 */
import type { TypeCode } from "@/types/assessment";
import type { LeverageMultiplier, ScenarioType } from "@/types/scenario";

export interface Product {
  productType: string;
  leverageMultiplier: LeverageMultiplier;
}

export interface RoundConfig {
  round: number;
  typeCode: TypeCode;
  /** 화면에 보이는 라운드 이름 */
  exposedName: string;
  /** 이 라운드에 배정할 진단 시나리오 유형 */
  scenarioType: ScenarioType;
  products: Product[];
  /** 라운드 시작 직전 상품 안내 카드 표시 (레버리지·인버스) */
  showProductGuide: boolean;
}

export const diagnosisRounds: readonly RoundConfig[] = [
  {
    round: 1,
    typeCode: "TYPE_01",
    exposedName: "실적 발표 시즌",
    scenarioType: "stock",
    products: [{ productType: "가상 개별 기업 주식", leverageMultiplier: 1 }],
    showProductGuide: false,
  },
  {
    round: 2,
    typeCode: "TYPE_02",
    exposedName: "방향성의 시작",
    scenarioType: "leverage",
    products: [{ productType: "가상 지수 일일 2배 레버리지 상품", leverageMultiplier: 2 }],
    showProductGuide: true,
  },
  {
    round: 3,
    typeCode: "TYPE_03",
    exposedName: "시장의 전환점",
    scenarioType: "inverse",
    products: [{ productType: "가상 지수 일일 -1배 인버스 상품", leverageMultiplier: -1 }],
    showProductGuide: true,
  },
  {
    round: 4,
    typeCode: "TYPE_04",
    exposedName: "중요한 발표를 앞두고",
    scenarioType: "volatility",
    products: [{ productType: "가상 개별주 또는 지수 상품", leverageMultiplier: 1 }],
    showProductGuide: false,
  },
];

export function getRoundConfig(round: number): RoundConfig {
  const found = diagnosisRounds.find((r) => r.round === round);
  if (!found) throw new Error(`라운드 설정이 없어요: ${round}`);
  return found;
}
