import type {
  AtmStraddle,
  BuildupType,
  ConfluenceCheck,
  InstitutionalAnalysis,
  InstitutionalStance,
  IntradayPrediction,
  LiveIntradaySignal,
  OptionBuyingStrategy,
  OptionBuyingStrategyId,
  OptionLeg,
  PcrBias,
  PcrSnapshot,
  PivotLevels,
  PredictionFactor,
  RealtimePricePrediction,
  SessionTimeWindow,
  SessionWindowInfo,
  SmartMoneyAlert,
  StrikeRow,
  TradeSetupPlan,
} from "./types";
import { fmtOi, fmtSpot } from "./format";

const WINDOW = 10;
const IST = "Asia/Kolkata";

export type RawLeg = {
  ltp?: number;
  dayChange?: number;
  dayChangePerc?: number;
  openInterest?: number;
  prevOpenInterest?: number;
  volume?: number;
};

export type RawStrike = {
  strike: number;
  call: RawLeg | null;
  put: RawLeg | null;
};

function ratio(num: number, den: number): number | null {
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return null;
  return num / den;
}

export function classifyBuildup(change: number, oiChange: number): BuildupType {
  if (Math.abs(oiChange) < 1) return "Neutral";
  if (change > 0 && oiChange > 0) return "Long Buildup";
  if (change < 0 && oiChange > 0) return "Short Buildup";
  if (change > 0 && oiChange < 0) return "Short Covering";
  if (change < 0 && oiChange < 0) return "Long Unwinding";
  return "Neutral";
}

function leg(raw: RawLeg | null): OptionLeg {
  const ltp = raw?.ltp ?? 0;
  const change = raw?.dayChange ?? 0;
  const changePct = raw?.dayChangePerc ?? 0;
  const oi = raw?.openInterest ?? 0;
  const prev = raw?.prevOpenInterest ?? oi;
  const oiChange = oi - prev;
  const volume = raw?.volume ?? 0;
  return {
    ltp,
    change,
    changePct,
    oi,
    oiChange,
    volume,
    buildup: classifyBuildup(change, oiChange),
  };
}

export function detectStrikeStep(rows: RawStrike[], defaultStep = 50): number {
  const sorted = [...new Set(rows.map((r) => r.strike))].sort((a, b) => a - b);
  if (sorted.length < 2) return defaultStep;
  let minDiff = Number.POSITIVE_INFINITY;
  for (let i = 1; i < sorted.length; i++) {
    const diff = sorted[i] - sorted[i - 1];
    if (diff > 0 && diff < minDiff) minDiff = diff;
  }
  return Number.isFinite(minDiff) && minDiff > 0 ? minDiff : defaultStep;
}

export function pickWindow(strikes: number[], spot: number, size = WINDOW): number[] {
  const unique = [...new Set(strikes)].sort((a, b) => a - b);
  if (unique.length <= size) return unique;
  let atmIdx = 0;
  let best = Number.POSITIVE_INFINITY;
  unique.forEach((s, i) => {
    const d = Math.abs(s - spot);
    if (d < best) {
      best = d;
      atmIdx = i;
    }
  });
  const below = Math.floor((size - 1) / 2);
  let start = atmIdx - below;
  let end = start + size;
  if (start < 0) {
    start = 0;
    end = size;
  }
  if (end > unique.length) {
    end = unique.length;
    start = Math.max(0, end - size);
  }
  return unique.slice(start, end);
}

export function maxPainStrike(rows: RawStrike[]): number | null {
  const strikes = rows.map((r) => r.strike);
  if (strikes.length === 0) return null;
  let totalOi = 0;
  for (const row of rows) {
    totalOi += (row.call?.openInterest ?? 0) + (row.put?.openInterest ?? 0);
  }
  if (totalOi === 0) return null;

  let bestStrike = strikes[0]!;
  let bestPain = Number.POSITIVE_INFINITY;
  for (const expiry of strikes) {
    let pain = 0;
    for (const row of rows) {
      const ce = row.call?.openInterest ?? 0;
      const pe = row.put?.openInterest ?? 0;
      pain += ce * Math.max(0, expiry - row.strike) + pe * Math.max(0, row.strike - expiry);
    }
    if (pain < bestPain) {
      bestPain = pain;
      bestStrike = expiry;
    }
  }
  return bestStrike;
}

export function pcrBias(pcr: number | null): PcrBias {
  if (pcr == null) return "neutral";
  if (pcr >= 1.2) return "bullish";
  if (pcr <= 0.7) return "bearish";
  return "neutral";
}

export function sessionState(dataAt: number, now = Date.now()): "live" | "closed" {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: IST,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(now));
  const grab = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekday = grab("weekday");
  const hour = Number(grab("hour"));
  const minute = Number(grab("minute"));

  if (weekday === "Sat" || weekday === "Sun") return "closed";
  const mins = hour * 60 + minute;
  // NSE regular trading hours: 09:15 to 15:30 IST
  if (mins < 9 * 60 + 15 || mins > 15 * 60 + 30) return "closed";
  return "live";
}

export function getIndianSessionWindow(dataAt: number, now = Date.now()): SessionWindowInfo {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: IST,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(now));
  const grab = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekday = grab("weekday");
  const hour = Number(grab("hour"));
  const minute = Number(grab("minute"));
  const mins = hour * 60 + minute;

  if (weekday === "Sat" || weekday === "Sun" || mins < 9 * 60 + 15 || mins > 15 * 60 + 30) {
    return {
      id: "market_closed",
      label: "Market Closed (After Hours)",
      badge: "Session Closed",
      thetaHazardLevel: "Moderate",
      tradingAdvice: "Derivatives market is closed. Review end-of-day OI buildup and plan tomorrow's opening levels.",
      favorableStrategies: ["vwap_pullback", "momentum_trend"],
    };
  }

  // 09:15 to 10:30 IST (Morning Power Hour)
  if (mins <= 10 * 60 + 30) {
    return {
      id: "morning_power_hour",
      label: "Morning Power Hour (09:15 – 10:30 IST)",
      badge: "⚡ High Volatility & Velocity",
      thetaHazardLevel: "Low (Momentum Cushion)",
      tradingAdvice: "Prime window for high-momentum breakouts and Gamma Squeezes. Rapid option price expansion overcomes time decay.",
      favorableStrategies: ["orb_breakout", "gamma_squeeze"],
    };
  }

  // 10:30 to 11:30 IST (Morning Transition)
  if (mins <= 11 * 60 + 30) {
    return {
      id: "morning_transition",
      label: "Morning Price Discovery (10:30 – 11:30 IST)",
      badge: "🌊 Value Discovery Phase",
      thetaHazardLevel: "Moderate",
      tradingAdvice: "Initial morning ranges settle. High-probability zone for Central Pivot and VWAP dip buyers with ITM cushion.",
      favorableStrategies: ["vwap_pullback", "momentum_trend"],
    };
  }

  // 11:30 to 13:15 IST (Midday Theta Trap / Dead Zone)
  if (mins <= 13 * 60 + 15) {
    return {
      id: "midday_theta_trap",
      label: "Midday Theta Trap (11:30 – 13:15 IST)",
      badge: "⚠️ Low Volume / Heavy Decay",
      thetaHazardLevel: "Severe (Theta Hazard)",
      tradingAdvice: "Volatility crunches by ~60%. Market makers bleed option buyers. Stand aside or stick strictly to ITM intrinsic cushion.",
      favorableStrategies: ["vwap_pullback"],
    };
  }

  // 13:15 to 14:15 IST (European Open / Trend Extension)
  if (mins <= 14 * 60 + 15) {
    return {
      id: "european_open",
      label: "European Open Re-ignition (13:15 – 14:15 IST)",
      badge: "🚀 Fresh Institutional Order Flow",
      thetaHazardLevel: "Moderate",
      tradingAdvice: "Global volume injection. Directional trends resume. Look for clean continuation above/below VWAP.",
      favorableStrategies: ["momentum_trend", "vwap_pullback"],
    };
  }

  // 14:15 to 15:30 IST (Afternoon Gamma Wave / 0-DTE Rush)
  return {
    id: "afternoon_gamma_wave",
    label: "Afternoon Gamma Wave (14:15 – 15:30 IST)",
    badge: "⚡ 0-DTE Gamma Squeeze Wave",
    thetaHazardLevel: "Severe (Theta Hazard)",
    tradingAdvice: "High-speed gamma moves. Massive 50%–200% spikes if resistance/support breaches, but rapid decay if pinned. Trail stops strictly.",
    favorableStrategies: ["gamma_squeeze", "momentum_trend"],
  };
}

export function calculateDte(
  expiryStr: string,
  now = Date.now(),
): { dteDays: number; isExpiryDay: boolean; isExpired: boolean } {
  if (!expiryStr) return { dteDays: 3, isExpiryDay: false, isExpired: false };
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: IST,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(now));
    const grab = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    const todayIST = `${grab("year")}-${grab("month")}-${grab("day")}`;
    const nowMins = Number(grab("hour")) * 60 + Number(grab("minute"));

    let expYear = 0;
    let expMonth = 0;
    let expDay = 0;

    if (/^\d{4}-\d{2}-\d{2}/.test(expiryStr)) {
      const [y, m, d] = expiryStr.split("-").map(Number);
      expYear = y;
      expMonth = m;
      expDay = d;
    } else {
      const parsed = new Date(expiryStr);
      if (isNaN(parsed.getTime())) return { dteDays: 3, isExpiryDay: false, isExpired: false };
      const expParts = new Intl.DateTimeFormat("en-GB", {
        timeZone: IST,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(parsed);
      expYear = Number(expParts.find((p) => p.type === "year")?.value);
      expMonth = Number(expParts.find((p) => p.type === "month")?.value);
      expDay = Number(expParts.find((p) => p.type === "day")?.value);
    }

    const expIST = `${expYear}-${String(expMonth).padStart(2, "0")}-${String(expDay).padStart(2, "0")}`;

    const todayDate = new Date(`${todayIST}T00:00:00Z`);
    const expiryDate = new Date(`${expIST}T00:00:00Z`);
    const diffDays = Math.round((expiryDate.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return { dteDays: 0, isExpiryDay: false, isExpired: true };
    }

    if (diffDays === 0) {
      // Derivatives expire at 15:30 IST on expiry day
      const isPastClose = nowMins >= 15 * 60 + 30;
      return {
        dteDays: 0,
        isExpiryDay: !isPastClose,
        isExpired: isPastClose,
      };
    }

    return {
      dteDays: diffDays,
      isExpiryDay: false,
      isExpired: false,
    };
  } catch {
    return { dteDays: 3, isExpiryDay: false, isExpired: false };
  }
}

// Standard normal cumulative distribution function approximation (Abramowitz & Stegun)
export function normalCdf(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;

  const t = 1.0 / (1.0 + p * absX);
  const y = 1.0 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);

  return 0.5 * (1.0 + sign * y);
}

export function estimateDelta(
  spot: number,
  strike: number,
  side: "CE" | "PE",
  dteDays = 3,
  iv = 0.14,
): number {
  if (spot <= 0 || strike <= 0) return 0.5;
  const tYears = Math.max(0.5, dteDays) / 365;
  const sigma = Math.max(0.08, iv);
  const sqrtT = Math.sqrt(tYears);
  const d1 = (Math.log(spot / strike) + 0.5 * sigma * sigma * tYears) / (sigma * sqrtT);
  const nD1 = normalCdf(d1);

  if (side === "CE") {
    return Math.round(Math.min(0.95, Math.max(0.05, nD1)) * 100) / 100;
  } else {
    const putDelta = nD1 - 1;
    return Math.round(Math.min(0.95, Math.max(0.05, Math.abs(putDelta))) * 100) / 100;
  }
}

