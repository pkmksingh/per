export type MarketState = "live" | "closed";

export type PcrBias = "bullish" | "bearish" | "neutral";

export type BuildupType =
  | "Long Buildup"
  | "Short Buildup"
  | "Short Covering"
  | "Long Unwinding"
  | "Neutral";

export type OptionLeg = {
  ltp: number;
  change: number;
  changePct: number;
  oi: number;
  oiChange: number;
  volume: number;
  buildup: BuildupType;
};

export type StrikeRow = {
  strike: number;
  isAtm: boolean;
  pcr: number | null;
  call: OptionLeg;
  put: OptionLeg;
};

export type InstitutionalStance =
  | "Strong Bullish"
  | "Moderate Bullish"
  | "Neutral / Rangebound"
  | "Moderate Bearish"
  | "Strong Bearish";

export type InstitutionalAnalysis = {
  stance: InstitutionalStance;
  score: number; // -100 (extreme bearish) to +100 (extreme bullish)
  predictedExpiry: number; // Pin strike prediction (e.g. 22700)
  expectedRange: {
    min: number;
    max: number;
    width: number;
  };
  priceTarget: {
    direction: "Upward" | "Downward" | "Rangebound";
    targetStrike: number;
    ptsDelta: number;
    rationale: string;
  };
  oiCenter: number; // OI-weighted equilibrium strike
  supportWall: {
    strike: number;
    oi: number;
    oiChange: number;
    label: string;
  };
  resistanceWall: {
    strike: number;
    oi: number;
    oiChange: number;
    label: string;
  };
  freshBuildUp: {
    callAdditionStrike: number;
    callAdditionOi: number;
    putAdditionStrike: number;
    putAdditionOi: number;
    totalCallOiAdded: number;
    totalPutOiAdded: number;
    verdict: string;
  };
  trappedStatus: {
    trapped: "Calls" | "Puts" | "None";
    description: string;
  };
  confidence: "High" | "Moderate" | "Low";
  summary: string;
};

export type AtmStraddle = {
  atmStrike: number;
  callLtp: number;
  putLtp: number;
  straddlePrice: number;
  upperBreak: number;
  lowerBreak: number;
  impliedMovePct: number;
  combinedLotCost: number;
};

export type SmartMoneyAlert = {
  id: string;
  type: "volume_spurt" | "oi_acceleration" | "writer_squeeze" | "unwinding_panic";
  title: string;
  description: string;
  strike: number;
  side: "CE" | "PE" | "Both";
  severity: "info" | "warning" | "critical";
  metric: string;
};

export type IntradaySignalType =
  | "STRONG_BUY_CE"
  | "BUY_CE_DIP"
  | "STRONG_BUY_PE"
  | "BUY_PE_RALLY"
  | "SCALP_REVERSAL"
  | "NO_TRADE_RANGE";

export type TradeExecutionMode = "scalp" | "trend";

export type ConfluenceCheck = {
  id: string;
  name: string;
  passed: boolean;
  value: string;
  weight: number;
  details: string;
};

export type PivotLevels = {
  r2: number;
  r1: number;
  pivot: number;
  s1: number;
  s2: number;
  vwapEstimate: number;
};

export type LiveIntradaySignal = {
  id: string;
  type: IntradaySignalType;
  mode: TradeExecutionMode;
  symbol: string;
  strike: number;
  optionType: "CE" | "PE";
  action: string;
  entryMin: number;
  entryMax: number;
  currentOptionPrice: number;
  stopLoss: number;
  target1: number;
  target2: number;
  riskPoints: number;
  target1Points: number;
  target2Points: number;
  riskReward: string;
  maxRiskPerLot: number;
  target1ProfitPerLot: number;
  target2ProfitPerLot: number;
  status: "READY" | "ACTIVE" | "TARGET_1_HIT" | "TARGET_2_HIT" | "STOPPED_OUT";
  triggerCondition: string;
  exitAdvice: string;
  confluenceScore: number;
  generatedAt: number;
};

export type IntradayPrediction = {
  accuracyScore: number;
  overallBias:
    | "Strong Bullish"
    | "Moderate Bullish"
    | "Neutral / Chop"
    | "Moderate Bearish"
    | "Strong Bearish";
  pcrVelocity: number;
  pcrVelocityLabel:
    | "Rapidly Rising"
    | "Gradually Rising"
    | "Flat"
    | "Gradually Falling"
    | "Rapidly Falling";
  atmOiNetBias:
    | "Heavy Put Writing (Bullish)"
    | "Heavy Call Writing (Bearish)"
    | "Balanced Two-Way Flow";
  netAtmOiDelta: number;
  confluenceChecks: ConfluenceCheck[];
  confluenceScore: number;
  pivotLevels: PivotLevels;
  fakeoutWarning: string | null;
  activeSignals: {
    scalp: LiveIntradaySignal;
    trend: LiveIntradaySignal;
  };
};

