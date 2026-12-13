import { useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  Compass,
  Gauge,
  Layers,
  Magnet,
  Minus,
  Shield,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import type { PcrSnapshot } from "@/lib/nifty/types";
import { fmtInt, fmtOi, fmtOiChg, fmtSpot } from "@/lib/nifty/format";
import { cn } from "@/lib/utils";

export function RealtimePricePredictor({
  snapshot,
}: {
  snapshot: PcrSnapshot;
}) {
  const [showResearch, setShowResearch] = useState(false);
  const pred = snapshot.pricePrediction;
  const spot = snapshot.spot;

  const isBull = pred.direction === "Bullish";
  const isBear = pred.direction === "Bearish";

  // Relative Position of Spot inside the Predicted Corridor (0% to 100%)
  const corridorSpan = Math.max(
    1,
    pred.expectedCorridor.high - pred.expectedCorridor.low,
  );
  const spotRelPct = Math.min(
    100,
    Math.max(
      0,
      ((spot - pred.expectedCorridor.low) / corridorSpan) * 100,
    ),
  );
  const targetRelPct = Math.min(
    100,
    Math.max(
      0,
      ((pred.predictedTarget - pred.expectedCorridor.low) / corridorSpan) * 100,
    ),
  );

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-accent/25 bg-bg-elevated p-4 shadow-[var(--shadow-border)] sm:p-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Compass className="size-4 text-accent" />
            <span className="text-xs font-semibold tracking-wider text-muted uppercase">
              Quantitative Order Flow Engine
            </span>
          </div>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-fg sm:text-2xl">
            Where Will Price Move? Real-Time Price Predictor
          </h2>
          <p className="mt-1 text-xs text-subtle">
            Forecasts intraday price trajectory using real-time Open Interest changes (ΔOI), Volume-Weighted Strike Gravity (VW-DSG), and Put-Call Ratio momentum.
          </p>
        </div>

        {/* Direction Badge & Confidence Meter */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold uppercase",
              isBull && "border-put/40 bg-put/15 text-put",
              isBear && "border-call/40 bg-call/15 text-call",
              !isBull && !isBear && "border-accent/40 bg-accent/15 text-accent",
            )}
          >
            {isBull && <ArrowUpRight className="size-4" />}
            {isBear && <ArrowDownRight className="size-4" />}
            {!isBull && !isBear && <Minus className="size-4" />}
            <span>{pred.direction} Trajectory</span>
          </div>

          <div className="flex items-center gap-1.5 rounded-full border border-border bg-bg-muted px-2.5 py-1 font-mono text-xs font-bold text-fg">
            <Gauge className="size-3.5 text-accent" />
            <span>{pred.confidence}% Model Confidence</span>
          </div>
        </div>
      </div>

      {/* Primary KPI Grid: Forecasted Target, Gravity Center, and Squeeze Trigger */}
      <div className="grid gap-4 sm:grid-cols-3">
        {/* KPI 1: Predicted Price Target */}
        <div
          className={cn(
            "flex flex-col justify-between rounded-xl border p-4 shadow-sm transition-all",
            isBull && "border-put/30 bg-put/5",
            isBear && "border-call/30 bg-call/5",
            !isBull && !isBear && "border-accent/30 bg-accent/5",
          )}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider text-muted uppercase">
              Target Price Prediction
            </span>
            <Target className="size-4 text-accent" />
          </div>

          <div className="my-2.5">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-3xl font-extrabold tabular-nums text-fg sm:text-4xl">
                {fmtSpot(pred.predictedTarget)}
              </span>
              <span
                className={cn(
                  "font-mono text-sm font-bold tabular-nums",
                  pred.movePoints > 0
                    ? "text-put"
                    : pred.movePoints < 0
                      ? "text-call"
                      : "text-muted",
                )}
              >
                {pred.movePoints >= 0 ? "+" : "−"}
                {fmtSpot(Math.abs(pred.movePoints))} pts (
                {pred.movePct >= 0 ? "+" : ""}
                {pred.movePct.toFixed(2)}%)
              </span>
            </div>
            <p className="mt-1 text-xs text-subtle font-mono">
              Nearest Executable Strike:{" "}
              <span className="font-bold text-fg">{fmtInt(pred.targetStrike)}</span>
            </p>
          </div>

          <div className="border-t border-border/60 pt-2 text-[0.6875rem] text-muted">
            Horizon: {pred.timeframe}
          </div>
        </div>

        {/* KPI 2: Volume-Weighted Gravity Attractor */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-muted/60 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider text-muted uppercase">
              Volume-Weighted Gravity Strike
            </span>
            <Magnet className="size-4 text-accent" />
          </div>

          <div className="my-2.5">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-3xl font-extrabold tabular-nums text-fg sm:text-4xl">
                {fmtSpot(pred.magneticCenter)}
              </span>
              <span className="text-xs text-subtle font-mono">
                {pred.magneticCenter > spot
                  ? `+${fmtSpot(pred.magneticCenter - spot)} above`
                  : `${fmtSpot(spot - pred.magneticCenter)} below`}
              </span>
            </div>
            <p className="mt-1 text-xs text-subtle">
              Center of gravity where institutional volume × ΔOI contracts concentrate.
            </p>
          </div>

          <div className="border-t border-border/60 pt-2 text-[0.6875rem] text-muted">
            Expected Range: {fmtInt(pred.expectedCorridor.low)} – {fmtInt(pred.expectedCorridor.high)} ({fmtInt(pred.expectedCorridor.width)} pts)
          </div>
        </div>

        {/* KPI 3: Breakout / Liquidation Trigger */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-bg-muted/60 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider text-muted uppercase">
              Breakout Acceleration Trigger
            </span>
            <Zap className="size-4 text-accent" />
          </div>

          <div className="my-2.5">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-3xl font-extrabold tabular-nums text-fg sm:text-4xl">
                {fmtInt(pred.breakoutTrigger.strike)}
              </span>
              <span className="rounded bg-accent/15 px-2 py-0.5 text-[0.6875rem] font-bold text-accent uppercase">
                {pred.breakoutTrigger.scenario}
              </span>
            </div>
            <p className="mt-1 text-xs text-subtle leading-tight">
              {pred.breakoutTrigger.condition}
            </p>
          </div>

          <div className="border-t border-border/60 pt-2 text-[0.6875rem] text-muted">
            Next Target on Breakout:{" "}
            <span className="font-mono font-bold text-fg">
              {fmtInt(pred.breakoutTrigger.targetOnBreak)}
            </span>
          </div>
        </div>
      </div>

      {/* Visual Roadmap & Dynamic Gravity Corridor */}
      <div className="rounded-xl border border-border bg-bg-muted/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2 text-xs">
          <span className="font-semibold uppercase tracking-wider text-fg">
            Real-Time Institutional Order Flow Corridor
          </span>
          <span className="font-mono text-subtle">
            Spot: <span className="font-bold text-fg">{fmtSpot(spot)}</span>
          </span>
        </div>

        {/* Track Progress Bar */}
        <div className="my-6 px-2">
          <div className="relative h-3 w-full rounded-full bg-border">
            {/* Spot Marker */}
            <div
              className="absolute -top-3.5 z-20 flex -translate-x-1/2 flex-col items-center transition-all duration-300"
              style={{ left: `${spotRelPct}%` }}
            >
              <span className="rounded bg-fg px-1.5 py-0.5 font-mono text-[0.625rem] font-bold text-bg shadow">
                Spot: {fmtSpot(spot)}
              </span>
              <div className="size-2 rotate-45 bg-fg" />
            </div>

            {/* Target Marker */}
            <div
              className="absolute -bottom-3.5 z-10 flex -translate-x-1/2 flex-col items-center transition-all duration-300"
              style={{ left: `${targetRelPct}%` }}
            >
              <div
                className={cn(
                  "size-2 rotate-45",
                  isBull ? "bg-put" : isBear ? "bg-call" : "bg-accent",
                )}
              />
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 font-mono text-[0.625rem] font-bold text-bg shadow",
                  isBull ? "bg-put" : isBear ? "bg-call" : "bg-accent",
                )}
              >
                Target: {fmtSpot(pred.predictedTarget)}
              </span>
            </div>
          </div>
        </div>

        {/* Floor and Ceiling Labels below track */}
        <div className="mt-5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
          <div className="flex flex-col">
            <span className="font-bold text-put">
              Support Floor: {fmtInt(pred.supportFloor.strike)}
            </span>
            <span className="font-mono text-[0.6875rem] text-subtle">
              OI: {fmtOi(pred.supportFloor.oi)} ({fmtOiChg(pred.supportFloor.oiChange)}) · Vol: {fmtOi(pred.supportFloor.volume)}
            </span>
          </div>

          <div className="hidden text-center sm:block">
            <span className="text-[0.6875rem] font-semibold text-muted uppercase">
              Equilibrium Gravity: {fmtSpot(pred.magneticCenter)}
            </span>
            <p className="font-mono text-[0.6875rem] text-subtle">
              Net Flow: {pred.metrics.institutionalFlowBias}
            </p>
          </div>

          <div className="flex flex-col text-right">
            <span className="font-bold text-call">
              Resistance Ceiling: {fmtInt(pred.resistanceCeiling.strike)}
            </span>
            <span className="font-mono text-[0.6875rem] text-subtle">
              OI: {fmtOi(pred.resistanceCeiling.oi)} ({fmtOiChg(pred.resistanceCeiling.oiChange)}) · Vol: {fmtOi(pred.resistanceCeiling.volume)}
            </span>
          </div>
        </div>
      </div>

      {/* Mathematical Factor Attribution Breakdown */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
            Quantitative Prediction Factor Breakdown (OI Change + Volume + PCR)
          </h3>
          <span className="font-mono text-xs text-subtle">
            3-Factor Attribution Model
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3">
          {pred.factors.map((f) => (
            <div
              key={f.name}
              className="flex flex-col justify-between rounded-xl border border-border bg-bg-muted/50 p-3.5 text-xs"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[0.625rem] font-bold uppercase",
                      f.impact === "Bullish" && "bg-put/15 text-put",
                      f.impact === "Bearish" && "bg-call/15 text-call",
                      f.impact === "Neutral" && "bg-bg text-subtle",
                    )}
                  >
                    {f.impact} (Weight {f.weightPct}%)
                  </span>
                  <span className="font-mono text-xs font-bold text-fg">
                    {f.metricValue}
                  </span>
                </div>
                <h4 className="mt-2 font-semibold text-fg">{f.name}</h4>
                <p className="mt-1 text-[0.6875rem] leading-relaxed text-subtle">
                  {f.rationale}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Academic & Quantitative Research Section (Collapsible) */}
      <div className="rounded-xl border border-accent/20 bg-accent/5 p-3.5">
        <button
          type="button"
          onClick={() => setShowResearch(!showResearch)}
          className="flex w-full items-center justify-between text-left text-xs font-semibold text-accent"
        >
          <div className="flex items-center gap-2">
            <BookOpen className="size-4" />
            <span>Does this model actually predict price movement? (Empirical Research & Evidence)</span>
          </div>
          <ChevronDown
            className={cn(
              "size-4 transition-transform duration-200",
              showResearch && "rotate-180",
            )}
          />
        </button>

        {showResearch && (
          <div className="mt-3 space-y-3 border-t border-accent/20 pt-3 text-xs leading-relaxed text-fg/90">
            <div>
              <h5 className="font-bold text-fg">1. Academic & Quantitative Evidence:</h5>
              <p className="mt-1 text-subtle">
                Seminal academic research in empirical asset pricing confirms that option-market metrics have predictive power over the underlying spot price:
              </p>
              <ul className="mt-1.5 list-inside list-disc space-y-1 text-subtle">
                <li>
                  <strong className="text-fg">Pan & Poteshman (2006, <em>Journal of Finance</em>):</strong> Found that signed option volume contains strong predictive signals for next-day and weekly stock returns because informed institutional investors leverage options for superior capital efficiency.
                </li>
                <li>
                  <strong className="text-fg">Cremers & Weinbaum (2010, <em>Journal of Financial and Quantitative Analysis</em>):</strong> Demonstrated that deviations in Put-Call pricing and volume imbalances accurately predict underlying stock drift.
                </li>
                <li>
                  <strong className="text-fg">Dealer Delta-Hedging Dynamics (Garman & Kohlhagen):</strong> When option market makers underwrite heavy Call or Put open interest, they are required by risk mandates to dynamically hedge their net delta in the spot/futures market. Heavy Put additions force market makers to buy dips (creating support), while heavy Call additions force market makers to sell rallies (creating resistance).
                </li>
              </ul>
            </div>

            <div>
              <h5 className="font-bold text-fg">2. How the 3 Metrics Work Together:</h5>
              <div className="mt-1 grid gap-2 sm:grid-cols-3 text-[0.6875rem] text-subtle">
                <div className="rounded bg-bg-elevated p-2 border border-border">
                  <span className="font-bold text-accent uppercase">ΔOI (Positioning)</span>
                  <p className="mt-0.5">Identifies where large desks are committing overnight balance sheet capital and defending strikes.</p>
                </div>
                <div className="rounded bg-bg-elevated p-2 border border-border">
                  <span className="font-bold text-accent uppercase">Volume (Velocity)</span>
                  <p className="mt-0.5">Reveals real-time intraday urgency before end-of-day OI settles, filtering out illiquid noise.</p>
                </div>
                <div className="rounded bg-bg-elevated p-2 border border-border">
                  <span className="font-bold text-accent uppercase">PCR (Sentiment Imbalance)</span>
                  <p className="mt-0.5">Measures crowd positioning vs smart money hedging, identifying trend continuation or mean reversion.</p>
                </div>
              </div>
            </div>

            <div className="rounded bg-bg-elevated p-2.5 text-[0.6875rem] text-subtle border border-border">
              <span className="font-bold text-fg">Key Real-World Caveat: </span>
              While option order flow predicts short-term gravitational attraction with high statistical accuracy, unexpected macroeconomic announcements (RBI rate hikes, geopolitical events) can overwhelm local order book hedges. Maintain strict stop-loss rules at all times.
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