export function computeInstitutionalAnalysis(params: {
  spot: number;
  rows: RawStrike[];
  maxPain: number | null;
  totalCallOi: number;
  totalPutOi: number;
  chainPcr: number | null;
  windowPcr: number | null;
  changePct?: number;
}): InstitutionalAnalysis {
  const { spot, rows, maxPain } = params;

  let sumWeightedOi = 0;
  let sumAllOi = 0;
  let totalCallOiAdded = 0;
  let totalPutOiAdded = 0;

  const defaultStep = detectStrikeStep(rows, spot > 30000 ? 100 : spot > 15000 ? 50 : spot > 2000 ? 20 : 10);
  let maxCallOi = -1;
  let maxCallOiStrike = rows[0]?.strike ?? spot + defaultStep;
  let maxCallOiChg = 0;

  let maxPutOi = -1;
  let maxPutOiStrike = rows[0]?.strike ?? spot - defaultStep;
  let maxPutOiChg = 0;

  let highestCallAddOi = 0;
  let highestCallAddStrike = maxCallOiStrike;

  let highestPutAddOi = 0;
  let highestPutAddStrike = maxPutOiStrike;

  for (const r of rows) {
    const ceOi = r.call?.openInterest ?? 0;
    const peOi = r.put?.openInterest ?? 0;
    const cePrev = r.call?.prevOpenInterest ?? ceOi;
    const pePrev = r.put?.prevOpenInterest ?? peOi;
    const ceChg = ceOi - cePrev;
    const peChg = peOi - pePrev;

    totalCallOiAdded += ceChg;
    totalPutOiAdded += peChg;

    const rowTotalOi = ceOi + peOi;
    sumWeightedOi += r.strike * rowTotalOi;
    sumAllOi += rowTotalOi;

    if (ceOi > maxCallOi) {
      maxCallOi = ceOi;
      maxCallOiStrike = r.strike;
      maxCallOiChg = ceChg;
    }
    if (peOi > maxPutOi) {
      maxPutOi = peOi;
      maxPutOiStrike = r.strike;
      maxPutOiChg = peChg;
    }

    if (ceChg > highestCallAddOi) {
      highestCallAddOi = ceChg;
      highestCallAddStrike = r.strike;
    }
    if (peChg > highestPutAddOi) {
      highestPutAddOi = peChg;
      highestPutAddStrike = r.strike;
    }
  }

  const oiCenter = sumAllOi > 0 ? Math.round((sumWeightedOi / sumAllOi) * 10) / 10 : spot;

  // Fortress Walls: Primary resistance above spot, primary support below spot
  const strikesAbove = rows.filter((r) => r.strike >= spot).sort((a, b) => a.strike - b.strike);
  const strikesBelow = rows.filter((r) => r.strike <= spot).sort((a, b) => b.strike - a.strike);

  // Active Trading Corridor Filter:
  // For indices, active corridor is typically ±3.5% of spot (~800 pts for Nifty, ~1900 pts for BankNifty).
  // For individual equities, active corridor is typically ±6% of spot.
  const isHighValue = spot > 10000;
  const corridorPct = isHighValue ? 0.035 : 0.06;
  const minCorridorStrike = spot * (1 - corridorPct);
  const maxCorridorStrike = spot * (1 + corridorPct);

  const activeStrikesAbove = strikesAbove.filter((r) => r.strike <= maxCorridorStrike);
  const candidateAbove = activeStrikesAbove.length > 0 ? activeStrikesAbove : strikesAbove;

  const activeStrikesBelow = strikesBelow.filter((r) => r.strike >= minCorridorStrike);
  const candidateBelow = activeStrikesBelow.length > 0 ? activeStrikesBelow : strikesBelow;

  let resStrike = candidateAbove[0]?.strike ?? spot + defaultStep;
  let resOi = candidateAbove[0]?.call?.openInterest ?? 0;
  let resChg = 0;
  if (candidateAbove.length > 0) {
    const bestAbove = candidateAbove.reduce((prev, cur) =>
      (cur.call?.openInterest ?? 0) > (prev.call?.openInterest ?? 0) ? cur : prev,
    );
    resStrike = bestAbove.strike;
    resOi = bestAbove.call?.openInterest ?? 0;
    resChg = (bestAbove.call?.openInterest ?? 0) - (bestAbove.call?.prevOpenInterest ?? bestAbove.call?.openInterest ?? 0);
  }

  let supStrike = candidateBelow[0]?.strike ?? spot - defaultStep;
  let supOi = candidateBelow[0]?.put?.openInterest ?? 0;
  let supChg = 0;
  if (candidateBelow.length > 0) {
    const bestBelow = candidateBelow.reduce((prev, cur) =>
      (cur.put?.openInterest ?? 0) > (prev.put?.openInterest ?? 0) ? cur : prev,
    );
    supStrike = bestBelow.strike;
    supOi = bestBelow.put?.openInterest ?? 0;
    supChg = (bestBelow.put?.openInterest ?? 0) - (bestBelow.put?.prevOpenInterest ?? bestBelow.put?.openInterest ?? 0);
  }

  // Expiry Pin Prediction (Blended 65% Max Pain + 35% OI Center, snapped to available strikes)
  const pain = maxPain ?? spot;
  const rawPin = pain * 0.65 + oiCenter * 0.35;
  const allStrikes = rows.map((r) => r.strike).sort((a, b) => a - b);
  const snapToClosest = (val: number, list: number[]) => {
    if (list.length === 0) return Math.round(val);
    let best = list[0]!;
    let minDiff = Math.abs(val - best);
    for (const x of list) {
      const diff = Math.abs(val - x);
      if (diff < minDiff) {
        minDiff = diff;
        best = x;
      }
    }
    return best;
  };
  const predictedExpiry = snapToClosest(rawPin, allStrikes);

  // Expected Range bounds
  const lowerRange = Math.min(supStrike, resStrike);
  const upperRange = Math.max(supStrike, resStrike);
  const rangeWidth = upperRange - lowerRange;

  // Institutional Bias Score: -100 to +100
  // Multi-factor Institutional Money Flow Model:
  // Component A: Put-Call Ratio (range -35 to +35)
  // Blends Near-The-Money (Window PCR 65%) with Total Chain PCR (35%)
  const effPcr =
    params.windowPcr != null && params.chainPcr != null
      ? params.windowPcr * 0.65 + params.chainPcr * 0.35
      : (params.windowPcr ?? params.chainPcr ?? 1.0);
  const pcrScore = Math.max(-35, Math.min(35, (effPcr - 1.0) * 55));

  // Component B: Intraday fresh additions flow (range -35 to +35)
  const addTotal = Math.abs(totalPutOiAdded) + Math.abs(totalCallOiAdded);
  let addScore = 0;
  if (addTotal > 0) {
    const netAddRatio = (totalPutOiAdded - totalCallOiAdded) / addTotal;
    addScore = Math.max(-35, Math.min(35, netAddRatio * 35));
  }

  // Component C: Spot Price Momentum & Day Change % (range -30 to +30)
  const changePct = params.changePct ?? 0;
  const priceMomentumScore = Math.max(-30, Math.min(30, changePct * 18));

  // Component D: Order Flow Imbalance Momentum (range -15 to +15)
  let flowConvictionScore = 0;
  if (addTotal > 0) {
    const netAdd = totalPutOiAdded - totalCallOiAdded;
    flowConvictionScore = Math.max(-15, Math.min(15, (netAdd / Math.max(1000, addTotal * 0.1)) * 5));
  }

  const totalScore = Math.round(
    Math.max(-100, Math.min(100, pcrScore + addScore + priceMomentumScore + flowConvictionScore)),
  );

  // Institutional Stance classification
  let stance: InstitutionalStance = "Neutral / Rangebound";
  if (totalScore >= 35) stance = "Strong Bullish";
  else if (totalScore >= 12) stance = "Moderate Bullish";
  else if (totalScore <= -35) stance = "Strong Bearish";
  else if (totalScore <= -12) stance = "Moderate Bearish";

  // Price Target & Direction
  let direction: "Upward" | "Downward" | "Rangebound" = "Rangebound";
  let targetStrike = predictedExpiry;
  let rationale = "";

  const putFormatted = fmtOi(Math.abs(totalPutOiAdded));
  const callFormatted = fmtOi(Math.abs(totalCallOiAdded));

  if (totalScore >= 12) {
    direction = "Upward";
    // Target resistance strictly above spot
    let candidate = resStrike;
    if (candidate <= spot) {
      const strictlyAbove = rows.filter((r) => r.strike > spot);
      if (strictlyAbove.length > 0) candidate = strictlyAbove[0].strike;
      else candidate = spot + defaultStep;
    }
    targetStrike = candidate;
    rationale = `Aggressive Put writing (${putFormatted} added) outpaces Calls (${callFormatted}), reinforcing support floor at ${supStrike}. Big desks anticipate upward test towards ${targetStrike}.`;
  } else if (totalScore <= -12) {
    direction = "Downward";
    // Target support strictly below spot
    let candidate = supStrike;
    if (candidate >= spot) {
      const strictlyBelow = rows.filter((r) => r.strike < spot);
      if (strictlyBelow.length > 0) candidate = strictlyBelow[strictlyBelow.length - 1].strike;
      else candidate = spot - defaultStep;
    }
    targetStrike = candidate;
    rationale = `Heavy Call writing (${callFormatted} added) forms a ceiling at ${resStrike}. Option writers defending resistance, pulling price down towards ${targetStrike}.`;
  } else {
    direction = "Rangebound";
    targetStrike = snapToClosest(spot, allStrikes);
    rationale = `Balanced two-way writing between ${supStrike} and ${resStrike}. Institutional writers maximizing premium decay, pin expected near ${targetStrike}.`;
  }

  const ptsDelta = Math.round((targetStrike - spot) * 10) / 10;

  // Trapped Option Writers analysis
  let trappedSide: "Calls" | "Puts" | "None" = "None";
  let trappedDescription = "Writers are comfortably positioned within the standard distribution corridor.";
  if (spot > resStrike) {
    trappedSide = "Calls";
    trappedDescription = `Call writers at ${resStrike} are trapped In-The-Money! High probability of short covering squeeze accelerating upward momentum.`;
  } else if (spot < supStrike) {
    trappedSide = "Puts";
    trappedDescription = `Put writers at ${supStrike} are trapped In-The-Money! Downside breakdown risk heightened by long unwinding and panic stops.`;
  } else if (spot >= resStrike * 0.995 && resChg < 0) {
    trappedSide = "Calls";
    trappedDescription = `Call unwinding observed at ${resStrike} while spot tests resistance — institutional ceiling cracking.`;
  } else if (spot <= supStrike * 1.005 && supChg < 0) {
    trappedSide = "Puts";
    trappedDescription = `Put unwinding observed at ${supStrike} — support weakening, watch for breakdown.`;
  }

  // Confidence Rating
  let confidence: "High" | "Moderate" | "Low" = "Moderate";
  if (rangeWidth <= spot * 0.02 && Math.abs(totalScore) > 25) {
    confidence = "High";
  } else if (rangeWidth > spot * 0.04 || Math.abs(totalScore) < 10) {
    confidence = "Low";
  }

  const summary = `Institutions lean ${stance.toLowerCase()} (Score: ${totalScore > 0 ? "+" : ""}${totalScore}). Derivatives positioning points to an expiry pin near ${predictedExpiry} within a ${lowerRange} – ${upperRange} corridor. ${direction === "Rangebound" ? `Immediate price action indicates rangebound theta decay towards ${targetStrike}.` : `Directional price target indicates an ${direction.toLowerCase()} move towards ${targetStrike} (${ptsDelta > 0 ? `+${ptsDelta}` : ptsDelta} pts).`}`;

  return {
    stance,
    score: totalScore,
    predictedExpiry,
    expectedRange: {
      min: lowerRange,
      max: upperRange,
      width: rangeWidth,
    },
    priceTarget: {
      direction,
      targetStrike,
      ptsDelta,
      rationale,
    },
    oiCenter,
    supportWall: {
      strike: supStrike,
      oi: supOi,
      oiChange: supChg,
      label: `${fmtOi(supOi)} PE`,
    },
    resistanceWall: {
      strike: resStrike,
      oi: resOi,
      oiChange: resChg,
      label: `${fmtOi(resOi)} CE`,
    },
    freshBuildUp: {
      callAdditionStrike: highestCallAddStrike,
      callAdditionOi: highestCallAddOi,
      putAdditionStrike: highestPutAddStrike,
      putAdditionOi: highestPutAddOi,
      totalCallOiAdded,
      totalPutOiAdded,
      verdict:
        totalPutOiAdded > totalCallOiAdded * 1.25
          ? "Aggressive Put Writing (Floor Strengthening)"
          : totalCallOiAdded > totalPutOiAdded * 1.25
            ? "Aggressive Call Writing (Ceiling Pressure)"
            : "Two-Way Writing (Rangebound Theta Play)",
    },
    trappedStatus: {
      trapped: trappedSide,
      description: trappedDescription,
    },
    confidence,
    summary,
  };
}

