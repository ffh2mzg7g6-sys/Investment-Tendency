import { describe, expect, it } from "vitest";
import { assessmentConfig } from "@/config/assessment";
import { monetizationConfig } from "@/config/monetization";
import { tradingConfig } from "@/config/trading";
import { isNavHidden, isTabActive, normalizePath } from "@/config/navigation";
import { DISCLAIMER_TEXT } from "@/data/copy/safety";

describe("config/trading", () => {
  it("초기 자금 30,000,000원, 수수료 0.05%", () => {
    expect(tradingConfig.initialCapital).toBe(30_000_000);
    expect(tradingConfig.feeRate).toBe(0.0005);
  });
});

describe("config/assessment", () => {
  it("가중치 0.5 / 0.3 / 0.2, 합계 1", () => {
    const { return: r, risk, timing } = assessmentConfig.weights;
    expect([r, risk, timing]).toEqual([0.5, 0.3, 0.2]);
    expect(r + risk + timing).toBeCloseTo(1, 10);
  });

  it("노출 범위 0.2 / 0.3, 데이터 부족 기준 0.2", () => {
    expect(assessmentConfig.exposureBand.primary).toBe(0.2);
    expect(assessmentConfig.exposureBand.expanded).toBe(0.3);
    expect(assessmentConfig.exposureBand.minPathsInBand).toBe(30);
    expect(assessmentConfig.insufficientDataAvgWeight).toBe(0.2);
  });
});

describe("config/monetization", () => {
  it("가격 500원, 무료 재진단 0회", () => {
    expect(monetizationConfig.price).toBe(500);
    expect(monetizationConfig.freeRetakes).toBe(0);
  });
});

describe("config/navigation", () => {
  it("trailingSlash 경로도 같은 탭으로 인식한다", () => {
    expect(normalizePath("/test/")).toBe("/test");
    expect(normalizePath("/")).toBe("/");
    expect(isTabActive("/", "/")).toBe(true);
    expect(isTabActive("/", "/test/")).toBe(false);
    expect(isTabActive("/test", "/test/")).toBe(true);
    expect(isTabActive("/league", "/training/")).toBe(false);
  });

  it("플레이 화면에서만 네비를 숨긴다", () => {
    expect(isNavHidden("/play/")).toBe(true);
    expect(isNavHidden("/test/")).toBe(false);
    expect(isNavHidden("/")).toBe(false);
  });
});

describe("안전 안내 문구 (SPEC 18장)", () => {
  it("원문과 같다", () => {
    expect(DISCLAIMER_TEXT).toBe(
      "본 서비스는 가상의 시장 환경을 활용한 투자 행동 시뮬레이션 및 교육용 서비스입니다. 분석 결과는 실제 투자 성과나 특정 금융상품의 적합성을 보장하지 않으며, 투자 자문 또는 금융상품 매매 추천을 제공하지 않습니다.",
    );
  });
});
