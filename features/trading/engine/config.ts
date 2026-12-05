import { tradingConfig } from "@/config/trading";
import type { EngineConfig } from "@/types/trading";

export const defaultEngineConfig: EngineConfig = {
  feeRate: tradingConfig.feeRate,
  buyHalfRatio: tradingConfig.buyHalfRatio,
  sellHalfRatio: tradingConfig.sellHalfRatio,
};

/** 시나리오 수수료율을 반영한 엔진 설정 */
export function engineConfigFor(scenario: { feeRate: number }): EngineConfig {
  return { ...defaultEngineConfig, feeRate: scenario.feeRate };
}