export function buildSnapshot(input: {
  symbol?: string;
  companyName?: string;
  spot: number;
  change: number;
  changePct: number;
  open: number;
  high: number;
  low: number;
  prevClose: number | null;
  expiry: string;
  expiryDates?: string[];
  lotSize: number;
  fetchedAt: number;
  dataAt: number;
  rows: RawStrike[];
}): PcrSnapshot {
  const { spot, rows } = input;
  const windowStrikes = new Set(pickWindow(rows.map((r) => r.strike), spot));
  const byStrike = new Map(rows.map((r) => [r.strike, r]));
  const atm = pickWindow(rows.map((r) => r.strike), spot, 1)[0] ?? Math.round(spot / 50) * 50;

  let totalCallOi = 0;
  let totalPutOi = 0;
  let totalCallVol = 0;
  let totalPutVol = 0;
  let windowCallOi = 0;
  let windowPutOi = 0;
  let windowCallVol = 0;
  let windowPutVol = 0;
  let maxCallOi = -1;
  let maxPutOi = -1;
  let maxCallOiStrike: number | null = null;
  let maxPutOiStrike: number | null = null;

  for (const row of rows) {
    const ceOi = row.call?.openInterest ?? 0;
    const peOi = row.put?.openInterest ?? 0;
    const ceVol = row.call?.volume ?? 0;
    const peVol = row.put?.volume ?? 0;
    totalCallOi += ceOi;
    totalPutOi += peOi;
    totalCallVol += ceVol;
    totalPutVol += peVol;
    if (ceOi > maxCallOi) {
      maxCallOi = ceOi;
      maxCallOiStrike = row.strike;
    }
    if (peOi > maxPutOi) {
      maxPutOi = peOi;
      maxPutOiStrike = row.strike;
    }
    if (windowStrikes.has(row.strike)) {
      windowCallOi += ceOi;
      windowPutOi += peOi;
      windowCallVol += ceVol;
      windowPutVol += peVol;
    }
  }

  const strikes: StrikeRow[] = [...windowStrikes]
    .sort((a, b) => a - b)
    .map((strike) => {
      const row = byStrike.get(strike);
      const call = leg(row?.call ?? null);
      const put = leg(row?.put ?? null);
      return {
        strike,
        isAtm: strike === atm,
        pcr: ratio(put.oi, call.oi),
        call,
        put,
      };
    });

  const chainPcr = ratio(totalPutOi, totalCallOi);
  const maxPain = maxPainStrike(rows);
  const windowPcr = ratio(windowPutOi, windowCallOi);

  const institutional = computeInstitutionalAnalysis({
    spot: input.spot,
    rows,
    maxPain,
    totalCallOi,
    totalPutOi,
    chainPcr,
    windowPcr,
    changePct: input.changePct,
  });

  // 1. ATM Straddle
  const atmRow = byStrike.get(atm);
  const callLtp = atmRow?.call?.ltp ?? 0;
  const putLtp = atmRow?.put?.ltp ?? 0;
  const straddlePrice = Math.round((callLtp + putLtp) * 100) / 100;
  const upperBreak = Math.round((atm + straddlePrice) * 10) / 10;
  const lowerBreak = Math.round((atm - straddlePrice) * 10) / 10;
  const impliedMovePct =
    input.spot > 0 ? Math.round((straddlePrice / input.spot) * 1000) / 10 : 0;
  const combinedLotCost = Math.round(straddlePrice * input.lotSize);

  const straddle: AtmStraddle = {
    atmStrike: atm,
    callLtp,
    putLtp,
    straddlePrice,
    upperBreak,
    lowerBreak,
    impliedMovePct,
    combinedLotCost,
  };

  // 2. Smart Money Alerts
  const smartMoneyAlerts: SmartMoneyAlert[] = [];

  // Trapped writers alerts (critical priority)
  if (institutional.trappedStatus.trapped === "Calls") {
    smartMoneyAlerts.push({
      id: "alert-squeeze-calls",
      type: "writer_squeeze",
      title: "Short-Covering Squeeze Active!",
      description: institutional.trappedStatus.description,
      strike: institutional.resistanceWall.strike,
      side: "CE",
      severity: "critical",
      metric: "Gamma Squeeze",
    });
  } else if (institutional.trappedStatus.trapped === "Puts") {
    smartMoneyAlerts.push({
      id: "alert-panic-puts",
      type: "unwinding_panic",
      title: "Downside Breakdown Panic Active!",
      description: institutional.trappedStatus.description,
      strike: institutional.supportWall.strike,
      side: "PE",
      severity: "critical",
      metric: "Floor Cracked",
    });
  }

  // Large institutional OI blocks
  if (institutional.freshBuildUp.putAdditionOi > 0) {
    smartMoneyAlerts.push({
      id: `alert-oi-pe-${institutional.freshBuildUp.putAdditionStrike}`,
      type: "oi_acceleration",
      title: `Aggressive Put Writing at ${institutional.freshBuildUp.putAdditionStrike}`,
      description: `Big desks added +${fmtOi(institutional.freshBuildUp.putAdditionOi)} PE contracts, solidifying this support floor.`,
      strike: institutional.freshBuildUp.putAdditionStrike,
      side: "PE",
      severity: "warning",
      metric: `+${fmtOi(institutional.freshBuildUp.putAdditionOi)} PE`,
    });
  }

  if (institutional.freshBuildUp.callAdditionOi > 0) {
    smartMoneyAlerts.push({
      id: `alert-oi-ce-${institutional.freshBuildUp.callAdditionStrike}`,
      type: "oi_acceleration",
      title: `Aggressive Call Writing at ${institutional.freshBuildUp.callAdditionStrike}`,
      description: `Big desks built +${fmtOi(institutional.freshBuildUp.callAdditionOi)} CE contracts, reinforcing this ceiling resistance.`,
      strike: institutional.freshBuildUp.callAdditionStrike,
      side: "CE",
      severity: "warning",
      metric: `+${fmtOi(institutional.freshBuildUp.callAdditionOi)} CE`,
    });
  }

  // Top Traded Volume Strike
  let maxVolStrike = rows[0]?.strike ?? atm;
  let maxVol = 0;
  let maxVolSide: "CE" | "PE" = "CE";
  for (const r of rows) {
    const ceVol = r.call?.volume ?? 0;
    const peVol = r.put?.volume ?? 0;
    if (ceVol > maxVol) {
      maxVol = ceVol;
      maxVolStrike = r.strike;
      maxVolSide = "CE";
    }
    if (peVol > maxVol) {
      maxVol = peVol;
      maxVolStrike = r.strike;
      maxVolSide = "PE";
    }
  }
  if (maxVol > 500) {
    smartMoneyAlerts.push({
      id: `alert-vol-${maxVolStrike}`,
      type: "volume_spurt",
      title: `Heavy ${maxVolSide} Order Routing at ${maxVolStrike}`,
      description: `High institutional participation detected with ${fmtOi(maxVol)} contracts traded today.`,
      strike: maxVolStrike,
      side: maxVolSide,
      severity: "info",
      metric: `${fmtOi(maxVol)} Vol`,
    });
  }

  const pivots = calculatePivots(
    input.high,
    input.low,
    input.prevClose ?? input.spot,
    input.spot,
  );

  const pricePrediction = predictRealtimePriceMovement({
    spot: input.spot,
    open: input.open,
    high: input.high,
    low: input.low,
    prevClose: input.prevClose,
    changePct: input.changePct,
    rows,
    atmStrike: atm,
    chainPcr,
    windowPcr,
    chainPcrVolume: ratio(totalPutVol, totalCallVol),
    maxPain,
    straddlePrice: straddle.straddlePrice,
    lotSize: input.lotSize,
    institutional,
    pivots,
  });

  const intraday = computeIntradayPrediction({
    symbol: input.symbol || "NIFTY",
    spot: input.spot,
    open: input.open,
    high: input.high,
    low: input.low,
    prevClose: input.prevClose,
    change: input.change,
    changePct: input.changePct,
    lotSize: input.lotSize,
    rows,
    strikes,
    atmStrike: atm,
    chainPcr,
    windowPcr,
    chainPcrVolume: ratio(totalPutVol, totalCallVol),
    institutional,
    pivots,
    pricePrediction,
  });

  // 3. Systematic Trade Setup Plan aligned with pricePrediction
  const isTradeBearish = pricePrediction.direction === "Bearish";
  const isTradeBullish = pricePrediction.direction === "Bullish";
  const tradeSide: "CE" | "PE" = isTradeBearish ? "PE" : "CE";
  let tradeStrike = atm;
  let entryPrice = tradeSide === "CE" ? callLtp : putLtp;
  
  // If ATM option premium is zero or illiquid, pick nearest strike with positive LTP
  if (entryPrice <= 0) {
    const valid = strikes.find((s) => (tradeSide === "CE" ? s.call.ltp : s.put.ltp) > 0);
    if (valid) {
      tradeStrike = valid.strike;
      entryPrice = tradeSide === "CE" ? valid.call.ltp : valid.put.ltp;
    }
  }

  const slRiskPoints = Math.max(0.5, Math.round(entryPrice * 0.25 * 20) / 20); // 25% max premium risk
  const stopLoss = Math.max(0.05, Math.round((entryPrice - slRiskPoints) * 20) / 20);
  const maxRiskPerLot = Math.round(slRiskPoints * input.lotSize);

  const target1Points = Math.round(slRiskPoints * 2 * 20) / 20; // 1:2 R:R
  const target1 = Math.round((entryPrice + target1Points) * 20) / 20;
  const target1ProfitPerLot = Math.round(target1Points * input.lotSize);

  const target2Points = Math.round(slRiskPoints * 3 * 20) / 20; // 1:3 R:R
  const target2 = Math.round((entryPrice + target2Points) * 20) / 20;
  const target2ProfitPerLot = Math.round(target2Points * input.lotSize);

  const tradeSetup: TradeSetupPlan = {
    side: tradeSide,
    strike: tradeStrike,
    action:
      isTradeBullish || isTradeBearish
        ? `BUY ${tradeStrike} ${tradeSide}`
        : "NO TRADE — WAIT FOR BREAKOUT",
    entryPrice,
    entryRule:
      isTradeBullish
        ? `Enter on 5-min candle close above ${tradeStrike} with Put writing confirmation.`
        : isTradeBearish
          ? `Enter on 5-min candle breakdown below ${tradeStrike} with Call writing confirmation.`
          : `Spot consolidating within ${pricePrediction.expectedCorridor.low} – ${pricePrediction.expectedCorridor.high} corridor. Wait for confirmed 15-min close outside before buying.`,
    stopLoss,
    slRiskPoints,
    maxRiskPerLot,
    target1,
    target1Points,
    target1ProfitPerLot,
    target2,
    target2Points,
    target2ProfitPerLot,
    riskRewardRatio: "1:2 (T1) / 1:3 (T2)",
    trailingRule:
      "When Target 1 (+2R) is reached, book 50% profit and trail Stop Loss to cost (breakeven). Let the remainder ride to Target 2.",
  };

  const sessionWindow = getIndianSessionWindow(input.dataAt, input.fetchedAt);
  const { dteDays, isExpiryDay } = calculateDte(input.expiry, input.dataAt);

  const { strategies: optionBuyingStrategies, activeStrategy: activeBuyingStrategy } =
    computeOptionBuyingStrategies({
      symbol: input.symbol || "NIFTY",
      spot: input.spot,
      open: input.open,
      high: input.high,
      low: input.low,
      prevClose: input.prevClose,
      lotSize: input.lotSize,
      rows,
      strikes,
      atmStrike: atm,
      chainPcr,
      windowPcr,
      chainPcrVolume: ratio(totalPutVol, totalCallVol),
      institutional,
      pivots,
      sessionWindow,
      dteDays,
      isExpiryDay,
      pricePrediction,
    });

  return {
    symbol: input.symbol || "NIFTY",
    companyName: input.companyName,
    spot: input.spot,
    change: input.change,
    changePct: input.changePct,
    open: input.open,
    high: input.high,
    low: input.low,
    prevClose: input.prevClose,
    expiry: input.expiry,
    expiryDates: input.expiryDates || [input.expiry],
    dteDays,
    isExpiryDay,
    lotSize: input.lotSize,
    fetchedAt: input.fetchedAt,
    dataAt: input.dataAt,
    market: sessionState(input.dataAt, input.fetchedAt),
    sessionWindow,
    chainPcr,
    chainPcrVolume: ratio(totalPutVol, totalCallVol),
    windowPcr,
    windowPcrVolume: ratio(windowPutVol, windowCallVol),
    totalCallOi,
    totalPutOi,
    windowCallOi,
    windowPutOi,
    maxPain,
    maxCallOiStrike,
    maxPutOiStrike,
    strikes,
    bias: pcrBias(chainPcr),
    institutional,
    straddle,
    smartMoneyAlerts,
    tradeSetup,
    intraday,
    pricePrediction,
    optionBuyingStrategies,
    activeBuyingStrategy,
  };
}