export type TradeSetupPlan = {
  side: "CE" | "PE";
  strike: number;
  action: string;
  entryPrice: number;
  entryRule: string;
  stopLoss: number;
  slRiskPoints: number;
  maxRiskPerLot: number;
  target1: number;
  target1Points: number;
  target1ProfitPerLot: number;
  target2: number;
  target2Points: number;
  target2ProfitPerLot: number;
  riskRewardRatio: string;
  trailingRule: string;
};

export type PredictionFactor = {
  name: string;
  weightPct: number;
  impact: "Bullish" | "Bearish" | "Neutral";
  metricValue: string;
  rationale: string;
};

export type RealtimePricePrediction = {
  predictedTarget: number;
  direction: "Bullish" | "Bearish" | "Rangebound / Pinning";
  targetStrike: number;
  movePoints: number;
  movePct: number;
  confidence: number;
  timeframe: string;
  expectedCorridor: {
    low: number;
    high: number;
    width: number;
  };
  magneticCenter: number;
  supportFloor: {
    strike: number;
    oi: number;
    oiChange: number;
    volume: number;
  };
  resistanceCeiling: {
    strike: number;
    oi: number;
    oiChange: number;
    volume: number;
  };
  breakoutTrigger: {
    strike: number;
    condition: string;
    targetOnBreak: number;
    scenario: "Call Squeeze Rally" | "Put Unwinding Breakdown" | "Range Consolidation";
  };
  metrics: {
    volumePcr: number | null;
    oiPcr: number | null;
    netDeltaOi: number;
    volumeVelocityRatio: number;
    institutionalFlowBias:
      | "Aggressive Put Writing (Support)"
      | "Aggressive Call Writing (Resistance)"
      | "Neutral Two-Way Flow";
  };
  factors: PredictionFactor[];
  researchSummary: string;
};

export type SessionTimeWindow =
  | "morning_power_hour"
  | "morning_transition"
  | "midday_theta_trap"
  | "european_open"
  | "afternoon_gamma_wave"
  | "market_closed";

export type SessionWindowInfo = {
  id: SessionTimeWindow;
  label: string;
  badge: string;
  thetaHazardLevel: "Low (Momentum Cushion)" | "Moderate" | "Severe (Theta Hazard)";
  tradingAdvice: string;
  favorableStrategies: OptionBuyingStrategyId[];
};

export type OptionBuyingStrategyId =
  | "gamma_squeeze"
  | "vwap_pullback"
  | "orb_breakout"
  | "momentum_trend";

export type OptionBuyingStrategy = {
  id: OptionBuyingStrategyId;
  name: string;
  tagline: string;
  expectedWinRate: string;
  riskRewardRatio: string;
  status: "ACTIVE_SIGNAL" | "ARMED_WATCHING" | "BLOCKED_NO_EDGE";
  statusReason: string;
  qualityScore: number;
  direction: "CE" | "PE" | "NEUTRAL";
  recommendedOption: {
    strike: number;
    type: "CE" | "PE";
    ltp: number;
    deltaEst: number;
    moneyness: "ITM" | "ATM" | "OTM";
    intrinsicValue: number;
    timeValue: number;
    capitalPerLot: number;
  };
  entryZone: { min: number; max: number };
  stopLoss: number;
  slRiskPoints: number;
  maxRiskPerLot: number;
  target1: number;
  target1Points: number;
  target1ProfitPerLot: number;
  target2: number;
  target2Points: number;
  target2ProfitPerLot: number;
  expectedValuePerLot: number;
  expectedValueRatio: number;
  thetaRisk: "Low (Intrinsic Cushion)" | "Moderate" | "Extreme (Theta Hazard)";
  entryTrigger: string;
  exitRule: string;
  confluenceFactors: Array<{ factor: string; passed: boolean; value: string }>;
};

export type PcrSnapshot = {
  symbol: string;
  companyName?: string;
  spot: number;
  change: number;
  changePct: number;
  open: number;
  high: number;
  low: number;
  prevClose: number | null;
  expiry: string;
  expiryDates: string[];
  dteDays: number;
  isExpiryDay: boolean;
  lotSize: number;
  fetchedAt: number;
  dataAt: number;
  market: MarketState;
  sessionWindow: SessionWindowInfo;
  chainPcr: number | null;
  chainPcrVolume: number | null;
  windowPcr: number | null;
  windowPcrVolume: number | null;
  totalCallOi: number;
  totalPutOi: number;
  windowCallOi: number;
  windowPutOi: number;
  maxPain: number | null;
  maxCallOiStrike: number | null;
  maxPutOiStrike: number | null;
  strikes: StrikeRow[];
  bias: PcrBias;
  institutional: InstitutionalAnalysis;
  straddle: AtmStraddle;
  smartMoneyAlerts: SmartMoneyAlert[];
  tradeSetup: TradeSetupPlan;
  intraday: IntradayPrediction;
  pricePrediction: RealtimePricePrediction;
  optionBuyingStrategies: OptionBuyingStrategy[];
  activeBuyingStrategy: OptionBuyingStrategy;
};

export type PcrResult =
  | { ok: true; snapshot: PcrSnapshot }
  | { ok: false; error: string; fetchedAt: number };

