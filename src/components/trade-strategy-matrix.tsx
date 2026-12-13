import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  Calculator,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Flame,
  Gauge,
  HelpCircle,
  Hourglass,
  Info,
  Layers,
  LineChart,
  Lock,
  Percent,
  Play,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
  XCircle,
  Zap,
} from "lucide-react";
import type { OptionBuyingStrategy, OptionBuyingStrategyId, PcrSnapshot } from "@/lib/nifty/types";
import { fmtInt, fmtOi, fmtSigned, fmtSpot } from "@/lib/nifty/format";
import { playAlertSound } from "@/lib/nifty/audio-alerts";
import { cn } from "@/lib/utils";

const CAPITAL_OPTIONS = [25_000, 50_000, 100_000, 250_000, 500_000];
const RISK_OPTIONS = [1.0, 1.5, 2.0, 3.0];

export function TradeStrategyMatrix({ snapshot }: { snapshot: PcrSnapshot }) {
  const spot = snapshot.spot;
  const lotSize = snapshot.lotSize || 65;
  const strategies = snapshot.optionBuyingStrategies || [];
  const activeBuyingStrategy = snapshot.activeBuyingStrategy;
  const sessionWindow = snapshot.sessionWindow;

  // Selected strategy tab
  const [selectedId, setSelectedId] = useState<OptionBuyingStrategyId>(
    activeBuyingStrategy?.id || strategies[0]?.id || "gamma_squeeze",
  );

  // Interactive Portfolio Risk Sizer state
  const [userCapital, setUserCapital] = useState<number>(50_000);
  const [userRiskPct, setUserRiskPct] = useState<number>(2.0);
  const [paperExecuted, setPaperExecuted] = useState<boolean>(false);

  // Sync if snapshot changes
  useEffect(() => {
    if (activeBuyingStrategy && !strategies.some((s) => s.id === selectedId)) {
      setSelectedId(activeBuyingStrategy.id);
    }
  }, [activeBuyingStrategy, strategies, selectedId]);

  const currentStrategy: OptionBuyingStrategy =
    strategies.find((s) => s.id === selectedId) ||
    activeBuyingStrategy ||
    strategies[0];

  if (!currentStrategy) {
    return null;
  }

  const opt = currentStrategy.recommendedOption;
  const isCe = opt.type === "CE";
  const isBlocked = currentStrategy.status === "BLOCKED_NO_EDGE";
  const isActive = currentStrategy.status === "ACTIVE_SIGNAL";
  const isArmed = currentStrategy.status === "ARMED_WATCHING";

  // Portfolio Risk Calculations
  const riskBudget = Math.round((userCapital * userRiskPct) / 100);
  const maxRiskPerLot = currentStrategy.maxRiskPerLot;
  const maxLotsByRisk = maxRiskPerLot > 0 ? Math.floor(riskBudget / maxRiskPerLot) : 0;
  const maxLotsByCapital = opt.capitalPerLot > 0 ? Math.floor(userCapital / opt.capitalPerLot) : 0;
  const allowedLots = Math.max(0, Math.min(maxLotsByRisk, maxLotsByCapital));
  const totalRiskForAllowed = allowedLots * maxRiskPerLot;
  const actualRiskPct = userCapital > 0 ? (totalRiskForAllowed / userCapital) * 100 : 0;
  const capitalRequiredForAllowed = allowedLots * opt.capitalPerLot;
  const minCapFor1Lot = Math.max(
    opt.capitalPerLot,
    maxRiskPerLot > 0 ? Math.round(maxRiskPerLot / (userRiskPct / 100)) : opt.capitalPerLot,
  );

  // Handle Quick Paper Trade
  const handleExecutePaper = () => {
    playAlertSound("buy", 0.4, true);
    setPaperExecuted(true);
    setTimeout(() => {
      setPaperExecuted(false);
    }, 3500);
  };

  // Scenario simulator spots
  const simulationScenarios = [
    {
      name: "-1.0% Adverse Drop",
      spotLevel: Math.round(spot * 0.99 * 10) / 10,
      deltaMove: -spot * 0.01,
      tag: "Deep Pullback",
    },
    {
      name: "-0.5% Retracement",
      spotLevel: Math.round(spot * 0.995 * 10) / 10,
      deltaMove: -spot * 0.005,
      tag: "Minor Dip",
    },
    {
      name: "Current Spot (Flat)",
      spotLevel: spot,
      deltaMove: 0,
      tag: "Consolidation",
    },
    {
      name: "+0.5% Initial Move",
      spotLevel: Math.round(spot * 1.005 * 10) / 10,
      deltaMove: spot * 0.005,
      tag: "Momentum",
    },
    {
      name: `Target 1 (+${currentStrategy.target1Points.toFixed(1)} pts)`,
      spotLevel: Math.round(
        (isCe
          ? spot + currentStrategy.target1Points / Math.max(0.3, opt.deltaEst)
          : spot - currentStrategy.target1Points / Math.max(0.3, opt.deltaEst)) * 10,
      ) / 10,
      deltaMove: isCe
        ? currentStrategy.target1Points / Math.max(0.3, opt.deltaEst)
        : -currentStrategy.target1Points / Math.max(0.3, opt.deltaEst),
      tag: "Target 1 (1:2 R:R)",
    },
    {
      name: `Target 2 (+${currentStrategy.target2Points.toFixed(1)} pts)`,
      spotLevel: Math.round(
        (isCe
          ? spot + currentStrategy.target2Points / Math.max(0.3, opt.deltaEst)
          : spot - currentStrategy.target2Points / Math.max(0.3, opt.deltaEst)) * 10,
      ) / 10,
      deltaMove: isCe
        ? currentStrategy.target2Points / Math.max(0.3, opt.deltaEst)
        : -currentStrategy.target2Points / Math.max(0.3, opt.deltaEst),
      tag: "Target 2 (Runner)",
    },
  ];

  return (
    <section className="flex flex-col gap-6 rounded-2xl bg-bg-elevated p-4 shadow-[var(--shadow-border)] sm:p-6">
      {/* 1. Header with Quant Strategy Authority */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-accent" />
            <p className="text-xs font-medium tracking-widest text-muted uppercase">
              Quant Option Buying Master Hub
            </p>
          </div>
          <h2 className="mt-1 text-xl font-medium tracking-tight text-fg sm:text-2xl">
            Most Successful Option Buying Strategies
          </h2>
          <p className="mt-1 text-xs text-subtle">
            Empirically tested derivative models engineered for index options to beat time decay through Gamma spikes, VWAP value dips, and directional momentum.
          </p>
        </div>

        {/* Global Strategy Health & Rules */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-border bg-bg-muted/70 px-3 py-1.5 text-xs">
            <ShieldCheck className="size-3.5 text-put" />
            <span className="text-muted">Theta Defense:</span>
            <span className="font-semibold text-fg">Active Filter</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-border bg-bg-muted/70 px-3 py-1.5 text-xs">
            <Gauge className="size-3.5 text-accent" />
            <span className="text-muted">Min R:R:</span>
            <span className="font-mono font-semibold text-fg">1:2 to 1:3.5</span>
          </div>
        </div>
      </div>

      {/* 2. Intraday Session Phase & Theta Clock Banner */}
      {sessionWindow && (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs",
            sessionWindow.id === "morning_power_hour" && "border-put/40 bg-put/5",
            sessionWindow.id === "midday_theta_trap" && "border-call/40 bg-call/5",
            sessionWindow.id === "afternoon_gamma_wave" && "border-accent/40 bg-accent/5",
            sessionWindow.id !== "morning_power_hour" &&
              sessionWindow.id !== "midday_theta_trap" &&
              sessionWindow.id !== "afternoon_gamma_wave" &&
              "border-border bg-bg-muted/60",
          )}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-lg",
                sessionWindow.id === "morning_power_hour" && "bg-put/20 text-put",
                sessionWindow.id === "midday_theta_trap" && "bg-call/20 text-call",
                sessionWindow.id === "afternoon_gamma_wave" && "bg-accent/20 text-accent",
                sessionWindow.id === "market_closed" && "bg-muted/20 text-muted",
              )}
            >
              <Clock className="size-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-fg">{sessionWindow.label}</span>
                <span
                  className={cn(
                    "rounded px-2 py-0.5 font-mono text-[0.625rem] font-bold uppercase",
                    sessionWindow.id === "morning_power_hour" && "bg-put/20 text-put",
                    sessionWindow.id === "midday_theta_trap" && "bg-call/20 text-call",
                    sessionWindow.id === "afternoon_gamma_wave" && "bg-accent/20 text-accent",
                    sessionWindow.id === "market_closed" && "bg-border text-muted",
                  )}
                >
                  {sessionWindow.badge}
                </span>
                <span className="rounded bg-bg-elevated px-2 py-0.5 font-mono text-[0.625rem] font-semibold text-subtle border border-border">
                  {snapshot.isExpiryDay ? "🔥 0-DTE Expiry Day" : `${snapshot.dteDays} DTE`}
                </span>
              </div>
              <p className="mt-0.5 text-[0.6875rem] text-subtle">
                {sessionWindow.tradingAdvice}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[0.6875rem]">
            <span className="text-muted">Theta Decay Speed:</span>
            <span
              className={cn(
                "font-bold",
                sessionWindow.thetaHazardLevel.includes("Low") && "text-put",
                sessionWindow.thetaHazardLevel.includes("Moderate") && "text-accent",
                sessionWindow.thetaHazardLevel.includes("Severe") && "text-call",
              )}
            >
              {sessionWindow.thetaHazardLevel}
            </span>
          </div>
        </div>
      )}

      {/* 3. Interactive Strategy Tab Bar */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {strategies.map((strat) => {
          const isSelected = strat.id === selectedId;
          const stratActive = strat.status === "ACTIVE_SIGNAL";
          const stratArmed = strat.status === "ARMED_WATCHING";
          const stratBlocked = strat.status === "BLOCKED_NO_EDGE";

          return (
            <button
              key={strat.id}
              type="button"
              onClick={() => setSelectedId(strat.id)}
              className={cn(
                "group relative flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all",
                isSelected
                  ? "border-accent bg-bg-muted shadow-sm ring-1 ring-accent/30"
                  : "border-border bg-bg/40 hover:border-border-strong hover:bg-bg-muted/50",
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[0.625rem] font-bold uppercase",
                      stratActive && "bg-put/20 text-put",
                      stratArmed && "bg-accent/20 text-accent",
                      stratBlocked && "bg-call/15 text-muted",
                    )}
                  >
                    {stratActive && <span className="size-1.5 rounded-full bg-put animate-pulse" />}
                    {stratArmed && <span className="size-1.5 rounded-full bg-accent" />}
                    {stratBlocked && <Lock className="size-2.5" />}
                    {stratActive ? "ACTIVE SIGNAL" : stratArmed ? "ARMED" : "NO EDGE (THETA)"}
                  </span>

                  <span className="font-mono text-[0.6875rem] font-semibold text-subtle">
                    Win ~{strat.expectedWinRate.split(" ")[0]}
                  </span>
                </div>

                <p className="mt-2 text-xs font-semibold text-fg group-hover:text-accent">
                  {strat.name}
                </p>
                <p className="mt-1 line-clamp-1 text-[0.6875rem] text-subtle">
                  {strat.tagline}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-border/50 pt-2 text-[0.6875rem]">
                <span className="font-mono text-muted">R:R {strat.riskRewardRatio.split(" ")[0]}</span>
                <span
                  className={cn(
                    "font-bold",
                    strat.direction === "CE" ? "text-put" : "text-call",
                  )}
                >
                  BUY {strat.direction} ({strat.recommendedOption.moneyness})
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* 4. Strategy Spotlight & Execution Readiness Card */}
      <div
        className={cn(
          "relative overflow-hidden rounded-xl border p-4 sm:p-5",
          isActive && "border-put/40 bg-put/5",
          isArmed && "border-accent/40 bg-accent/5",
          isBlocked && "border-call/30 bg-call/5",
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold uppercase",
                  isActive && "bg-put text-bg",
                  isArmed && "bg-accent text-bg",
                  isBlocked && "bg-call/20 text-call",
                )}
              >
                {isActive && <Flame className="size-3.5 fill-current" />}
                {isArmed && <Clock className="size-3.5" />}
                {isBlocked && <AlertTriangle className="size-3.5" />}
                {isActive
                  ? "EXECUTION READINESS: 100% - LIVE SIGNAL ACTIVE"
                  : isArmed
                    ? "EXECUTION READINESS: ARMED & MONITORING LEVEL"
                    : "EXECUTION BLOCKED: CONSOLIDATION CHOP / NO EDGE"}
              </span>

              <span className="rounded bg-bg-elevated px-2 py-0.5 font-mono text-xs font-semibold text-subtle border border-border">
                Expected Edge: {currentStrategy.expectedWinRate}
              </span>
              <span className="rounded bg-bg-elevated px-2 py-0.5 font-mono text-xs font-semibold text-subtle border border-border">
                Risk-Reward: {currentStrategy.riskRewardRatio}
              </span>

              {/* Mathematical Expected Value Badge */}
              <span className="rounded bg-put/15 px-2.5 py-0.5 font-mono text-xs font-bold text-put border border-put/30">
                EV: +₹{fmtInt(currentStrategy.expectedValuePerLot)} / lot (+{currentStrategy.expectedValueRatio}R)
              </span>
            </div>

            <h3 className="mt-2 text-lg font-bold text-fg sm:text-xl">
              {currentStrategy.name}
            </h3>
            <p className="mt-0.5 text-xs text-subtle">
              {currentStrategy.tagline}
            </p>
          </div>

          {/* Quality Score Meter */}
          <div className="flex flex-col items-end">
            <span className="text-[0.625rem] text-muted uppercase">Setup Quality Score</span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="font-mono text-2xl font-bold text-fg">
                {currentStrategy.qualityScore}
              </span>
              <span className="text-xs text-subtle font-mono">/ 100</span>
            </div>
            <div className="mt-1 h-1.5 w-24 rounded-full bg-border overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  isActive ? "bg-put" : isArmed ? "bg-accent" : "bg-call",
                )}
                style={{ width: `${currentStrategy.qualityScore}%` }}
              />
            </div>
          </div>
        </div>

        {/* Live Status Rationale Banner */}
        <div className="mt-4 rounded-lg bg-bg-elevated/90 p-3 text-xs leading-relaxed border border-border/80">
          <p className="text-fg">
            <span className="font-bold text-accent">Live Market Assessment: </span>
            {currentStrategy.statusReason}
          </p>
          {isBlocked && (
            <p className="mt-1 text-call font-medium">
              💡 Option Buyer Protection Rule: Do NOT force option purchases in rangebound chop. Time decay (Theta) accelerates every hour without directional expansion.
            </p>
          )}
        </div>
      </div>

      {/* 5. Complete Trade Plan Blueprint */}
      <div className="rounded-xl border border-border bg-bg-muted/40 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 pb-3">
          <div className="flex items-center gap-2">
            <Target className={cn("size-4", isCe ? "text-put" : "text-call")} />
            <h4 className="text-xs font-bold tracking-wider text-fg uppercase">
              Exact Execution Plan: BUY {fmtInt(opt.strike)} {opt.type} ({opt.moneyness})
            </h4>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "rounded px-2 py-0.5 font-mono text-[0.6875rem] font-bold uppercase",
                opt.moneyness === "ITM"
                  ? "bg-put/20 text-put border border-put/30"
                  : "bg-accent/20 text-accent border border-accent/30",
              )}
            >
              {opt.moneyness === "ITM" ? "🛡️ ITM Intrinsic Cushion" : "⚡ ATM High Gamma"}
            </span>
            <span className="font-mono text-xs text-subtle">
              Lot Size: {lotSize} Qty
            </span>
          </div>
        </div>

        {/* 4 Core Financial Metrics */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {/* Entry Zone */}
          <div className="rounded-lg bg-bg-elevated p-3 shadow-sm border border-border">
            <p className="text-[0.625rem] text-muted uppercase font-semibold">Recommended Entry</p>
            <p className="mt-1 font-mono text-xl font-bold text-fg">
              ₹{opt.ltp.toFixed(2)}
            </p>
            <p className="text-[0.6875rem] text-subtle mt-0.5">
              Zone: ₹{currentStrategy.entryZone.min.toFixed(1)} – ₹{currentStrategy.entryZone.max.toFixed(1)}
            </p>
            <p className="text-[0.625rem] text-muted mt-1">
              ₹{fmtInt(opt.capitalPerLot)} required / lot
            </p>
          </div>

          {/* Stop Loss (Strict Loss Cap) */}
          <div className="rounded-lg bg-bg-elevated p-3 shadow-sm border border-call/40 bg-call/5">
            <p className="text-[0.625rem] text-call uppercase font-bold">Strict Stop Loss</p>
            <p className="mt-1 font-mono text-xl font-bold text-call">
              ₹{currentStrategy.stopLoss.toFixed(2)}
            </p>
            <p className="text-[0.6875rem] text-call font-medium mt-0.5">
              Risk: -{currentStrategy.slRiskPoints.toFixed(1)} pts
            </p>
            <p className="text-[0.625rem] text-call mt-1 font-bold">
              Max Risk: -₹{fmtInt(currentStrategy.maxRiskPerLot)} / lot
            </p>
          </div>

          {/* Target 1 (1:2 R:R) */}
          <div className="rounded-lg bg-bg-elevated p-3 shadow-sm border border-put/40 bg-put/5">
            <p className="text-[0.625rem] text-put uppercase font-bold">Target 1 (1:2 R:R)</p>
            <p className="mt-1 font-mono text-xl font-bold text-put">
              ₹{currentStrategy.target1.toFixed(2)}
            </p>
            <p className="text-[0.6875rem] text-put font-medium mt-0.5">
              Gain: +{currentStrategy.target1Points.toFixed(1)} pts
            </p>
            <p className="text-[0.625rem] text-put mt-1 font-bold">
              Profit: +₹{fmtInt(currentStrategy.target1ProfitPerLot)} / lot
            </p>
          </div>

          {/* Target 2 (Runner) */}
          <div className="rounded-lg bg-bg-elevated p-3 shadow-sm border border-put/60 bg-put/10">
            <p className="text-[0.625rem] text-put uppercase font-bold">Target 2 (Runner)</p>
            <p className="mt-1 font-mono text-xl font-bold text-put">
              ₹{currentStrategy.target2.toFixed(2)}
            </p>
            <p className="text-[0.6875rem] text-put font-medium mt-0.5">
              Gain: +{currentStrategy.target2Points.toFixed(1)} pts
            </p>
            <p className="text-[0.625rem] text-put mt-1 font-bold">
              Profit: +₹{fmtInt(currentStrategy.target2ProfitPerLot)} / lot
            </p>
          </div>
        </div>

        {/* Execution Rules & Trailing Strategy */}
        <div className="mt-4 space-y-2 rounded-lg bg-bg-elevated p-3.5 text-xs leading-relaxed border border-border/80">
          <div className="flex items-start gap-2">
            <Play className="size-3.5 text-accent shrink-0 mt-0.5" />
            <p className="text-fg">
              <span className="font-bold text-accent">Trigger Rule: </span>
              {currentStrategy.entryTrigger}
            </p>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="size-3.5 text-put shrink-0 mt-0.5" />
            <p className="text-subtle">
              <span className="font-bold text-put">Trailing Discipline: </span>
              {currentStrategy.exitRule}
            </p>
          </div>
        </div>
      </div>

      {/* 6. Interactive Portfolio Risk & Allowed Lots Sizer */}
      <div className="rounded-xl border border-border/80 bg-bg p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
          <div className="flex items-center gap-2">
            <Calculator className="size-4 text-accent" />
            <h4 className="text-xs font-bold tracking-wider text-fg uppercase">
              Interactive Portfolio Risk Budget & Allowed Lots Sizer
            </h4>
          </div>
          <span className="text-xs text-subtle">
            Enforces strict capital protection to avoid ruin streaks
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Controls: Account Capital & Max Risk % */}
          <div className="space-y-4">
            <div>
              <label className="text-xs font-medium text-muted">
                Your Trading Capital (₹)
              </label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {CAPITAL_OPTIONS.map((cap) => (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => setUserCapital(cap)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                      userCapital === cap
                        ? "bg-fg text-bg font-bold shadow-sm"
                        : "bg-bg-elevated text-subtle hover:text-fg border border-border",
                    )}
                  >
                    ₹{cap >= 100_000 ? `${cap / 100_000} Lakh` : `${cap / 1_000}k`}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-muted">
                Max Permissible Risk Per Trade (%)
              </label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {RISK_OPTIONS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setUserRiskPct(pct)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                      userRiskPct === pct
                        ? "bg-accent text-bg font-bold shadow-sm"
                        : "bg-bg-elevated text-subtle hover:text-fg border border-border",
                    )}
                  >
                    {pct.toFixed(1)}% {pct === 2.0 && "(Recommended)"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Output Sizing Card */}
          <div className="rounded-xl border border-border bg-bg-elevated p-4">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[0.625rem] text-muted uppercase">Risk Budget</span>
                <p className="font-mono text-base font-bold text-fg">
                  ₹{fmtInt(riskBudget)}
                </p>
                <p className="text-[0.625rem] text-subtle">{userRiskPct}% of capital</p>
              </div>

              <div>
                <span className="text-[0.625rem] text-muted uppercase">Allowed Position</span>
                <p
                  className={cn(
                    "font-mono text-base font-bold",
                    allowedLots >= 1 ? "text-put" : "text-call",
                  )}
                >
                  {allowedLots} Lot{allowedLots === 1 ? "" : "s"} ({allowedLots * lotSize} Qty)
                </p>
                <p className="text-[0.625rem] text-subtle">
                  Max Risk: ₹{fmtInt(totalRiskForAllowed)} ({actualRiskPct.toFixed(1)}%)
                </p>
              </div>

              <div>
                <span className="text-[0.625rem] text-muted uppercase">Capital Required</span>
                <p className="font-mono text-sm font-semibold text-fg">
                  ₹{fmtInt(capitalRequiredForAllowed)}
                </p>
                <p className="text-[0.625rem] text-subtle">At ₹{opt.ltp.toFixed(2)} premium</p>
              </div>

              <div>
                <span className="text-[0.625rem] text-muted uppercase">Target 1 Expectancy</span>
                <p className="font-mono text-sm font-semibold text-put">
                  +₹{fmtInt(allowedLots * currentStrategy.target1ProfitPerLot)}
                </p>
                <p className="text-[0.625rem] text-subtle">Net return at T1</p>
              </div>
            </div>

            {/* Sizing Status Guidance */}
            <div className="mt-3 border-t border-border/60 pt-3">
              {allowedLots >= 1 ? (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[0.6875rem] text-put font-medium">
                    ✓ Safe to trade {allowedLots} lot(s). Total stop loss risk is within your {userRiskPct}% risk limit.
                  </p>
                  <button
                    type="button"
                    onClick={handleExecutePaper}
                    className={cn(
                      "rounded-lg px-3 py-1 text-xs font-bold transition-all shrink-0 flex items-center gap-1.5",
                      paperExecuted
                        ? "bg-put text-bg"
                        : "bg-accent/20 hover:bg-accent/30 text-accent border border-accent/40",
                    )}
                  >
                    {paperExecuted ? (
                      <>
                        <CheckCircle2 className="size-3.5" /> Paper Traded!
                      </>
                    ) : (
                      <>
                        <Zap className="size-3.5" /> 1-Click Paper Trade
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <p className="text-[0.6875rem] text-call leading-relaxed">
                  {userCapital < opt.capitalPerLot ? (
                    <>⚠️ Capital of ₹{fmtInt(userCapital)} is insufficient to buy 1 lot (requires ₹{fmtInt(opt.capitalPerLot)} premium). Conserve capital.</>
                  ) : (
                    <>⚠️ 1 lot risk (-₹{fmtInt(maxRiskPerLot)}) exceeds your ₹{fmtInt(riskBudget)} risk budget. Minimum recommended capital for 1 lot at {userRiskPct}% risk is <span className="font-bold font-mono">₹{fmtInt(minCapFor1Lot)}</span>. Conserve capital.</>
                  )}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 7. Quant Confluence Audit & Contract Decomposition */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Quant Confluence Checklist */}
        <div className="rounded-xl border border-border bg-bg-muted/40 p-4">
          <div className="flex items-center gap-2 border-b border-border/80 pb-2.5">
            <ShieldCheck className="size-4 text-accent" />
            <h4 className="text-xs font-bold tracking-wider text-fg uppercase">
              Quantitative Confluence Audit
            </h4>
          </div>
          <div className="mt-3 space-y-2.5">
            {currentStrategy.confluenceFactors.map((f, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between rounded-lg bg-bg-elevated p-2.5 text-xs border border-border/60"
              >
                <div className="flex items-center gap-2">
                  {f.passed ? (
                    <CheckCircle2 className="size-4 text-put shrink-0" />
                  ) : (
                    <XCircle className="size-4 text-call shrink-0" />
                  )}
                  <span className="font-medium text-fg">{f.factor}</span>
                </div>
                <span
                  className={cn(
                    "font-mono font-semibold",
                    f.passed ? "text-put" : "text-muted",
                  )}
                >
                  {f.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Contract Decomposition & Greek Profile */}
        <div className="rounded-xl border border-border bg-bg-muted/40 p-4">
          <div className="flex items-center gap-2 border-b border-border/80 pb-2.5">
            <Layers className="size-4 text-accent" />
            <h4 className="text-xs font-bold tracking-wider text-fg uppercase">
              Contract Greek & Intrinsic Decomposition
            </h4>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-bg-elevated p-2.5 border border-border/60">
              <span className="text-[0.625rem] text-muted uppercase">Intrinsic Value (Floor)</span>
              <p className="mt-0.5 font-mono text-base font-bold text-fg">
                ₹{opt.intrinsicValue.toFixed(2)}
              </p>
              <p className="text-[0.625rem] text-subtle">
                {opt.ltp > 0
                  ? `${Math.round((opt.intrinsicValue / opt.ltp) * 100)}% of price`
                  : "0%"}
              </p>
            </div>

            <div className="rounded-lg bg-bg-elevated p-2.5 border border-border/60">
              <span className="text-[0.625rem] text-muted uppercase">Extrinsic (Time Value)</span>
              <p className="mt-0.5 font-mono text-base font-bold text-fg">
                ₹{opt.timeValue.toFixed(2)}
              </p>
              <p className="text-[0.625rem] text-subtle">Subject to time decay</p>
            </div>

            <div className="rounded-lg bg-bg-elevated p-2.5 border border-border/60">
              <span className="text-[0.625rem] text-muted uppercase">Estimated Delta</span>
              <p className="mt-0.5 font-mono text-base font-bold text-accent">
                ~{opt.deltaEst.toFixed(2)}
              </p>
              <p className="text-[0.625rem] text-subtle">Gains ~{opt.deltaEst.toFixed(2)} pts / 1 pt spot</p>
            </div>

            <div className="rounded-lg bg-bg-elevated p-2.5 border border-border/60">
              <span className="text-[0.625rem] text-muted uppercase">Theta Decay Hazard</span>
              <p
                className={cn(
                  "mt-0.5 font-sans text-sm font-bold",
                  currentStrategy.thetaRisk.includes("Low") ? "text-put" : "text-accent",
                )}
              >
                {currentStrategy.thetaRisk}
              </p>
              <p className="text-[0.625rem] text-subtle">Decay speed rating</p>
            </div>
          </div>
        </div>
      </div>

      {/* 8. Interactive Payoff Simulation Table */}
      <div className="rounded-xl border border-border/80 bg-bg p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="size-4 text-accent" />
            <h4 className="text-xs font-semibold tracking-wider text-fg uppercase">
              Simulated Payoff Across Market Moves ({opt.strike} {opt.type})
            </h4>
          </div>
          <span className="text-xs text-subtle">
            Spot Benchmark: <span className="font-mono font-semibold text-fg">{fmtSpot(spot)}</span> | Lot: {lotSize}
          </span>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-subtle uppercase">
                <th className="pb-2 font-medium">Scenario</th>
                <th className="pb-2 font-medium">Spot Level</th>
                <th className="pb-2 font-medium">Spot Move</th>
                <th className="pb-2 font-medium">Est Option Price</th>
                <th className="pb-2 font-medium">P&L (1 Share)</th>
                <th className="pb-2 font-medium">Net P&L (1 Lot)</th>
                <th className="pb-2 text-right font-medium">Est ROI %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 font-mono">
              {simulationScenarios.map((sc, idx) => {
                // Intraday option price estimated from Delta participation
                const optPriceEst = Math.max(
                  0.05,
                  Math.round(
                    (opt.ltp + sc.deltaMove * (isCe ? opt.deltaEst : -opt.deltaEst)) * 10,
                  ) / 10,
                );
                const pnlPerShare = Math.round((optPriceEst - opt.ltp) * 10) / 10;
                const netLotPnl = Math.round(pnlPerShare * lotSize);
                const roiPct = opt.ltp > 0 ? (pnlPerShare / opt.ltp) * 100 : 0;
                const isGain = netLotPnl > 0;
                const isLoss = netLotPnl < 0;

                return (
                  <tr key={idx} className="hover:bg-bg-muted/40 transition-colors">
                    <td className="py-2.5 font-sans font-medium text-fg">
                      <span>{sc.name}</span>
                      <span className="ml-2 rounded bg-bg-elevated px-1.5 py-0.5 font-sans text-[0.625rem] text-subtle">
                        {sc.tag}
                      </span>
                    </td>
                    <td className="py-2.5 text-fg font-semibold">{fmtSpot(sc.spotLevel)}</td>
                    <td
                      className={cn(
                        "py-2.5 font-medium",
                        sc.deltaMove > 0 && "text-put",
                        sc.deltaMove < 0 && "text-call",
                        sc.deltaMove === 0 && "text-muted",
                      )}
                    >
                      {sc.deltaMove > 0 ? "+" : ""}
                      {sc.deltaMove.toFixed(1)} pts
                    </td>
                    <td className="py-2.5 text-fg font-bold">₹{optPriceEst.toFixed(2)}</td>
                    <td
                      className={cn(
                        "py-2.5 font-semibold",
                        isGain && "text-put",
                        isLoss && "text-call",
                        !isGain && !isLoss && "text-muted",
                      )}
                    >
                      {isGain ? "+" : ""}₹{pnlPerShare.toFixed(2)}
                    </td>
                    <td
                      className={cn(
                        "py-2.5 font-bold",
                        isGain && "text-put",
                        isLoss && "text-call",
                        !isGain && !isLoss && "text-muted",
                      )}
                    >
                      {isGain ? "+" : ""}₹{fmtInt(netLotPnl)}
                    </td>
                    <td
                      className={cn(
                        "py-2.5 text-right font-bold",
                        isGain && "text-put",
                        isLoss && "text-call",
                        !isGain && !isLoss && "text-muted",
                      )}
                    >
                      {isGain ? "+" : ""}
                      {roiPct.toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 9. Mandatory Risk & SEBI Cautionary Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-call/30 bg-call/5 p-4 text-xs leading-relaxed text-subtle">
        <AlertTriangle className="size-5 shrink-0 text-call mt-0.5" />
        <div>
          <span className="font-bold text-call">Regulatory & Quantitative Trading Risk Notice: </span>
          Buying options without strict stop losses is mathematically disadvantaged by Theta decay. Per SEBI research on Indian equity and index derivatives, over 93% of individual retail derivative traders incur persistent net losses. Never risk more capital than allocated for strict intraday risk budgets. Always execute stop losses ruthlessly.
        </div>
      </div>
    </section>
  );
}
