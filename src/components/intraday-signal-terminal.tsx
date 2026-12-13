import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BellOff,
  Calculator,
  CheckCircle2,
  Play,
  ShieldAlert,
  Sparkles,
  Target,
  Volume2,
  Zap,
} from "lucide-react";
import type { LiveIntradaySignal, PcrSnapshot, TradeExecutionMode } from "@/lib/nifty/types";
import { fmtInt } from "@/lib/nifty/format";
import { playAlertSound } from "@/lib/nifty/audio-alerts";
import { cn } from "@/lib/utils";

type PaperTradeState = {
  active: boolean;
  signalId: string;
  side: "CE" | "PE";
  strike: number;
  entryPrice: number;
  lots: number;
  lotSize: number;
  entryTime: string;
  stopLoss: number;
  target1: number;
  target2: number;
  trailedToCost: boolean;
  status: "IN_TRADE" | "TARGET_1_HIT" | "TARGET_2_HIT" | "STOPPED_OUT" | "CLOSED";
};

export function IntradaySignalTerminal({ snapshot }: { snapshot: PcrSnapshot }) {
  const [mode, setMode] = useState<TradeExecutionMode>("scalp");
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);
  const [capital, setCapital] = useState<number>(50_000);
  const [riskPct, setRiskPct] = useState<number>(2);
  const [paperTrade, setPaperTrade] = useState<PaperTradeState | null>(null);

  const prevSignalIdRef = useRef<string>("");

  const signal: LiveIntradaySignal =
    mode === "scalp"
      ? snapshot.intraday.activeSignals.scalp
      : snapshot.intraday.activeSignals.trend;

  const lotSize = snapshot.lotSize || 65;
  const isCe = signal.optionType === "CE";
  const isNoTrade = signal.type === "NO_TRADE_RANGE";

  // Position Sizing Calculations
  const maxRiskAmount = Math.round((capital * (riskPct / 100)));
  const riskPerLot = signal.maxRiskPerLot > 0 ? signal.maxRiskPerLot : 1;
  const costPerLot = Math.round(signal.currentOptionPrice * lotSize);
  const maxLotsByRisk = Math.floor(maxRiskAmount / riskPerLot);
  const maxLotsByCapital = costPerLot > 0 ? Math.floor(capital / costPerLot) : 0;
  const calculatedLots = Math.max(0, Math.min(maxLotsByRisk, maxLotsByCapital));
  const totalShares = calculatedLots * lotSize;
  const capitalRequired = Math.round(signal.currentOptionPrice * totalShares);
  const totalRiskAtSl = Math.round(signal.riskPoints * totalShares);
  const totalTarget1Profit = Math.round(signal.target1Points * totalShares);
  const totalTarget2Profit = Math.round(signal.target2Points * totalShares);

  // Sound ping on new active signal
  useEffect(() => {
    if (signal.id && signal.id !== prevSignalIdRef.current) {
      prevSignalIdRef.current = signal.id;
      if (!isNoTrade) {
        playAlertSound("buy", 0.4, audioEnabled);
      }
    }
  }, [signal.id, isNoTrade, audioEnabled]);

  // Paper Trade Live Tracking
  useEffect(() => {
    if (paperTrade && paperTrade.active) {
      const currentPrice = signal.currentOptionPrice;
      if (currentPrice >= paperTrade.target2 && paperTrade.status !== "TARGET_2_HIT") {
        setPaperTrade((prev) => (prev ? { ...prev, status: "TARGET_2_HIT" } : null));
        playAlertSound("target", 0.5, audioEnabled);
      } else if (currentPrice >= paperTrade.target1 && paperTrade.status === "IN_TRADE") {
        setPaperTrade((prev) => (prev ? { ...prev, status: "TARGET_1_HIT" } : null));
        playAlertSound("target", 0.4, audioEnabled);
      } else if (currentPrice <= paperTrade.stopLoss && paperTrade.status !== "STOPPED_OUT") {
        setPaperTrade((prev) => (prev ? { ...prev, status: "STOPPED_OUT" } : null));
        playAlertSound("stop", 0.4, audioEnabled);
      }
    }
  }, [signal.currentOptionPrice, paperTrade, audioEnabled]);

  const handleStartPaperTrade = () => {
    if (isNoTrade || calculatedLots <= 0) return;
    const nowTime = new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    setPaperTrade({
      active: true,
      signalId: signal.id,
      side: signal.optionType,
      strike: signal.strike,
      entryPrice: signal.currentOptionPrice,
      lots: calculatedLots,
      lotSize,
      entryTime: nowTime,
      stopLoss: signal.stopLoss,
      target1: signal.target1,
      target2: signal.target2,
      trailedToCost: false,
      status: "IN_TRADE",
    });
    playAlertSound("alert", 0.35, audioEnabled);
  };

  const handleTrailStop = () => {
    if (!paperTrade) return;
    setPaperTrade({
      ...paperTrade,
      stopLoss: paperTrade.entryPrice,
      trailedToCost: true,
    });
    playAlertSound("alert", 0.3, audioEnabled);
  };

  const handleClosePaperTrade = () => {
    if (!paperTrade) return;
    setPaperTrade({
      ...paperTrade,
      active: false,
      status: "CLOSED",
    });
  };

  const handleTestAudio = () => {
    playAlertSound("buy", 0.4, true);
  };

  // Live P&L of paper trade
  const paperPnlPerShare = paperTrade
    ? signal.currentOptionPrice - paperTrade.entryPrice
    : 0;
  const paperTotalPnl = paperTrade
    ? Math.round(paperPnlPerShare * paperTrade.lots * paperTrade.lotSize)
    : 0;
  const paperPnlPct = paperTrade && paperTrade.entryPrice > 0
    ? (paperPnlPerShare / paperTrade.entryPrice) * 100
    : 0;

  return (
    <section className="flex flex-col gap-5 rounded-2xl bg-bg-elevated p-4 shadow-[var(--shadow-border)] sm:p-6 border border-accent/20">
      {/* Top Header with Live Signal Badge & Mode Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Zap className="size-5 text-accent animate-pulse" />
            <span className="absolute -top-1 -right-1 size-2 rounded-full bg-put animate-ping" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold tracking-wider text-muted uppercase">
                Real-Time Intraday Trade Terminal
              </span>
              <span className="rounded-full bg-accent/15 px-2 py-0.5 font-mono text-[0.625rem] font-bold text-accent">
                {snapshot.intraday.accuracyScore}% Accuracy Index
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-fg sm:text-2xl">
              Live Trade Setup & Execution Engine
            </h2>
          </div>
        </div>

        {/* Scalp / Trend Mode Toggle & Audio Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Mode Switcher */}
          <div className="flex items-center rounded-lg bg-bg-muted p-1 shadow-[var(--shadow-border)]">
            <button
              type="button"
              onClick={() => setMode("scalp")}
              className={cn(
                "flex items-center gap-1.5 rounded px-3 py-1 text-xs font-semibold transition-all",
                mode === "scalp"
                  ? "bg-accent text-bg shadow-sm"
                  : "text-subtle hover:text-fg",
              )}
            >
              <Zap className="size-3.5" />
              <span>Quick Scalp (1-5m)</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("trend")}
              className={cn(
                "flex items-center gap-1.5 rounded px-3 py-1 text-xs font-semibold transition-all",
                mode === "trend"
                  ? "bg-accent text-bg shadow-sm"
                  : "text-subtle hover:text-fg",
              )}
            >
              <Target className="size-3.5" />
              <span>Momentum Trend (15-60m)</span>
            </button>
          </div>

          {/* Audio Chime Button */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setAudioEnabled(!audioEnabled)}
              title={audioEnabled ? "Mute Trade Alerts" : "Enable Sound Chimes"}
              className={cn(
                "inline-flex size-8 items-center justify-center rounded-lg border text-xs transition-colors",
                audioEnabled
                  ? "border-put/40 bg-put/10 text-put"
                  : "border-border bg-bg-muted text-subtle hover:text-fg",
              )}
            >
              {audioEnabled ? <Volume2 className="size-4" /> : <BellOff className="size-4" />}
            </button>
            <button
              type="button"
              onClick={handleTestAudio}
              title="Test Sound Chime"
              className="rounded bg-bg-muted px-2 py-1 text-[0.6875rem] font-mono text-subtle hover:text-fg"
            >
              Ping Test
            </button>
          </div>
        </div>
      </div>

      {/* Main Signal Display Card */}
      <div
        className={cn(
          "rounded-xl border p-4 sm:p-5 transition-all shadow-[var(--shadow-border)]",
          isNoTrade
            ? "border-amber-500/30 bg-amber-500/5"
            : isCe
              ? "border-put/40 bg-gradient-to-br from-put/10 via-bg-elevated to-bg-elevated"
              : "border-call/40 bg-gradient-to-br from-call/10 via-bg-elevated to-bg-elevated",
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold uppercase",
                  isNoTrade
                    ? "bg-amber-500/20 text-amber-400"
                    : isCe
                      ? "bg-put text-bg font-extrabold"
                      : "bg-call text-bg font-extrabold",
                )}
              >
                {isNoTrade ? (
                  <AlertTriangle className="size-3.5" />
                ) : isCe ? (
                  <ArrowUpRight className="size-3.5" />
                ) : (
                  <ArrowDownRight className="size-3.5" />
                )}
                {signal.action}
              </span>
              <span className="font-mono text-xs text-subtle">
                {mode === "scalp" ? "⚡ Quick Scalp" : "🎯 Intraday Trend"}
              </span>
            </div>

            <p className="mt-2 text-sm text-fg leading-relaxed">
              {signal.triggerCondition}
            </p>
          </div>

          {/* Current Option LTP & Entry Zone */}
          <div className="flex flex-col items-start sm:items-end">
            <span className="text-[0.6875rem] font-medium tracking-wider text-muted uppercase">
              Current Option LTP
            </span>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-3xl font-extrabold text-fg sm:text-4xl">
                ₹{signal.currentOptionPrice.toFixed(2)}
              </span>
            </div>
            <span className="text-xs font-mono text-subtle">
              Entry Zone: ₹{signal.entryMin.toFixed(1)} – ₹{signal.entryMax.toFixed(1)}
            </span>
          </div>
        </div>

        {/* Visual Target & Stop Loss Roadmap */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 border-t border-border/70 pt-4">
          {/* Stop Loss */}
          <div className="rounded-lg bg-bg-muted/80 p-3 border border-call/20">
            <div className="flex items-center justify-between text-call text-xs font-semibold">
              <span>STOP LOSS (SL)</span>
              <ShieldAlert className="size-3.5" />
            </div>
            <p className="mt-1 font-mono text-xl font-bold text-call">
              ₹{signal.stopLoss.toFixed(2)}
            </p>
            <p className="text-[0.6875rem] font-mono text-subtle">
              -{signal.riskPoints.toFixed(1)} pts (₹{fmtInt(signal.maxRiskPerLot)} / lot)
            </p>
          </div>

          {/* Target 1 */}
          <div className="rounded-lg bg-bg-muted/80 p-3 border border-put/20">
            <div className="flex items-center justify-between text-put text-xs font-semibold">
              <span>TARGET 1 (T1)</span>
              <CheckCircle2 className="size-3.5" />
            </div>
            <p className="mt-1 font-mono text-xl font-bold text-put">
              ₹{signal.target1.toFixed(2)}
            </p>
            <p className="text-[0.6875rem] font-mono text-subtle">
              +{signal.target1Points.toFixed(1)} pts (₹{fmtInt(signal.target1ProfitPerLot)} / lot)
            </p>
          </div>

          {/* Target 2 */}
          <div className="rounded-lg bg-bg-muted/80 p-3 border border-put/40">
            <div className="flex items-center justify-between text-put text-xs font-semibold">
              <span>TARGET 2 (T2)</span>
              <Award className="size-3.5" />
            </div>
            <p className="mt-1 font-mono text-xl font-bold text-put">
              ₹{signal.target2.toFixed(2)}
            </p>
            <p className="text-[0.6875rem] font-mono text-subtle">
              +{signal.target2Points.toFixed(1)} pts (₹{fmtInt(signal.target2ProfitPerLot)} / lot)
            </p>
          </div>

          {/* Risk Reward Ratio */}
          <div className="rounded-lg bg-bg-muted/80 p-3 border border-border">
            <div className="flex items-center justify-between text-muted text-xs font-semibold">
              <span>RISK : REWARD</span>
              <Target className="size-3.5 text-accent" />
            </div>
            <p className="mt-1 font-mono text-xl font-bold text-fg">
              {signal.riskReward}
            </p>
            <p className="text-[0.6875rem] font-mono text-accent">
              Confluence: {signal.confluenceScore}%
            </p>
          </div>
        </div>

        {/* Trailing Advice */}
        <div className="mt-3 flex items-center gap-2 rounded-md bg-bg-muted/50 px-3 py-2 text-xs text-subtle border border-border/50">
          <Sparkles className="size-3.5 text-accent shrink-0" />
          <span>{signal.exitAdvice}</span>
        </div>
      </div>

      {/* Position Sizing Calculator & Paper Trade Controller */}
      <div className="grid gap-4 sm:grid-cols-2">
        {/* Module 1: Capital Risk & Lot Sizer */}
        <div className="flex flex-col justify-between rounded-xl bg-bg-muted/60 p-4 border border-border">
          <div className="flex items-center justify-between border-b border-border/60 pb-2">
            <div className="flex items-center gap-2">
              <Calculator className="size-4 text-accent" />
              <h3 className="text-xs font-semibold tracking-wider text-fg uppercase">
                Intraday Position Risk Sizer
              </h3>
            </div>
            <span className="font-mono text-xs text-muted">Lot: {lotSize}</span>
          </div>

          <div className="my-3 grid grid-cols-2 gap-3">
            <div>
              <label className="text-[0.6875rem] text-muted uppercase">
                Trading Capital (₹)
              </label>
              <input
                type="number"
                step="5000"
                value={capital}
                onChange={(e) => setCapital(Math.max(5000, Number(e.target.value)))}
                className="mt-1 w-full rounded bg-bg-elevated px-2.5 py-1 text-xs font-mono font-bold text-fg border border-border focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>
            <div>
              <label className="text-[0.6875rem] text-muted uppercase">
                Max Risk % per Trade
              </label>
              <input
                type="number"
                step="0.5"
                max="10"
                min="0.5"
                value={riskPct}
                onChange={(e) => setRiskPct(Math.max(0.5, Math.min(10, Number(e.target.value))))}
                className="mt-1 w-full rounded bg-bg-elevated px-2.5 py-1 text-xs font-mono font-bold text-fg border border-border focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-border/50 pt-2.5 text-center">
            <div>
              <p className="text-[0.625rem] text-muted uppercase">Allowed Lots</p>
              <p className="font-mono text-sm font-bold text-accent">
                {calculatedLots} Lots ({totalShares})
              </p>
            </div>
            <div>
              <p className="text-[0.625rem] text-muted uppercase">Capital Required</p>
              <p className="font-mono text-sm font-bold text-fg">
                ₹{fmtInt(capitalRequired)}
              </p>
            </div>
            <div>
              <p className="text-[0.625rem] text-muted uppercase">Max SL Risk</p>
              <p className="font-mono text-sm font-bold text-call">
                -₹{fmtInt(totalRiskAtSl)}
              </p>
            </div>
            <div>
              <p className="text-[0.625rem] text-muted uppercase">T1 / T2 Gain</p>
              <p className="font-mono text-sm font-bold text-put">
                +₹{fmtInt(totalTarget1Profit)} / +₹{fmtInt(totalTarget2Profit)}
              </p>
            </div>
          </div>
        </div>

        {/* Module 2: One-Click Paper Trade Tracker */}
        <div className="flex flex-col justify-between rounded-xl bg-bg-muted/60 p-4 border border-border">
          <div className="flex items-center justify-between border-b border-border/60 pb-2">
            <div className="flex items-center gap-2">
              <Play className="size-4 text-put" />
              <h3 className="text-xs font-semibold tracking-wider text-fg uppercase">
                One-Click Paper Trade Simulator
              </h3>
            </div>
            {paperTrade?.active && (
              <span className="inline-flex items-center gap-1 rounded-full bg-put/10 px-2 py-0.5 font-mono text-[0.625rem] font-bold text-put">
                <span className="size-1.5 rounded-full bg-put animate-ping" /> LIVE IN TRADE
              </span>
            )}
          </div>

          {!paperTrade || !paperTrade.active ? (
            <div className="my-auto py-3 text-center">
              <p className="text-xs text-subtle">
                Test this signal with simulated paper execution to track live P&L and trailing stops in real-time.
              </p>
              <button
                type="button"
                onClick={handleStartPaperTrade}
                disabled={isNoTrade || calculatedLots <= 0}
                className={cn(
                  "mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-xs font-bold uppercase tracking-wider transition-all shadow-md active:scale-95",
                  isNoTrade || calculatedLots <= 0
                    ? "bg-bg-muted text-subtle cursor-not-allowed border border-border"
                    : "bg-fg text-bg hover:opacity-90",
                )}
              >
                <Play className="size-3.5 fill-current" />
                <span>
                  {calculatedLots > 0
                    ? `Simulate Paper Trade (${calculatedLots} Lots)`
                    : "Insufficient Capital for 1 Lot"}
                </span>
              </button>
            </div>
          ) : (
            <div className="my-2 space-y-3">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="font-mono text-xs font-bold text-fg">
                    {paperTrade.lots} Lots {paperTrade.strike} {paperTrade.side}
                  </span>
                  <p className="text-[0.625rem] text-subtle">
                    Entry: ₹{paperTrade.entryPrice.toFixed(2)} @ {paperTrade.entryTime}
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className={cn(
                      "font-mono text-2xl font-extrabold tabular-nums",
                      paperTotalPnl >= 0 ? "text-put" : "text-call",
                    )}
                  >
                    {paperTotalPnl >= 0 ? "+" : ""}₹{fmtInt(paperTotalPnl)}
                  </p>
                  <p
                    className={cn(
                      "font-mono text-[0.6875rem] font-semibold tabular-nums",
                      paperPnlPct >= 0 ? "text-put" : "text-call",
                    )}
                  >
                    {paperPnlPct >= 0 ? "+" : ""}{paperPnlPct.toFixed(2)}%
                  </p>
                </div>
              </div>

              {/* Action Buttons: Trail SL / Close Position */}
              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/50">
                <button
                  type="button"
                  onClick={handleTrailStop}
                  disabled={paperTrade.trailedToCost}
                  className={cn(
                    "flex-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors",
                    paperTrade.trailedToCost
                      ? "bg-put/10 text-put cursor-default"
                      : "bg-bg-elevated text-fg hover:bg-fg hover:text-bg border border-border",
                  )}
                >
                  {paperTrade.trailedToCost ? "✓ SL Trailed to Cost" : "Trail SL to Breakeven"}
                </button>
                <button
                  type="button"
                  onClick={handleClosePaperTrade}
                  className="rounded-md bg-call/10 px-3 py-1.5 text-xs font-semibold text-call hover:bg-call hover:text-bg transition-colors border border-call/30"
                >
                  Exit / Book Trade
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