export function predictRealtimePriceMovement(params: {
  spot: number;
  open: number;
  high: number;
  low: number;
  prevClose: number | null;
  changePct?: number;
  rows: RawStrike[];
  atmStrike: number;
  chainPcr: number | null;
  windowPcr: number | null;
  chainPcrVolume: number | null;
  maxPain: number | null;
  straddlePrice: number;
  lotSize: number;
  institutional: InstitutionalAnalysis;
  pivots: PivotLevels;
}): RealtimePricePrediction {
  const {
    spot,
    open,
    rows,
    atmStrike,
    chainPcr,
    windowPcr,
    chainPcrVolume,
    maxPain,
    straddlePrice,
    institutional,
    pivots,
  } = params;

  const strikeStep = detectStrikeStep(rows, spot > 30000 ? 100 : spot > 15000 ? 50 : spot > 2000 ? 20 : 10);
  const changePct = params.changePct ?? (params.prevClose ? ((spot - params.prevClose) / params.prevClose) * 100 : 0);

  let totalCallOiAdded = 0;
  let totalPutOiAdded = 0;
  let totalCallVol = 0;
  let totalPutVol = 0;

  let weightedGravitySum = 0;
  let weightedGravityActivity = 0;

  const strikesAbove = rows.filter((r) => r.strike >= spot);
  const strikesBelow = rows.filter((r) => r.strike <= spot);

  // Identify primary resistance barrier above spot
  let bestResStrike = rows[0]?.strike ?? atmStrike;
  let bestResScore = -1;
  let bestResOi = 0;
  let bestResChg = 0;
  let bestResVol = 0;

  for (const r of strikesAbove) {
    const ceOi = r.call?.openInterest ?? 0;
    const cePrev = r.call?.prevOpenInterest ?? ceOi;
    const ceChg = ceOi - cePrev;
    const ceVol = r.call?.volume ?? 0;
    const score = ceOi + Math.max(0, ceChg) * 2 + ceVol * 0.4;
    if (score > bestResScore) {
      bestResScore = score;
      bestResStrike = r.strike;
      bestResOi = ceOi;
      bestResChg = ceChg;
      bestResVol = ceVol;
    }
  }

  // Identify primary support barrier below spot
  let bestSupStrike = rows[0]?.strike ?? atmStrike;
  let bestSupScore = -1;
  let bestSupOi = 0;
  let bestSupChg = 0;
  let bestSupVol = 0;

  for (const r of strikesBelow) {
    const peOi = r.put?.openInterest ?? 0;
    const pePrev = r.put?.prevOpenInterest ?? peOi;
    const peChg = peOi - pePrev;
    const peVol = r.put?.volume ?? 0;
    const score = peOi + Math.max(0, peChg) * 2 + peVol * 0.4;
    if (score > bestSupScore) {
      bestSupScore = score;
      bestSupStrike = r.strike;
      bestSupOi = peOi;
      bestSupChg = peChg;
      bestSupVol = peVol;
    }
  }

  for (const r of rows) {
    const ceOi = r.call?.openInterest ?? 0;
    const cePrev = r.call?.prevOpenInterest ?? ceOi;
    const ceChg = ceOi - cePrev;
    const ceVol = r.call?.volume ?? 0;

    const peOi = r.put?.openInterest ?? 0;
    const pePrev = r.put?.prevOpenInterest ?? peOi;
    const peChg = peOi - pePrev;
    const peVol = r.put?.volume ?? 0;

    totalCallOiAdded += ceChg;
    totalPutOiAdded += peChg;
    totalCallVol += ceVol;
    totalPutVol += peVol;

    // Traded volume weighting
    const volActivity = ceVol + peVol;
    if (volActivity > 0) {
      weightedGravitySum += r.strike * volActivity;
      weightedGravityActivity += volActivity;
    }
  }

  const magneticCenter =
    weightedGravityActivity > 0
      ? Math.round((weightedGravitySum / weightedGravityActivity) * 10) / 10
      : spot;

  // 1. Order Flow: Real-Time Net Delta-OI Imbalance (-30 to +30)
  const netDeltaOi = totalPutOiAdded - totalCallOiAdded;
  const absDeltaTotal = Math.abs(totalPutOiAdded) + Math.abs(totalCallOiAdded);
  const deltaOiRatio = absDeltaTotal > 0 ? netDeltaOi / absDeltaTotal : 0;
  const deltaOiScore = Math.max(-30, Math.min(30, deltaOiRatio * 30));

  // 2. Put-Call Ratio Momentum (-25 to +25)
  const effPcr =
    windowPcr != null && chainPcr != null
      ? windowPcr * 0.65 + chainPcr * 0.35
      : (windowPcr ?? chainPcr ?? 1.0);
  const pcrScore = Math.max(-25, Math.min(25, (effPcr - 1.0) * 50));

  // 3. Real-Time Price Action & Spot Momentum (-25 to +25)
  const priceMomScore = Math.max(-20, Math.min(20, changePct * 12));
  const candleScore = open > 0 ? Math.max(-5, Math.min(5, ((spot - open) / open) * 120)) : 0;

  // 4. Structural VWAP & Pivot Confluence (-15 to +15)
  const aboveVwap = spot >= pivots.vwapEstimate;
  const abovePivot = spot >= pivots.pivot;
  const structuralScore = (aboveVwap ? 8 : -8) + (abovePivot ? 7 : -7);

  // 5. Volume Thrust (-5 to +5)
  let volScore = 0;
  const volPcr = chainPcrVolume ?? (totalCallVol > 0 ? Math.round((totalPutVol / totalCallVol) * 100) / 100 : 1.0);
  if (totalCallVol > 0 && totalPutVol > 0) {
    volScore = Math.max(-5, Math.min(5, (volPcr - 1.0) * 15));
  }

  // 6. Institutional Score contribution (-15 to +15)
  const instScoreContrib = Math.max(-15, Math.min(15, institutional.score * 0.25));

  // Unified Composite Predictive Momentum Score (-100 to +100)
  const compositeScore = Math.round(
    Math.max(
      -100,
      Math.min(
        100,
        deltaOiScore + pcrScore + priceMomScore + candleScore + structuralScore + volScore + instScoreContrib,
      ),
    ),
  );

  let direction: "Bullish" | "Bearish" | "Rangebound / Pinning" = "Rangebound / Pinning";
  if (compositeScore >= 16) direction = "Bullish";
  else if (compositeScore <= -16) direction = "Bearish";

  const impliedHalfMove = Math.max(
    strikeStep,
    straddlePrice > 0 ? straddlePrice * 0.6 : spot * 0.005,
  );

  const sortedStrikes = rows.map((r) => r.strike).sort((a, b) => a - b);
  let rawTarget = spot;
  let targetStrike = atmStrike;

  if (direction === "Bullish") {
    const momentumExpansion = Math.max(strikeStep, impliedHalfMove * (Math.abs(compositeScore) / 100));
    rawTarget = spot + momentumExpansion;
    if (bestResStrike > spot) {
      rawTarget = Math.max(spot + strikeStep, Math.min(bestResStrike, rawTarget));
    } else if (pivots.r1 > spot) {
      rawTarget = Math.max(spot + strikeStep, Math.min(pivots.r1, rawTarget));
    }
    const candidates = sortedStrikes.filter((s) => s > spot);
    targetStrike = candidates.length > 0 ? candidates[0] : atmStrike + strikeStep;
    let minDiff = Number.POSITIVE_INFINITY;
    for (const s of candidates) {
      const diff = Math.abs(rawTarget - s);
      if (diff < minDiff) {
        minDiff = diff;
        targetStrike = s;
      }
    }
  } else if (direction === "Bearish") {
    const momentumExpansion = Math.max(strikeStep, impliedHalfMove * (Math.abs(compositeScore) / 100));
    rawTarget = spot - momentumExpansion;
    if (bestSupStrike < spot) {
      rawTarget = Math.min(spot - strikeStep, Math.max(bestSupStrike, rawTarget));
    } else if (pivots.s1 < spot) {
      rawTarget = Math.min(spot - strikeStep, Math.max(pivots.s1, rawTarget));
    }
    const candidates = sortedStrikes.filter((s) => s < spot);
    targetStrike = candidates.length > 0 ? candidates[candidates.length - 1] : atmStrike - strikeStep;
    let minDiff = Number.POSITIVE_INFINITY;
    for (const s of candidates) {
      const diff = Math.abs(rawTarget - s);
      if (diff < minDiff) {
        minDiff = diff;
        targetStrike = s;
      }
    }
  } else {
    rawTarget = spot;
    targetStrike = atmStrike;
  }

  const predictedTarget = Math.round(rawTarget * 10) / 10;
  const movePoints = direction === "Rangebound / Pinning" ? 0 : Math.round((predictedTarget - spot) * 10) / 10;
  const movePct =
    direction === "Rangebound / Pinning" || spot <= 0
      ? 0
      : Math.round(((predictedTarget - spot) / spot) * 1000) / 10;

  const targetSign = direction === "Bullish" ? 1 : direction === "Bearish" ? -1 : 0;
  let agreementCount = 0;
  if (Math.sign(netDeltaOi) === targetSign) agreementCount++;
  if (Math.sign(volPcr - 1.0) === targetSign) agreementCount++;
  if (Math.sign(effPcr - 1.0) === targetSign) agreementCount++;
  if (Math.sign(changePct) === targetSign) agreementCount++;

  const confidence = Math.min(
    95,
    Math.max(52, 50 + agreementCount * 10 + Math.round(Math.abs(compositeScore) * 0.15)),
  );

  const corridorLow = Math.round(Math.min(bestSupStrike, spot - impliedHalfMove) * 10) / 10;
  const corridorHigh = Math.round(Math.max(bestResStrike, spot + impliedHalfMove) * 10) / 10;
  const corridorWidth = Math.round((corridorHigh - corridorLow) * 10) / 10;

  const breakoutTrigger =
    direction === "Bullish"
      ? {
          strike: bestResStrike,
          condition: `15-min candle confirmation above ${bestResStrike} with Call unwinding`,
          targetOnBreak: sortedStrikes.find((s) => s > bestResStrike) ?? bestResStrike + strikeStep,
          scenario: "Call Squeeze Rally" as const,
        }
      : direction === "Bearish"
        ? {
            strike: bestSupStrike,
            condition: `15-min candle breakdown below ${bestSupStrike} with Put unwinding`,
            targetOnBreak:
              sortedStrikes.slice().reverse().find((s) => s < bestSupStrike) ??
              bestSupStrike - strikeStep,
            scenario: "Put Unwinding Breakdown" as const,
          }
        : {
            strike: atmStrike,
            condition: `Price oscillating within ${corridorLow} – ${corridorHigh} corridor`,
            targetOnBreak: maxPain ?? atmStrike,
            scenario: "Range Consolidation" as const,
          };

  const factors: PredictionFactor[] = [
    {
      name: "Real-Time Net ΔOI Imbalance (Order Flow)",
      weightPct: 35,
      impact: deltaOiRatio > 0.15 ? "Bullish" : deltaOiRatio < -0.15 ? "Bearish" : "Neutral",
      metricValue: `${netDeltaOi >= 0 ? "+" : "−"}${fmtOi(Math.abs(netDeltaOi))} Net PE`,
      rationale:
        deltaOiRatio > 0.15
          ? "Put writers are aggressively defending downside strikes, absorbing sell pressure."
          : deltaOiRatio < -0.15
            ? "Call writers are heavily fortifying upside strikes, establishing a physical ceiling."
            : "Both Call and Put writers are adding contracts at an even pace.",
    },
    {
      name: "Put-Call Ratio (PCR Momentum)",
      weightPct: 25,
      impact: effPcr >= 1.05 ? "Bullish" : effPcr <= 0.85 ? "Bearish" : "Neutral",
      metricValue: `${effPcr.toFixed(2)} Eff PCR`,
      rationale:
        effPcr >= 1.05
          ? "Elevated Put-Call ratio indicates dominant institutional put writing support."
          : effPcr <= 0.85
            ? "Depressed Put-Call ratio reflects persistent call writing resistance overhead."
            : "Balanced Put-Call ratio indicates two-way rangebound positioning.",
    },
    {
      name: "Real-Time Spot Momentum & Intraday Action",
      weightPct: 20,
      impact: changePct >= 0.2 ? "Bullish" : changePct <= -0.2 ? "Bearish" : "Neutral",
      metricValue: `${changePct >= 0 ? "+" : ""}${changePct.toFixed(2)}% Day Move`,
      rationale:
        changePct >= 0.2
          ? "Spot price is expanding upward with positive intraday momentum."
          : changePct <= -0.2
            ? "Spot price is trending downward with negative intraday momentum."
            : "Spot price is consolidating near previous closing levels.",
    },
    {
      name: "VWAP & Central Pivot Institutional Alignment",
      weightPct: 20,
      impact:
        aboveVwap && abovePivot
          ? "Bullish"
          : !aboveVwap && !abovePivot
            ? "Bearish"
            : "Neutral",
      metricValue: `VWAP: ${fmtSpot(pivots.vwapEstimate)} | Pivot: ${fmtSpot(pivots.pivot)}`,
      rationale:
        aboveVwap && abovePivot
          ? "Trading above institutional VWAP and Central Pivot confirms buyers in command."
          : !aboveVwap && !abovePivot
            ? "Trading below institutional VWAP and Central Pivot confirms sellers in command."
            : "Spot price straddling VWAP and Pivot levels reflects mean-reverting chop.",
    },
  ];

  return {
    predictedTarget,
    direction,
    targetStrike,
    movePoints,
    movePct,
    confidence,
    timeframe: "Next 30–60 mins (Intraday Real-Time Flow)",
    expectedCorridor: {
      low: corridorLow,
      high: corridorHigh,
      width: corridorWidth,
    },
    magneticCenter,
    supportFloor: {
      strike: bestSupStrike,
      oi: bestSupOi,
      oiChange: bestSupChg,
      volume: bestSupVol,
    },
    resistanceCeiling: {
      strike: bestResStrike,
      oi: bestResOi,
      oiChange: bestResChg,
      volume: bestResVol,
    },
    breakoutTrigger,
    metrics: {
      volumePcr: totalCallVol > 0 ? Math.round((totalPutVol / totalCallVol) * 100) / 100 : null,
      oiPcr: effPcr,
      netDeltaOi,
      volumeVelocityRatio: Math.round(volPcr * 100) / 100,
      institutionalFlowBias:
        deltaOiRatio > 0.15
          ? "Aggressive Put Writing (Support)"
          : deltaOiRatio < -0.15
            ? "Aggressive Call Writing (Resistance)"
            : "Neutral Two-Way Flow",
    },
    factors,
    researchSummary:
      "Empirical academic studies in quantitative finance (Pan & Poteshman 2006, Cremers & Weinbaum 2010) show that informed institutional order flow manifests in real-time Option Volume and ΔOI before the cash market reacts. Market makers delta-hedging short option gamma creates predictable gravitational support and resistance corridors.",
  };
}

