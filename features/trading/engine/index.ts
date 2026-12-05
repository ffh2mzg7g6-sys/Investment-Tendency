export { defaultEngineConfig, engineConfigFor } from "./config";
export { TradingError, type TradingErrorCode } from "./errors";
export { capIndexMoves, deriveLeveragedSeries } from "./leverage";
export {
  calcMaxDrawdownPct,
  calcPositionValue,
  calcReturnPct,
  calcTotalEquity,
  calcUnrealizedPnl,
  calcWeight,
} from "./metrics";
export { applyAction, calcBuyQty, calcFee, getAvailableActions, quoteAction, type ApplyContext } from "./order";
export { resolveScenario } from "./resolve";
export { advanceTurn, createRoundState, settleRound, type CreateRoundOptions } from "./round";
export { simulatePath, type SimulateOptions } from "./simulate";
export { scaleBar, varySeries } from "./variation";
