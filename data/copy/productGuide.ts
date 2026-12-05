/**
 * 상품 안내 카드 문구 (SPEC 6장 "상품 안내 카드", 18장).
 * 상품 구조와 손실 위험만 설명한다. 시장 방향(오를지·내릴지)은 암시하지 않는다.
 */
import type { LeverageMultiplier } from "@/types/scenario";

export interface ProductGuide {
  title: string;
  /** 상품 구조 */
  structure: string;
  /** 손실 위험 (변동성 끌림, 장기 보유 시 괴리) */
  risks: string[];
}

export const productGuides: Partial<Record<LeverageMultiplier, ProductGuide>> = {
  2: {
    title: "2배 레버리지 상품",
    structure: "이 상품은 가상 지수의 하루 수익률을 2배로 따라가요. 지수가 1% 움직이면 상품은 약 2% 움직여요.",
    risks: [
      "오를 때도 내릴 때도 지수보다 2배 크게 움직여요.",
      "지수가 오르내림을 반복하면 지수가 제자리여도 손실이 날 수 있어요.",
      "오래 들고 있을수록 지수 수익률의 2배와 차이가 커질 수 있어요.",
    ],
  },
  [-1]: {
    title: "-1배 인버스 상품",
    structure: "이 상품은 가상 지수의 하루 수익률을 반대로 따라가요. 지수가 1% 움직이면 상품은 반대 방향으로 약 1% 움직여요.",
    risks: [
      "지수와 반대로 움직이므로 지수가 오르는 날에는 손실이 나요.",
      "지수가 오르내림을 반복하면 지수가 제자리여도 손실이 날 수 있어요.",
      "오래 들고 있을수록 지수 수익률의 반대와 차이가 커질 수 있어요.",
    ],
  },
};

export function getProductGuide(multiplier: LeverageMultiplier): ProductGuide | null {
  return productGuides[multiplier] ?? null;
}