export function calculatePivots(
  high: number,
  low: number,
  close: number,
  spot: number,
): PivotLevels {
  let h = high > 0 ? high : spot;
  let l = low > 0 ? low : spot;
  const c = close > 0 ? close : spot;

  // Defensive guard: If high and low are equal or range is less than 0.1% of spot,
  // synthesize a realistic intraday range (~0.7% of spot) so levels never collapse
  if (Math.abs(h - l) < Math.max(2, spot * 0.001)) {
    const defaultHalfRange = Math.max(10, Math.round(spot * 0.007 * 10) / 10);
    h = Math.round((spot + defaultHalfRange) * 10) / 10;
    l = Math.round((spot - defaultHalfRange) * 10) / 10;
  }

  const pivot = Math.round(((h + l + c) / 3) * 10) / 10;
  const diff = Math.round((h - l) * 10) / 10;
  const r1 = Math.round((2 * pivot - l) * 10) / 10;
  const s1 = Math.round((2 * pivot - h) * 10) / 10;
  const r2 = Math.round((pivot + diff) * 10) / 10;
  const s2 = Math.round((pivot - diff) * 10) / 10;
  const vwapEstimate = Math.round(((h + l + c * 2) / 4) * 10) / 10;

  return { r2, r1, pivot, s1, s2, vwapEstimate };
}

