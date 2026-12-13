import {
  Calendar,
  Compass,
  Crosshair,
  Minus,
  Shield,
  Target,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import type { InstitutionalAnalysis, PcrSnapshot } from "@/lib/nifty/types";
import {
  fmtExpiry,
  fmtInt,
  fmtOi,
  fmtOiChg,
  fmtScore,
  fmtSpot,
} from "@/lib/nifty/format";
import { cn } from "@/lib/utils";

export function InstitutionalForecastCard({
  snapshot,
}: {
  snapshot: PcrSnapshot;
}) {
  const inst = snapshot.institutional;
  const isUp = inst.priceTarget.direction === "Upward";
  const isDown = inst.priceTarget.direction === "Downward";

  // Position of Spot within the Expected Range Corridor (0% to 100%)
  const rangeSpan = Math.max(1, inst.expectedRange.max - inst.expectedRange.min);
  const spotRelPct = Math.min(
    100,
    Math.max(0, ((snapshot.spot - inst.expectedRange.min) / rangeSpan) * 100),
  );
  const pinRelPct = Math.min(
    100,
    Math.max(0, ((inst.predictedExpiry - inst.expectedRange.min) / rangeSpan) * 100),
  );

  // Score meter from -100 to +100 normalized to 0% to 100%
  const scorePct = Math.min(100, Math.max(0, ((inst.score + 100) / 200) * 100));

  const stanceBg =
    inst.stance === "Strong Bullish"
      ? "bg-put/15 text-put border-put/30"
      : inst.stance === "Moderate Bullish"
        ? "bg-put/10 text-put border-put/20"
        : inst.stance === "Strong Bearish"
          ? "bg-call/15 text-call border-call/30"
          : inst.stance === "Moderate Bearish"
            ? "bg-call/10 text-call border-call/20"
            : "bg-bg-muted text-fg border-border";

  return (
    <section className="flex flex-col gap-5 rounded-2xl bg-bg-elevated p-4 shadow-[var(--shadow-border)] sm:p-6">
      {/* Header with Title and Stance Badge */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Compass className="size-4 text-accent" />
            <p className="text-xs font-medium tracking-widest text-muted uppercase">
              Institutional Order Flow Forecast
            </p>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-medium tracking-tight text-fg sm:text-2xl">
              Where is Price & Expiry Heading?
            </h2>
            {snapshot.expiry && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-accent shadow-sm">
                <Calendar className="size-3" />
                Target Expiry: {fmtExpiry(snapshot.expiry)}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide uppercase",
              stanceBg,
            )}
          >
            {isUp && <TrendingUp className="size-3.5" />}
            {isDown && <TrendingDown className="size-3.5" />}
            {!isUp && !isDown && <Minus className="size-3.5" />}
            {inst.stance}
          </span>
          <span className="rounded-full bg-bg-muted px-2.5 py-1 text-[0.6875rem] font-mono text-subtle uppercase">
            Confidence: {inst.confidence}
          </span>
        </div>
      </div>

      {/* Primary KPI Grid: Direction Target, Expiry Pin, and Bias Score */}
      <div className="grid gap-4 sm:grid-cols-3">
        {/* KPI 1: Directional Price Move */}
        <div className="flex flex-col justify-between rounded-xl bg-bg-muted/70 p-4 shadow-[var(--shadow-border)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium tracking-wider text-muted uppercase">
              Next Direction Target
            </span>
            <Target className="size-4 text-accent" />
          </div>
          <div className="my-2">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-fg sm:text-3xl">
                {fmtInt(inst.priceTarget.targetStrike)}
              </span>
              <span
                className={cn(
                  "font-mono text-sm font-medium tabular-nums",
                  inst.priceTarget.ptsDelta > 0
                    ? "text-put"
                    : inst.priceTarget.ptsDelta < 0
                      ? "text-call"
                      : "text-muted",
                )}
              >
                {inst.priceTarget.ptsDelta > 0 ? "+" : ""}
                {inst.priceTarget.ptsDelta} pts
              </span>
            </div>
            <p className="mt-1 text-xs text-subtle">
              {inst.priceTarget.direction === "Rangebound"
                ? "Consolidation within Fortress walls"
                : `${inst.priceTarget.direction} momentum projected`}
            </p>
          </div>
          <div className="border-t border-border/50 pt-2 text-[0.6875rem] text-muted">
            {inst.priceTarget.rationale}
          </div>
        </div>

        {/* KPI 2: Predicted Expiry Pin */}
        <div className="flex flex-col justify-between rounded-xl bg-bg-muted/70 p-4 shadow-[var(--shadow-border)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium tracking-wider text-muted uppercase">
              Predicted Expiry Pin ({fmtExpiry(snapshot.expiry)})
            </span>
            <Crosshair className="size-4 text-accent" />
          </div>
          <div className="my-2">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tabular-nums text-fg sm:text-3xl">
                {fmtInt(inst.predictedExpiry)}
              </span>
              <span className="text-xs text-subtle">strike</span>
            </div>
            <p className="mt-1 text-xs text-subtle">
              Max Pain ({fmtInt(snapshot.maxPain ?? 0)}) + Delta Center (
              {fmtSpot(inst.oiCenter)})
            </p>
          </div>
          <div className="border-t border-border/50 pt-2 text-[0.6875rem] text-muted">
            Expected Range: {fmtInt(inst.expectedRange.min)} –{" "}
            {fmtInt(inst.expectedRange.max)} ({inst.expectedRange.width} pts width)
          </div>
        </div>

        {/* KPI 3: Institutional Bias Meter (-100 to +100) */}
        <div className="flex flex-col justify-between rounded-xl bg-bg-muted/70 p-4 shadow-[var(--shadow-border)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium tracking-wider text-muted uppercase">
              Institutional Power Index
            </span>
            <Zap className="size-4 text-accent" />
          </div>
          <div className="my-2">
            <div className="flex items-baseline gap-2">
              <span
                className={cn(
                  "font-mono text-2xl font-semibold tabular-nums sm:text-3xl",
                  inst.score > 15
                    ? "text-put"
                    : inst.score < -15
                      ? "text-call"
                      : "text-fg",
                )}
              >
                {fmtScore(inst.score)}
              </span>
              <span className="text-xs text-subtle">/ 100</span>
            </div>
            {/* Visual Score Bar */}
            <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-bg shadow-[var(--shadow-border)]">
              <div className="absolute inset-0 flex">
                <div className="h-full w-1/2 bg-call/30" />
                <div className="h-full w-1/2 bg-put/30" />
              </div>
              <div
                className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg shadow-[0_0_0_2px_var(--color-bg)] transition-[left] duration-200"
                style={{ left: `${scorePct}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between font-mono text-[0.625rem] text-subtle">
              <span>-100 Call Dominance</span>
              <span>0 Neutral</span>
              <span>+100 Put Dominance</span>
            </div>
          </div>
          <div className="border-t border-border/50 pt-2 text-[0.6875rem] text-muted">
            {inst.freshBuildUp.verdict}
          </div>
        </div>
      </div>

      {/* Visual Expiry Corridor: Support Floor <-> Spot <-> Expiry Pin <-> Resistance Ceiling */}
      <div className="rounded-xl border border-border/80 bg-bg p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="size-3.5 text-subtle" />
            <h3 className="text-xs font-semibold tracking-wider text-fg uppercase">
              Expiry Settlement Corridor & Gravitational Pull
            </h3>
          </div>
          <span className="text-xs text-subtle">
            Spot: <span className="font-mono text-fg">{fmtSpot(snapshot.spot)}</span>
          </span>
        </div>

        {/* Visual Ruler Track */}
        <div className="relative my-6 px-4">
          {/* Main Corridor Line */}
          <div className="h-2 w-full rounded-full bg-gradient-to-r from-put/40 via-accent/30 to-call/40" />

          {/* Current Spot Marker */}
          <div
            className="absolute -top-7 -translate-x-1/2 flex flex-col items-center transition-[left] duration-200"
            style={{ left: `${spotRelPct}%` }}
          >
            <span className="rounded bg-fg px-1.5 py-0.5 font-mono text-[0.6875rem] font-bold text-bg shadow">
              Spot {fmtInt(snapshot.spot)}
            </span>
            <div className="h-2 w-0.5 bg-fg" />
          </div>

          {/* Predicted Expiry Pin Marker */}
          <div
            className="absolute -bottom-7 -translate-x-1/2 flex flex-col items-center transition-[left] duration-200"
            style={{ left: `${pinRelPct}%` }}
          >
            <div className="h-2 w-0.5 bg-accent" />
            <span className="rounded border border-accent/40 bg-bg-elevated px-1.5 py-0.5 font-mono text-[0.6875rem] font-medium text-fg shadow">
              Pin {fmtInt(inst.predictedExpiry)}
            </span>
          </div>
        </div>

        {/* Floor and Ceiling Labels below track */}
        <div className="mt-8 flex items-center justify-between pt-2 text-xs">
          <div className="flex flex-col items-start">
            <span className="font-medium text-put">
              Support Floor: {fmtInt(inst.supportWall.strike)}
            </span>
            <span className="font-mono text-[0.6875rem] text-subtle">
              {inst.supportWall.label} ({fmtOiChg(inst.supportWall.oiChange)} today)
            </span>
          </div>

          <div className="hidden text-center sm:block">
            <span className="text-[0.6875rem] text-muted uppercase">
              Equilibrium Gravity Center: {fmtSpot(inst.oiCenter)}
            </span>
          </div>

          <div className="flex flex-col items-end">
            <span className="font-medium text-call">
              Resistance Ceiling: {fmtInt(inst.resistanceWall.strike)}
            </span>
            <span className="font-mono text-[0.6875rem] text-subtle">
              {inst.resistanceWall.label} ({fmtOiChg(inst.resistanceWall.oiChange)} today)
            </span>
          </div>
        </div>
      </div>

      {/* Institutional Flow Breakdown & Trapped Positions */}
      <div className="grid gap-3 sm:grid-cols-2">
        {/* Fresh Writing vs Unwinding Flow */}
        <div className="rounded-xl bg-bg-muted/50 p-3.5">
          <h4 className="text-xs font-semibold tracking-wider text-muted uppercase">
            Intraday Institutional Additions
          </h4>
          <div className="mt-2.5 flex items-center justify-between text-sm">
            <div>
              <p className="text-xs text-subtle">
                {inst.freshBuildUp.totalPutOiAdded >= 0 ? "Fresh Put Writing" : "Put Unwinding"}
              </p>
              <p
                className={cn(
                  "font-mono text-base font-medium tabular-nums",
                  inst.freshBuildUp.totalPutOiAdded >= 0 ? "text-put" : "text-call",
                )}
              >
                {inst.freshBuildUp.totalPutOiAdded >= 0 ? "+" : "−"}
                {fmtOi(Math.abs(inst.freshBuildUp.totalPutOiAdded))}
              </p>
              <p className="text-[0.6875rem] text-subtle">
                {inst.freshBuildUp.putAdditionOi > 0
                  ? `Top addition at ${fmtInt(inst.freshBuildUp.putAdditionStrike)} (+${fmtOi(inst.freshBuildUp.putAdditionOi)})`
                  : "No fresh additions"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-subtle">
                {inst.freshBuildUp.totalCallOiAdded >= 0 ? "Fresh Call Writing" : "Call Short Covering"}
              </p>
              <p
                className={cn(
                  "font-mono text-base font-medium tabular-nums",
                  inst.freshBuildUp.totalCallOiAdded >= 0 ? "text-call" : "text-put",
                )}
              >
                {inst.freshBuildUp.totalCallOiAdded >= 0 ? "+" : "−"}
                {fmtOi(Math.abs(inst.freshBuildUp.totalCallOiAdded))}
              </p>
              <p className="text-[0.6875rem] text-subtle">
                {inst.freshBuildUp.callAdditionOi > 0
                  ? `Top addition at ${fmtInt(inst.freshBuildUp.callAdditionStrike)} (+${fmtOi(inst.freshBuildUp.callAdditionOi)})`
                  : "No fresh additions"}
              </p>
            </div>
          </div>
        </div>

        {/* Trapped Option Writer Risk Alert */}
        <div
          className={cn(
            "rounded-xl p-3.5 border",
            inst.trappedStatus.trapped !== "None"
              ? "border-call/40 bg-call/10"
              : "border-border/60 bg-bg-muted/50",
          )}
        >
          <div className="flex items-center gap-2">
            <Zap
              className={cn(
                "size-3.5",
                inst.trappedStatus.trapped !== "None"
                  ? "text-call"
                  : "text-subtle",
              )}
            />
            <h4
              className={cn(
                "text-xs font-semibold tracking-wider uppercase",
                inst.trappedStatus.trapped !== "None"
                  ? "text-call"
                  : "text-muted",
              )}
            >
              Option Writer Trapping Status:{" "}
              {inst.trappedStatus.trapped === "None"
                ? "Calm / No Squeeze"
                : `${inst.trappedStatus.trapped} Trapped!`}
            </h4>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-fg">
            {inst.trappedStatus.description}
          </p>
        </div>
      </div>

      {/* Institutional Consensus Executive Brief */}
      <div className="rounded-xl border border-accent/20 bg-accent/5 p-3.5 text-xs leading-relaxed text-fg/90">
        <span className="font-semibold text-fg">Executive Summary: </span>
        {inst.summary}
      </div>
    </section>
  );
}