export function computeIntradayPrediction(params: {
  symbol: string;
  spot: number;
  open: number;
  high: number;
  low: number;
  prevClose?: number | null;
  change: number;
  changePct: number;
  lotSize: number;
  rows: RawStrike[];
  strikes: StrikeRow[];
  atmStrike: number;
  chainPcr: number | null;
  windowPcr: number | null;
  chainPcrVolume: number | null;
  institutional: InstitutionalAnalysis;
  pivots: PivotLevels;
  pricePrediction: RealtimePricePrediction;
}): IntradayPrediction {
  const {
    symbol,
    spot,
    lotSize,
    rows,
    strikes,
    atmStrike,
    chainPcr,
    windowPcr,
    chainPcrVolume,
    institutional,
    pivots,
    pricePrediction,
  } = params;

  // 1. PCR Velocity Calculation
  const effWindowPcr = windowPcr ?? 1.0;
  const effChainPcr = chainPcr ?? 1.0;
  const rawVelocity = Math.round((effWindowPcr - effChainPcr) * 100) / 100;
  let pcrVelocityLabel:
    | "Rapidly Rising"
    | "Gradually Rising"
    | "Flat"
    | "Gradually Falling"
    | "Rapidly Falling" = "Flat";

  if (rawVelocity >= 0.08) pcrVelocityLabel = "Rapidly Rising";
  else if (rawVelocity >= 0.02) pcrVelocityLabel = "Gradually Rising";
  else if (rawVelocity <= -0.08) pcrVelocityLabel = "Rapidly Falling";
  else if (rawVelocity <= -0.02) pcrVelocityLabel = "Gradually Falling";

  // 2. ATM +/- 3 Strikes Money Flow
  const sortedStrikeList = rows.map((r) => r.strike).sort((a, b) => a - b);
  const atmIdx = sortedStrikeList.indexOf(atmStrike);
  const windowRange =
    atmIdx !== -1
      ? sortedStrikeList.slice(
          Math.max(0, atmIdx - 3),
          Math.min(sortedStrikeList.length, atmIdx + 4),
        )
      : [atmStrike];

  let atmPutOiAdded = 0;
  let atmCallOiAdded = 0;
  for (const r of rows) {
    if (windowRange.includes(r.strike)) {
      const ceOi = r.call?.openInterest ?? 0;
      const peOi = r.put?.openInterest ?? 0;
      const cePrev = r.call?.prevOpenInterest ?? ceOi;
      const pePrev = r.put?.prevOpenInterest ?? peOi;
      atmCallOiAdded += ceOi - cePrev;
      atmPutOiAdded += peOi - pePrev;
    }
  }

  const netAtmOiDelta = atmPutOiAdded - atmCallOiAdded;
  let atmOiNetBias:
    | "Heavy Put Writing (Bullish)"
    | "Heavy Call Writing (Bearish)"
    | "Balanced Two-Way Flow" = "Balanced Two-Way Flow";

  if (atmPutOiAdded > atmCallOiAdded * 1.3 && atmPutOiAdded > 5_000) {
    atmOiNetBias = "Heavy Put Writing (Bullish)";
  } else if (atmCallOiAdded > atmPutOiAdded * 1.3 && atmCallOiAdded > 5_000) {
    atmOiNetBias = "Heavy Call Writing (Bearish)";
  }

  // 3. Multi-Factor 5-Point Confluence Checklist
  const checks: ConfluenceCheck[] = [];

  // Check 1: PCR Trend & Velocity
  const isPcrBullish = effWindowPcr >= 1.05 || rawVelocity > 0.02;
  const isPcrBearish = effWindowPcr <= 0.85 || rawVelocity < -0.02;
  checks.push({
    id: "check-pcr",
    name: "PCR Velocity & Momentum",
    passed: isPcrBullish || isPcrBearish,
    value: `${effWindowPcr.toFixed(2)} (${pcrVelocityLabel})`,
    weight: 20,
    details: isPcrBullish
      ? "Puts actively written, floor strengthening"
      : isPcrBearish
        ? "Calls actively written, ceiling lowering"
        : "Neutral two-way balance",
  });

  // Check 2: Strike Money Flow (ATM +/- 3)
  const isAtmFlowBullish = netAtmOiDelta > 10_000;
  const isAtmFlowBearish = netAtmOiDelta < -10_000;
  checks.push({
    id: "check-atm-flow",
    name: "ATM Institutional Order Flow",
    passed: isAtmFlowBullish || isAtmFlowBearish,
    value:
      netAtmOiDelta > 0
        ? `+${fmtOi(netAtmOiDelta)} PE writing`
        : `${fmtOi(Math.abs(netAtmOiDelta))} CE writing`,
    weight: 20,
    details:
      netAtmOiDelta > 0
        ? "Put desks defending nearby strikes"
        : "Call desks pressuring nearby strikes",
  });

  // Check 3: Price vs Intraday Pivot & VWAP
  const abovePivot = spot >= pivots.pivot;
  checks.push({
    id: "check-pivot",
    name: "Intraday Pivot & VWAP Confluence",
    passed: Math.abs(spot - pivots.pivot) > spot * 0.0008,
    value: abovePivot
      ? `Above Pivot (${fmtSpot(pivots.pivot)})`
      : `Below Pivot (${fmtSpot(pivots.pivot)})`,
    weight: 20,
    details: abovePivot
      ? "Buyers commanding intraday control"
      : "Sellers commanding intraday control",
  });

  // Check 4: Trapped Writer Squeeze Probability
  const isSqueezeActive = institutional.trappedStatus.trapped !== "None";
  checks.push({
    id: "check-squeeze",
    name: "Trapped Writer Gamma Squeeze",
    passed: isSqueezeActive,
    value:
      institutional.trappedStatus.trapped !== "None"
        ? `${institutional.trappedStatus.trapped} Trapped`
        : "Walls Defended",
    weight: 20,
    details: institutional.trappedStatus.description,
  });

  // Check 5: Volume Thrust Confirmation
  const hasVolumeThrust =
    chainPcrVolume != null &&
    (chainPcrVolume >= 1.15 || chainPcrVolume <= 0.85);
  checks.push({
    id: "check-vol",
    name: "Volume Thrust Ratio",
    passed: hasVolumeThrust,
    value:
      chainPcrVolume != null
        ? `${chainPcrVolume.toFixed(2)} Vol PCR`
        : "Balanced Volume",
    weight: 20,
    details:
      chainPcrVolume != null && chainPcrVolume >= 1.0
        ? "High volume buying on puts/support"
        : "High volume buying on calls/resistance",
  });

  // Confluence & Accuracy Score Calculation
  const passedWeights = checks
    .filter((c) => c.passed)
    .reduce((s, c) => s + c.weight, 0);
  const confluenceScore = passedWeights;
  const accuracyScore = Math.min(
    95,
    Math.max(
      50,
      Math.round(
        50 + confluenceScore * 0.35 + Math.abs(institutional.score) * 0.15,
      ),
    ),
  );

  // Overall Bias - 100% harmonized with Real-Time Price Prediction Direction
  let overallBias:
    | "Strong Bullish"
    | "Moderate Bullish"
    | "Neutral / Chop"
    | "Moderate Bearish"
    | "Strong Bearish" = "Neutral / Chop";

  if (pricePrediction.direction === "Bullish") {
    overallBias = Math.abs(institutional.score) >= 30 ? "Strong Bullish" : "Moderate Bullish";
  } else if (pricePrediction.direction === "Bearish") {
    overallBias = Math.abs(institutional.score) >= 30 ? "Strong Bearish" : "Moderate Bearish";
  } else {
    overallBias = "Neutral / Chop";
  }

  // Fakeout Detection
  let fakeoutWarning: string | null = null;
  if (
    spot >= institutional.resistanceWall.strike * 0.998 &&
    institutional.resistanceWall.oiChange > 50_000
  ) {
    fakeoutWarning = `Bull Trap Warning: Spot testing ${institutional.resistanceWall.strike} resistance while call writers continue adding heavy open interest (+${fmtOi(institutional.resistanceWall.oiChange)} CE).`;
  } else if (
    spot <= institutional.supportWall.strike * 1.002 &&
    institutional.supportWall.oiChange > 50_000
  ) {
    fakeoutWarning = `Bear Trap Warning: Spot testing ${institutional.supportWall.strike} support with heavy fresh put writing absorbing downside (+${fmtOi(institutional.supportWall.oiChange)} PE).`;
  }

  // Generate Scalp and Trend Signals
  const isBullish = overallBias.includes("Bullish");
  const isBearish = overallBias.includes("Bearish");
  const favoredSide: "CE" | "PE" = isBearish ? "PE" : "CE";

  const atmRow = strikes.find((s) => s.strike === atmStrike);
  const candidateStrike = atmStrike;
  let currentOptionPrice =
    favoredSide === "CE"
      ? (atmRow?.call.ltp ?? 0)
      : (atmRow?.put.ltp ?? 0);

  if (currentOptionPrice <= 0) {
    const valid = strikes.find((s) => (favoredSide === "CE" ? s.call.ltp : s.put.ltp) > 0);
    if (valid) {
      currentOptionPrice = favoredSide === "CE" ? valid.call.ltp : valid.put.ltp;
    } else {
      currentOptionPrice = 10;
    }
  }

  // Scalp Signal (Fast 1-5 min)
  const scalpRisk = Math.max(
    0.5,
    Math.round(currentOptionPrice * 0.12 * 10) / 10,
  );
  const scalpT1 = Math.round(scalpRisk * 1.6 * 10) / 10;
  const scalpT2 = Math.round(scalpRisk * 2.5 * 10) / 10;

  const scalpSignalId = `signal-scalp-${symbol}-${candidateStrike}-${favoredSide}-${isBullish ? "BULL" : isBearish ? "BEAR" : "CHOP"}`;

  const scalpSignal: LiveIntradaySignal = {
    id: scalpSignalId,
    type: isBullish
      ? "STRONG_BUY_CE"
      : isBearish
        ? "STRONG_BUY_PE"
        : "NO_TRADE_RANGE",
    mode: "scalp",
    symbol,
    strike: candidateStrike,
    optionType: favoredSide,
    action:
      isBullish || isBearish
        ? `BUY ${candidateStrike} ${favoredSide} (SCALP)`
        : "NO TRADE — WAIT FOR BREAKOUT",
    entryMin: Math.max(0.5, Math.round((currentOptionPrice - scalpRisk * 0.1) * 10) / 10),
    entryMax: Math.round((currentOptionPrice + scalpRisk * 0.1) * 10) / 10,
    currentOptionPrice,
    stopLoss: Math.max(
      0.05,
      Math.round((currentOptionPrice - scalpRisk) * 10) / 10,
    ),
    target1: Math.round((currentOptionPrice + scalpT1) * 10) / 10,
    target2: Math.round((currentOptionPrice + scalpT2) * 10) / 10,
    riskPoints: scalpRisk,
    target1Points: scalpT1,
    target2Points: scalpT2,
    riskReward: "1:1.6 (T1) / 1:2.5 (T2)",
    maxRiskPerLot: Math.round(scalpRisk * lotSize),
    target1ProfitPerLot: Math.round(scalpT1 * lotSize),
    target2ProfitPerLot: Math.round(scalpT2 * lotSize),
    status: isBullish || isBearish ? "ACTIVE" : "READY",
    triggerCondition:
      favoredSide === "CE"
        ? `Enter on 1-min candle close above ${spot.toFixed(0)} with Put writing confirmation.`
        : `Enter on 1-min candle breakdown below ${spot.toFixed(0)} with Call writing confirmation.`,
    exitAdvice:
      "Quick scalp horizon (3–10 mins). Exit 70% at Target 1, trail stop to breakeven.",
    confluenceScore,
    generatedAt: Date.now(),
  };

  // Trend Signal (15-60 min momentum)
  const trendRisk = Math.max(
    1,
    Math.round(currentOptionPrice * 0.22 * 10) / 10,
  );
  const trendT1 = Math.round(trendRisk * 2.0 * 10) / 10;
  const trendT2 = Math.round(trendRisk * 3.2 * 10) / 10;

  const trendSignalId = `signal-trend-${symbol}-${candidateStrike}-${favoredSide}-${isBullish ? "BULL" : isBearish ? "BEAR" : "CHOP"}`;

  const trendSignal: LiveIntradaySignal = {
    id: trendSignalId,
    type: isBullish
      ? "STRONG_BUY_CE"
      : isBearish
        ? "STRONG_BUY_PE"
        : "NO_TRADE_RANGE",
    mode: "trend",
    symbol,
    strike: candidateStrike,
    optionType: favoredSide,
    action:
      isBullish || isBearish
        ? `BUY ${candidateStrike} ${favoredSide} (MOMENTUM TREND)`
        : "MARKET IN RANGE CHOP",
    entryMin: Math.max(1, Math.round((currentOptionPrice - 2.5) * 10) / 10),
    entryMax: Math.round((currentOptionPrice + 2.5) * 10) / 10,
    currentOptionPrice,
    stopLoss: Math.max(
      0.5,
      Math.round((currentOptionPrice - trendRisk) * 10) / 10,
    ),
    target1: Math.round((currentOptionPrice + trendT1) * 10) / 10,
    target2: Math.round((currentOptionPrice + trendT2) * 10) / 10,
    riskPoints: trendRisk,
    target1Points: trendT1,
    target2Points: trendT2,
    riskReward: "1:2 (T1) / 1:3.2 (T2)",
    maxRiskPerLot: Math.round(trendRisk * lotSize),
    target1ProfitPerLot: Math.round(trendT1 * lotSize),
    target2ProfitPerLot: Math.round(trendT2 * lotSize),
    status: isBullish || isBearish ? "ACTIVE" : "READY",
    triggerCondition:
      favoredSide === "CE"
        ? `Enter on 5-min candle confirmation above Pivot (${pivots.pivot}).`
        : `Enter on 5-min candle breakdown below Pivot (${pivots.pivot}).`,
    exitAdvice:
      "Trend trade horizon (15–60 mins). Lock 50% profits at Target 1, trail stop to cost.",
    confluenceScore,
    generatedAt: Date.now(),
  };

  return {
    accuracyScore,
    overallBias,
    pcrVelocity: rawVelocity,
    pcrVelocityLabel,
    atmOiNetBias,
    netAtmOiDelta,
    confluenceChecks: checks,
    confluenceScore,
    pivotLevels: pivots,
    fakeoutWarning,
    activeSignals: {
      scalp: scalpSignal,
      trend: trendSignal,
    },
  };
}

export function computeOptionBuyingStrategies(params: {
  symbol: string;
  spot: number;
  open: number;
  high: number;
  low: number;
  prevClose: number | null;
  lotSize: number;
  rows: RawStrike[];
  strikes: StrikeRow[];
  atmStrike: number;
  chainPcr: number | null;
  windowPcr: number | null;
  chainPcrVolume: number | null;
  institutional: InstitutionalAnalysis;
  pivots: PivotLevels;
  sessionWindow: SessionWindowInfo;
  dteDays: number;
  isExpiryDay: boolean;
  pricePrediction: RealtimePricePrediction;
}): {
  strategies: OptionBuyingStrategy[];
  activeStrategy: OptionBuyingStrategy;
} {
  const {
    spot,
    high,
    low,
    lotSize,
    rows,
    strikes,
    atmStrike,
    chainPcr,
    chainPcrVolume,
    institutional,
    pivots,
    sessionWindow,
    isExpiryDay,
    pricePrediction,
  } = params;

  // Expected Value Helper: EV = (WinRate * Gain) - (LossRate * Loss)
  const calcEv = (winRatePct: number, t1Profit: number, maxRisk: number) => {
    const winRate = winRatePct / 100;
    const ev = Math.round(winRate * t1Profit - (1 - winRate) * maxRisk);
    const evRatio = maxRisk > 0 ? Math.round((ev / maxRisk) * 100) / 100 : 0;
    return { expectedValuePerLot: ev, expectedValueRatio: evRatio };
  };

  // Determine dynamic strike step (e.g. 50 for NIFTY, 100 for BANKNIFTY, 10/20 for stocks)
  const strikeStep = detectStrikeStep(
    rows,
    spot > 30000 ? 100 : spot > 15000 ? 50 : spot > 2000 ? 20 : 10,
  );

  const strikeMap = new Map<number, StrikeRow>();
  for (const s of strikes) {
    strikeMap.set(s.strike, s);
  }

  // Helper to find option premium for a strike and side
  const getOptionData = (strike: number, side: "CE" | "PE") => {
    let row = strikeMap.get(strike);
    let ltp = side === "CE" ? row?.call.ltp ?? 0 : row?.put.ltp ?? 0;

    // Fallback if ltp is 0 or unlisted: find closest available strike with ltp > 0
    if (ltp <= 0) {
      const closestRow = strikes.find((s) => (side === "CE" ? s.call.ltp : s.put.ltp) > 0);
      if (closestRow) {
        row = closestRow;
        strike = closestRow.strike;
        ltp = side === "CE" ? closestRow.call.ltp : closestRow.put.ltp;
      }
    }

    const intrinsic = Math.max(0, side === "CE" ? spot - strike : strike - spot);
    const timeValue = Math.max(0, ltp - intrinsic);
    const capitalPerLot = Math.round(ltp * lotSize);
    const deltaEst = estimateDelta(spot, strike, side, params.dteDays);
    const moneyness: "ITM" | "ATM" | "OTM" =
      intrinsic > strikeStep * 0.4 ? "ITM" : Math.abs(spot - strike) <= strikeStep * 0.4 ? "ATM" : "OTM";

    return {
      strike,
      ltp,
      intrinsic: Math.round(intrinsic * 10) / 10,
      timeValue: Math.round(timeValue * 10) / 10,
      capitalPerLot,
      deltaEst,
      moneyness,
    };
  };

  const dayRange = Math.max(1, high - low);
  const distToHigh = Math.abs(high - spot);
  const distToLow = Math.abs(spot - low);
  const distVwap = Math.abs(spot - pivots.vwapEstimate);

  // Proportional distance thresholds scaling from index (~50,000) to stocks (~700)
  const thresholdClose = Math.max(strikeStep * 0.6, spot * 0.0015);
  const thresholdWatch = Math.max(strikeStep * 1.5, spot * 0.0035);

  const isBullish = pricePrediction.direction === "Bullish";
  const isBearish = pricePrediction.direction === "Bearish";
  const isRangebound = pricePrediction.direction === "Rangebound / Pinning";

  // ==========================================
  // 1. STRATEGY: Gamma Squeeze & Trapped Writer Breakout
  // ==========================================
  let gammaSide: "CE" | "PE" = "CE";
  if (institutional.trappedStatus.trapped === "Calls") {
    gammaSide = "CE";
  } else if (institutional.trappedStatus.trapped === "Puts") {
    gammaSide = "PE";
  } else if (isBullish) {
    gammaSide = "CE";
  } else if (isBearish) {
    gammaSide = "PE";
  } else if (institutional.score >= 10) {
    gammaSide = "CE";
  } else if (institutional.score <= -10) {
    gammaSide = "PE";
  } else {
    gammaSide = spot >= pivots.pivot ? "CE" : "PE";
  }

  const gammaWallStrike =
    gammaSide === "CE" ? institutional.resistanceWall.strike : institutional.supportWall.strike;
  const distToGammaWall = Math.abs(spot - gammaWallStrike);
  const isGammaTrapped = institutional.trappedStatus.trapped !== "None";

  let gammaStatus: "ACTIVE_SIGNAL" | "ARMED_WATCHING" | "BLOCKED_NO_EDGE" = "BLOCKED_NO_EDGE";
  let gammaReason = "";
  let gammaQuality = 30;

  if (
    isGammaTrapped &&
    ((isBullish && institutional.trappedStatus.trapped === "Calls") ||
      (isBearish && institutional.trappedStatus.trapped === "Puts"))
  ) {
    gammaStatus = "ACTIVE_SIGNAL";
    gammaReason = `Trapped writers active at ${gammaWallStrike}! Short covering acceleration in progress.`;
    gammaQuality = 92;
  } else if (!isRangebound && distToGammaWall <= thresholdClose && Math.abs(institutional.score) >= 15) {
    gammaStatus = "ACTIVE_SIGNAL";
    gammaReason = `Spot within ${distToGammaWall.toFixed(0)} pts of ${gammaWallStrike} wall with aggressive institutional pressure.`;
    gammaQuality = 80;
  } else if (!isRangebound && distToGammaWall <= thresholdWatch) {
    gammaStatus = "ARMED_WATCHING";
    gammaReason = `Watching for squeeze breakout test within ${distToGammaWall.toFixed(0)} pts of ${gammaWallStrike} wall.`;
    gammaQuality = 64;
  } else {
    gammaStatus = "BLOCKED_NO_EDGE";
    gammaReason = isRangebound
      ? "Market in rangebound chop; breakout odds low and time decay hazard is elevated."
      : "No trapped writers detected; spot is outside gamma squeeze breakout strike zones.";
    gammaQuality = 25;
  }

  // Time-of-Day Enhancements for Gamma Squeeze
  if (sessionWindow.id === "afternoon_gamma_wave") {
    gammaQuality = Math.min(99, gammaQuality + (isExpiryDay ? 20 : 10));
    if (isExpiryDay) {
      gammaReason = `[0-DTE High-Speed Gamma Wave] ${gammaReason}`;
    }
  } else if (sessionWindow.id === "morning_power_hour") {
    gammaQuality = Math.min(98, gammaQuality + 8);
  }

  const gammaOption = getOptionData(atmStrike, gammaSide);
  const gammaSlRisk = Math.max(0.5, Math.round(gammaOption.ltp * (isExpiryDay ? 0.18 : 0.22) * 10) / 10);
  const gammaSl = Math.max(0.05, Math.round((gammaOption.ltp - gammaSlRisk) * 10) / 10);
  const gammaT1 = Math.round(gammaSlRisk * 2.0 * 10) / 10;
  const gammaT2 = Math.round(gammaSlRisk * 3.5 * 10) / 10;
  const gammaEv = calcEv(40, gammaT1 * lotSize, gammaSlRisk * lotSize);

  const gammaSqueezeStrategy: OptionBuyingStrategy = {
    id: "gamma_squeeze",
    name: "Gamma Squeeze / Trapped Writer Breakout",
    tagline: "Exploits rapid short-covering surges when option writers get caught offside at key walls",
    expectedWinRate: "38%–42% (High Payoff 1:3.5 R:R)",
    riskRewardRatio: "1:2.0 (T1) / 1:3.5 (T2)",
    status: gammaStatus,
    statusReason: gammaReason,
    qualityScore: gammaQuality,
    direction: gammaSide,
    recommendedOption: {
      strike: gammaOption.strike,
      type: gammaSide,
      ltp: gammaOption.ltp,
      deltaEst: gammaOption.deltaEst,
      moneyness: gammaOption.moneyness,
      intrinsicValue: gammaOption.intrinsic,
      timeValue: gammaOption.timeValue,
      capitalPerLot: gammaOption.capitalPerLot,
    },
    entryZone: {
      min: Math.max(0.5, Math.round((gammaOption.ltp - gammaSlRisk * 0.1) * 10) / 10),
      max: Math.round((gammaOption.ltp + gammaSlRisk * 0.1) * 10) / 10,
    },
    stopLoss: gammaSl,
    slRiskPoints: gammaSlRisk,
    maxRiskPerLot: Math.round(gammaSlRisk * lotSize),
    target1: Math.round((gammaOption.ltp + gammaT1) * 10) / 10,
    target1Points: gammaT1,
    target1ProfitPerLot: Math.round(gammaT1 * lotSize),
    target2: Math.round((gammaOption.ltp + gammaT2) * 10) / 10,
    target2Points: gammaT2,
    target2ProfitPerLot: Math.round(gammaT2 * lotSize),
    expectedValuePerLot: gammaEv.expectedValuePerLot,
    expectedValueRatio: gammaEv.expectedValueRatio,
    thetaRisk: "Moderate",
    entryTrigger: `Enter upon confirmed 3-min close beyond ${gammaWallStrike} with sharp OI liquidation or volume thrust.`,
    exitRule: "Exit 60% at Target 1 (+2R). Trail stop loss to cost immediately. Let remaining 40% ride for gamma expansion toward Target 2.",
    confluenceFactors: [
      {
        factor: "Trapped Writer Status",
        passed: isGammaTrapped || distToGammaWall <= thresholdClose,
        value: isGammaTrapped ? `${institutional.trappedStatus.trapped} Trapped` : `${distToGammaWall.toFixed(0)} pts to wall`,
      },
      {
        factor: "Volume Thrust (> 1.05x)",
        passed: gammaSide === "CE" ? (chainPcrVolume ?? 1) >= 1.05 : (chainPcrVolume ?? 1) <= 0.95,
        value: chainPcrVolume ? `${chainPcrVolume.toFixed(2)} Vol PCR` : "N/A",
      },
      {
        factor: "Institutional Flow Score",
        passed: gammaSide === "CE" ? institutional.score >= 12 : institutional.score <= -12,
        value: `${institutional.score > 0 ? "+" : ""}${institutional.score}`,
      },
    ],
  };

  // ==========================================
  // 2. STRATEGY: Institutional VWAP & Central Pivot Dip Buyer
  // ==========================================
  const vwapSide: "CE" | "PE" =
    isBullish
      ? "CE"
      : isBearish
        ? "PE"
        : spot >= pivots.vwapEstimate && institutional.score >= -10
          ? "CE"
          : spot < pivots.vwapEstimate && institutional.score <= 10
            ? "PE"
            : institutional.score >= 0
              ? "CE"
              : "PE";

  // ITM 1 Strike for Intrinsic Value Protection
  const itmStrike =
    vwapSide === "CE" ? atmStrike - strikeStep : atmStrike + strikeStep;
  const itmOption = getOptionData(itmStrike, vwapSide);

  let vwapStatus: "ACTIVE_SIGNAL" | "ARMED_WATCHING" | "BLOCKED_NO_EDGE" = "BLOCKED_NO_EDGE";
  let vwapReason = "";
  let vwapQuality = 35;

  if (
    !isRangebound &&
    distVwap <= thresholdClose &&
    ((vwapSide === "CE" && spot >= pivots.vwapEstimate - thresholdClose * 0.4) ||
      (vwapSide === "PE" && spot <= pivots.vwapEstimate + thresholdClose * 0.4))
  ) {
    vwapStatus = "ACTIVE_SIGNAL";
    vwapReason = `Spot within ${distVwap.toFixed(0)} pts of VWAP (${pivots.vwapEstimate.toFixed(0)}), providing high-confluence pullback value.`;
    vwapQuality = 88;
  } else if (!isRangebound && distVwap <= thresholdWatch) {
    vwapStatus = "ARMED_WATCHING";
    vwapReason = `Watching for pullback test towards VWAP (${pivots.vwapEstimate.toFixed(0)}). Currently ${distVwap.toFixed(0)} pts away.`;
    vwapQuality = 66;
  } else {
    vwapStatus = "BLOCKED_NO_EDGE";
    vwapReason = isRangebound
      ? "Spot consolidating around VWAP in rangebound chop. Buying naked options faces theta erosion."
      : `Spot is overextended ${distVwap.toFixed(0)} pts from VWAP. Chasing here creates poor risk-reward.`;
    vwapQuality = 28;
  }

  // Time-of-Day Enhancements for VWAP Pullback:
  if (sessionWindow.id === "midday_theta_trap") {
    vwapQuality = Math.min(96, vwapQuality + 8);
    vwapReason += " [Midday ITM Cushion Active]";
  }

  const vwapSlRisk = Math.max(0.5, Math.round(itmOption.ltp * 0.18 * 10) / 10);
  const vwapSl = Math.max(0.05, Math.round((itmOption.ltp - vwapSlRisk) * 10) / 10);
  const vwapT1 = Math.round(vwapSlRisk * 1.8 * 10) / 10;
  const vwapT2 = Math.round(vwapSlRisk * 2.8 * 10) / 10;
  const vwapEv = calcEv(54, vwapT1 * lotSize, vwapSlRisk * lotSize);

  const vwapPullbackStrategy: OptionBuyingStrategy = {
    id: "vwap_pullback",
    name: "Institutional VWAP & Central Pivot Dip Buyer",
    tagline: "High win-rate pullback entry using 1-strike ITM for intrinsic protection against time decay",
    expectedWinRate: "52%–56% (Intrinsic Shield)",
    riskRewardRatio: "1:1.8 (T1) / 1:2.8 (T2)",
    status: vwapStatus,
    statusReason: vwapReason,
    qualityScore: vwapQuality,
    direction: vwapSide,
    recommendedOption: {
      strike: itmOption.strike,
      type: vwapSide,
      ltp: itmOption.ltp,
      deltaEst: itmOption.deltaEst,
      moneyness: itmOption.moneyness,
      intrinsicValue: itmOption.intrinsic,
      timeValue: itmOption.timeValue,
      capitalPerLot: itmOption.capitalPerLot,
    },
    entryZone: {
      min: Math.max(0.5, Math.round((itmOption.ltp - vwapSlRisk * 0.1) * 10) / 10),
      max: Math.round((itmOption.ltp + vwapSlRisk * 0.1) * 10) / 10,
    },
    stopLoss: vwapSl,
    slRiskPoints: vwapSlRisk,
    maxRiskPerLot: Math.round(vwapSlRisk * lotSize),
    target1: Math.round((itmOption.ltp + vwapT1) * 10) / 10,
    target1Points: vwapT1,
    target1ProfitPerLot: Math.round(vwapT1 * lotSize),
    target2: Math.round((itmOption.ltp + vwapT2) * 10) / 10,
    target2Points: vwapT2,
    target2ProfitPerLot: Math.round(vwapT2 * lotSize),
    expectedValuePerLot: vwapEv.expectedValuePerLot,
    expectedValueRatio: vwapEv.expectedValueRatio,
    thetaRisk: "Low (Intrinsic Cushion)",
    entryTrigger: `Enter when spot touches VWAP (${pivots.vwapEstimate.toFixed(0)}) and prints a 5-min rejection wick with directional writing support.`,
    exitRule: "Exit 70% at Target 1 (+1.8R). Move stop loss to breakeven immediately. Hold remainder for central pivot extension.",
    confluenceFactors: [
      {
        factor: "VWAP Pullback Proximity",
        passed: distVwap <= thresholdClose,
        value: `${distVwap.toFixed(0)} pts from VWAP`,
      },
      {
        factor: "Central Pivot Support/Resistance",
        passed: vwapSide === "CE" ? spot >= pivots.pivot - thresholdClose * 0.5 : spot <= pivots.pivot + thresholdClose * 0.5,
        value: `Pivot: ${pivots.pivot.toFixed(0)}`,
      },
      {
        factor: "Intrinsic Cushion (> 35% of Premium)",
        passed: itmOption.intrinsic >= itmOption.ltp * 0.35,
        value: `₹${itmOption.intrinsic} (${Math.round((itmOption.intrinsic / Math.max(1, itmOption.ltp)) * 100)}%)`,
      },
    ],
  };

  // ==========================================
  // 3. STRATEGY: 15-Minute Opening Range Breakout (ORB)
  // ==========================================
  const orbSide: "CE" | "PE" =
    isBullish
      ? "CE"
      : isBearish
        ? "PE"
        : distToHigh < distToLow
          ? "CE"
          : "PE";
  const orbOption = getOptionData(atmStrike, orbSide);

  let orbStatus: "ACTIVE_SIGNAL" | "ARMED_WATCHING" | "BLOCKED_NO_EDGE" = "BLOCKED_NO_EDGE";
  let orbReason = "";
  let orbQuality = 25;

  const minDayRange = Math.max(strikeStep * 0.8, spot * 0.003);
  if (
    !isRangebound &&
    dayRange >= minDayRange &&
    ((orbSide === "CE" && spot >= high - thresholdClose * 0.4) ||
      (orbSide === "PE" && spot <= low + thresholdClose * 0.4))
  ) {
    orbStatus = "ACTIVE_SIGNAL";
    orbReason = `Spot breaking ${orbSide === "CE" ? `Day High (${high.toFixed(0)})` : `Day Low (${low.toFixed(0)})`} with directional expansion.`;
    orbQuality = 84;
  } else if (
    !isRangebound &&
    ((orbSide === "CE" && distToHigh <= thresholdClose) || (orbSide === "PE" && distToLow <= thresholdClose))
  ) {
    orbStatus = "ARMED_WATCHING";
    orbReason = `Approaching ${orbSide === "CE" ? `Day High (${high.toFixed(0)})` : `Day Low (${low.toFixed(0)})`}. Awaiting breakout trigger.`;
    orbQuality = 62;
  } else {
    orbStatus = "BLOCKED_NO_EDGE";
    orbReason = isRangebound
      ? "Market consolidating within rangebound corridor. High theta decay risk for breakout trades."
      : "Spot is trapped in mid-range consolidation between High and Low. High theta decay risk.";
    orbQuality = 20;
  }

  // Time-of-Day Enhancements for ORB:
  if (sessionWindow.id === "morning_power_hour") {
    orbQuality = Math.min(98, orbQuality + 14);
  } else if (sessionWindow.id === "midday_theta_trap") {
    orbQuality = Math.max(10, orbQuality - 25);
    if (orbStatus !== "ACTIVE_SIGNAL") {
      orbStatus = "BLOCKED_NO_EDGE";
      orbReason = "Midday Theta Trap active (11:30–13:15 IST). Breakout volume has evaporated; high time decay risk.";
    }
  }

  const orbSlRisk = Math.max(0.5, Math.round(orbOption.ltp * 0.25 * 10) / 10);
  const orbSl = Math.max(0.05, Math.round((orbOption.ltp - orbSlRisk) * 10) / 10);
  const orbT1 = Math.round(orbSlRisk * 2.0 * 10) / 10;
  const orbT2 = Math.round(orbSlRisk * 3.2 * 10) / 10;
  const orbEv = calcEv(46, orbT1 * lotSize, orbSlRisk * lotSize);

  const orbBreakoutStrategy: OptionBuyingStrategy = {
    id: "orb_breakout",
    name: "15-Minute Opening Range Breakout (ORB)",
    tagline: "Captures explosive morning boundary expansions confirmed by Volume PCR thrust",
    expectedWinRate: "44%–48% (High Velocity Momentum)",
    riskRewardRatio: "1:2.0 (T1) / 1:3.2 (T2)",
    status: orbStatus,
    statusReason: orbReason,
    qualityScore: orbQuality,
    direction: orbSide,
    recommendedOption: {
      strike: orbOption.strike,
      type: orbSide,
      ltp: orbOption.ltp,
      deltaEst: orbOption.deltaEst,
      moneyness: orbOption.moneyness,
      intrinsicValue: orbOption.intrinsic,
      timeValue: orbOption.timeValue,
      capitalPerLot: orbOption.capitalPerLot,
    },
    entryZone: {
      min: Math.max(0.5, Math.round((orbOption.ltp - orbSlRisk * 0.1) * 10) / 10),
      max: Math.round((orbOption.ltp + orbSlRisk * 0.1) * 10) / 10,
    },
    stopLoss: orbSl,
    slRiskPoints: orbSlRisk,
    maxRiskPerLot: Math.round(orbSlRisk * lotSize),
    target1: Math.round((orbOption.ltp + orbT1) * 10) / 10,
    target1Points: orbT1,
    target1ProfitPerLot: Math.round(orbT1 * lotSize),
    target2: Math.round((orbOption.ltp + orbT2) * 10) / 10,
    target2Points: orbT2,
    target2ProfitPerLot: Math.round(orbT2 * lotSize),
    expectedValuePerLot: orbEv.expectedValuePerLot,
    expectedValueRatio: orbEv.expectedValueRatio,
    thetaRisk: "Moderate",
    entryTrigger: `Enter upon 5-min candle breakout beyond ${orbSide === "CE" ? high.toFixed(0) : low.toFixed(0)} with Volume PCR expansion.`,
    exitRule: "Book 50% at Target 1 (+2R). Trail stop loss to breakout candle high/low to protect capital.",
    confluenceFactors: [
      {
        factor: "Breakout Boundary Test",
        passed: orbSide === "CE" ? distToHigh <= thresholdClose : distToLow <= thresholdClose,
        value: `${(orbSide === "CE" ? distToHigh : distToLow).toFixed(0)} pts to barrier`,
      },
      {
        factor: "Opening Range Breadth",
        passed: dayRange >= minDayRange,
        value: `${dayRange.toFixed(0)} pts range`,
      },
      {
        factor: "Volume Confirmation",
        passed: orbSide === "CE" ? (chainPcrVolume ?? 1) >= 1.05 : (chainPcrVolume ?? 1) <= 0.95,
        value: chainPcrVolume ? `${chainPcrVolume.toFixed(2)} Vol PCR` : "Neutral",
      },
    ],
  };

  // ==========================================
  // 4. STRATEGY: ATM Intraday Momentum Trend Runner
  // ==========================================
  const trendSide: "CE" | "PE" =
    isBullish
      ? "CE"
      : isBearish
        ? "PE"
        : institutional.score >= 12
          ? "CE"
          : institutional.score <= -12
            ? "PE"
            : spot >= pivots.pivot
              ? "CE"
              : "PE";

  const trendOption = getOptionData(atmStrike, trendSide);

  let trendStatus: "ACTIVE_SIGNAL" | "ARMED_WATCHING" | "BLOCKED_NO_EDGE" = "BLOCKED_NO_EDGE";
  let trendReason = "";
  let trendQuality = 20;

  if (
    !isRangebound &&
    Math.abs(institutional.score) >= 20 &&
    ((trendSide === "CE" && (chainPcr ?? 1) >= 1.02) || (trendSide === "PE" && (chainPcr ?? 1) <= 0.98))
  ) {
    trendStatus = "ACTIVE_SIGNAL";
    trendReason = `Institutional score (${institutional.score > 0 ? "+" : ""}${institutional.score}) and PCR strongly aligned for trend extension.`;
    trendQuality = 86;
  } else if (!isRangebound && Math.abs(institutional.score) >= 12) {
    trendStatus = "ARMED_WATCHING";
    trendReason = `Trend forming with score ${institutional.score > 0 ? "+" : ""}${institutional.score}. Awaiting clear volume confirmation.`;
    trendQuality = 60;
  } else {
    trendStatus = "BLOCKED_NO_EDGE";
    trendReason = isRangebound
      ? "Market in rangebound chop (no directional trend). Severe theta decay hazard for naked option buyers."
      : `Market lacking strong trend conviction (Score ${institutional.score}). Severe theta decay hazard for naked option buyers.`;
    trendQuality = 18;
  }

  // Time-of-Day Enhancements for Momentum Trend
  if (sessionWindow.id === "midday_theta_trap") {
    trendQuality = Math.max(15, trendQuality - 18);
  } else if (sessionWindow.id === "european_open") {
    trendQuality = Math.min(95, trendQuality + 10);
  }

  const trendSlRisk = Math.max(0.5, Math.round(trendOption.ltp * 0.20 * 10) / 10);
  const trendSl = Math.max(0.05, Math.round((trendOption.ltp - trendSlRisk) * 10) / 10);
  const trendT1 = Math.round(trendSlRisk * 2.0 * 10) / 10;
  const trendT2 = Math.round(trendSlRisk * 3.0 * 10) / 10;
  const trendEv = calcEv(48, trendT1 * lotSize, trendSlRisk * lotSize);

  const momentumTrendStrategy: OptionBuyingStrategy = {
    id: "momentum_trend",
    name: "ATM Intraday Momentum Trend Runner",
    tagline: "Systematic trend continuation with strict 1:2 / 1:3 R:R and trailing discipline",
    expectedWinRate: "46%–50% (Balanced 1:2.5 Edge)",
    riskRewardRatio: "1:2.0 (T1) / 1:3.0 (T2)",
    status: trendStatus,
    statusReason: trendReason,
    qualityScore: trendQuality,
    direction: trendSide,
    recommendedOption: {
      strike: trendOption.strike,
      type: trendSide,
      ltp: trendOption.ltp,
      deltaEst: trendOption.deltaEst,
      moneyness: trendOption.moneyness,
      intrinsicValue: trendOption.intrinsic,
      timeValue: trendOption.timeValue,
      capitalPerLot: trendOption.capitalPerLot,
    },
    entryZone: {
      min: Math.max(0.5, Math.round((trendOption.ltp - trendSlRisk * 0.1) * 10) / 10),
      max: Math.round((trendOption.ltp + trendSlRisk * 0.1) * 10) / 10,
    },
    stopLoss: trendSl,
    slRiskPoints: trendSlRisk,
    maxRiskPerLot: Math.round(trendSlRisk * lotSize),
    target1: Math.round((trendOption.ltp + trendT1) * 10) / 10,
    target1Points: trendT1,
    target1ProfitPerLot: Math.round(trendT1 * lotSize),
    target2: Math.round((trendOption.ltp + trendT2) * 10) / 10,
    target2Points: trendT2,
    target2ProfitPerLot: Math.round(trendT2 * lotSize),
    expectedValuePerLot: trendEv.expectedValuePerLot,
    expectedValueRatio: trendEv.expectedValueRatio,
    thetaRisk: "Moderate",
    entryTrigger: `Enter on 15-min trend confirmation pullback above/below Central Pivot (${pivots.pivot.toFixed(0)}).`,
    exitRule: "Lock 50% at Target 1 (+2R). Trail stop loss by 20% of remaining premium to ride intraday runner.",
    confluenceFactors: [
      {
        factor: "Institutional Flow Score (>= |20|)",
        passed: Math.abs(institutional.score) >= 20,
        value: `${institutional.score > 0 ? "+" : ""}${institutional.score}`,
      },
      {
        factor: "Chain PCR Directional Alignment",
        passed: trendSide === "CE" ? (chainPcr ?? 1) >= 1.02 : (chainPcr ?? 1) <= 0.98,
        value: chainPcr ? `${chainPcr.toFixed(2)} PCR` : "N/A",
      },
      {
        factor: "Central Pivot Hierarchy",
        passed: trendSide === "CE" ? spot >= pivots.pivot : spot <= pivots.pivot,
        value: spot >= pivots.pivot ? "Above Pivot" : "Below Pivot",
      },
    ],
  };

  const strategies: OptionBuyingStrategy[] = [
    gammaSqueezeStrategy,
    vwapPullbackStrategy,
    orbBreakoutStrategy,
    momentumTrendStrategy,
  ];

  // Pick active strategy: Highest quality score among ACTIVE_SIGNAL, or fallback to highest among ARMED, or highest overall
  const activeSignals = strategies.filter((s) => s.status === "ACTIVE_SIGNAL");
  const armedSignals = strategies.filter((s) => s.status === "ARMED_WATCHING");

  let activeStrategy: OptionBuyingStrategy;
  if (activeSignals.length > 0) {
    activeStrategy = activeSignals.reduce((best, cur) => (cur.qualityScore > best.qualityScore ? cur : best));
  } else if (armedSignals.length > 0) {
    activeStrategy = armedSignals.reduce((best, cur) => (cur.qualityScore > best.qualityScore ? cur : best));
  } else {
    activeStrategy = strategies.reduce((best, cur) => (cur.qualityScore > best.qualityScore ? cur : best));
  }

  return {
    strategies,
    activeStrategy,
  };
}

