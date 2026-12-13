import {
  CheckCircle2,
  Compass,
  Gauge,
  ShieldAlert,
} from "lucide-react";
import type { PcrSnapshot } from "@/lib/nifty/types";
import { fmtSpot } from "@/lib/nifty/format";
import { cn } from "@/lib/utils";

export function IntradayConfluenceRadar({
  snapshot,
}: {
  snapshot: PcrSnapshot;
}) {
  const intraday = snapshot.intraday;
  const pivots = intraday.pivotLevels;
  const spot = snapshot.spot;
  const accuracy = intraday.accuracyScore;

  // Stance Styling
  const isBullish = intraday.overallBias.includes("Bullish");
  const isBearish = intraday.overallBias.includes("Bearish");

  // Relative Position of Spot in the S2 to R2 range
  const pivotSpan = Math.max(1, pivots.r2 - pivots.s2);
  const spotPivotRel = Math.min(
    100,
    Math.max(0, ((spot - pivots.s2) / pivotSpan) * 100),
  );

  return (
    <section className="flex flex-col gap-5 rounded-2xl bg-bg-elevated p-4 shadow-[var(--shadow-border)] sm:p-6 border border-border">
      {/* Header with Title and Accuracy Meter Badge */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Compass className="size-4 text-accent" />
            <span className="text-xs font-semibold tracking-wider text-muted uppercase">
              Intraday Confluence & Accuracy Engine
            </span>
          </div>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-fg sm:text-2xl">
            Multi-Factor Confluence & Trap Detector
          </h2>
        </div>

        {/* Accuracy Score Pill */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 font-mono text-xs font-bold text-accent">
            <Gauge className="size-3.5" />
            <span>{accuracy}% Directional Accuracy</span>
          </div>
          <span
            className={cn(
              "rounded-full px-3 py-1 text-xs font-bold uppercase",
              isBullish
                ? "bg-put/15 text-put border border-put/30"
                : isBearish
                  ? "bg-call/15 text-call border border-call/30"
                  : "bg-bg-muted text-fg border border-border",
            )}
          >
            {intraday.overallBias}
          </span>
        </div>
      </div>

      {/* Fakeout / Trap Warning Alert Banner (if active) */}
      {intraday.fakeoutWarning && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <ShieldAlert className="size-5 shrink-0 text-amber-400 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-bold uppercase tracking-wider text-amber-300">
              High-Risk Trap Detected
            </h4>
            <p className="leading-relaxed">{intraday.fakeoutWarning}</p>
          </div>
        </div>
      )}

      {/* Grid: 5-Point Confluence Checklist & Intraday Pivots Bar */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: 5-Point Confluence Checklist (7 cols) */}
        <div className="flex flex-col gap-3 lg:col-span-7">
          <div className="flex items-center justify-between text-xs text-muted">
            <span className="font-semibold uppercase tracking-wider">
              5-Point Confluence Checklist
            </span>
            <span className="font-mono text-accent">
              {intraday.confluenceChecks.filter((c) => c.passed).length} of 5 Factors Passed ({intraday.confluenceScore}%)
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {intraday.confluenceChecks.map((check) => (
              <div
                key={check.id}
                className={cn(
                  "flex items-center justify-between rounded-lg border p-3 text-xs transition-colors",
                  check.passed
                    ? "border-put/30 bg-put/5 text-fg"
                    : "border-border/60 bg-bg-muted/40 text-subtle",
                )}
              >
                <div className="flex items-center gap-2.5">
                  {check.passed ? (
                    <CheckCircle2 className="size-4 text-put shrink-0" />
                  ) : (
                    <div className="size-4 rounded-full border border-subtle/50 flex items-center justify-center text-[0.625rem] text-subtle">
                      —
                    </div>
                  )}
                  <div>
                    <span className="font-semibold text-fg">{check.name}</span>
                    <p className="text-[0.6875rem] text-subtle leading-tight">
                      {check.details}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0 ml-2">
                  <span
                    className={cn(
                      "font-mono text-xs font-bold",
                      check.passed ? "text-put" : "text-muted",
                    )}
                  >
                    {check.value}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Intraday Pivots & Floor Levels (5 cols) */}
        <div className="flex flex-col justify-between rounded-xl bg-bg-muted/60 p-4 border border-border lg:col-span-5">
          <div>
            <div className="flex items-center justify-between border-b border-border/60 pb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-fg">
                Intraday Reference Pivots
              </span>
              <span className="font-mono text-xs text-subtle">
                Spot: {fmtSpot(spot)}
              </span>
            </div>

            {/* Visual Level Roadmap */}
            <div className="my-4 space-y-2 text-xs font-mono">
              {/* R2 */}
              <div className="flex items-center justify-between rounded px-2 py-1 bg-call/10 text-call">
                <span className="font-bold">Resistance 2 (R2)</span>
                <span>{fmtSpot(pivots.r2)}</span>
              </div>
              {/* R1 */}
              <div className="flex items-center justify-between rounded px-2 py-1 bg-call/5 text-call/80">
                <span className="font-semibold">Resistance 1 (R1)</span>
                <span>{fmtSpot(pivots.r1)}</span>
              </div>
              {/* Central Pivot */}
              <div
                className={cn(
                  "flex items-center justify-between rounded px-2.5 py-1.5 font-bold border",
                  spot >= pivots.pivot
                    ? "border-put/40 bg-put/10 text-put"
                    : "border-call/40 bg-call/10 text-call",
                )}
              >
                <span>CENTRAL PIVOT (P)</span>
                <span>{fmtSpot(pivots.pivot)}</span>
              </div>
              {/* S1 */}
              <div className="flex items-center justify-between rounded px-2 py-1 bg-put/5 text-put/80">
                <span className="font-semibold">Support 1 (S1)</span>
                <span>{fmtSpot(pivots.s1)}</span>
              </div>
              {/* S2 */}
              <div className="flex items-center justify-between rounded px-2 py-1 bg-put/10 text-put">
                <span className="font-bold">Support 2 (S2)</span>
                <span>{fmtSpot(pivots.s2)}</span>
              </div>
            </div>

            {/* Spot Location Relative Progress */}
            <div className="space-y-1">
              <div className="flex justify-between text-[0.625rem] text-subtle font-mono">
                <span>S2 ({fmtSpot(pivots.s2)})</span>
                <span>Pivot ({fmtSpot(pivots.pivot)})</span>
                <span>R2 ({fmtSpot(pivots.r2)})</span>
              </div>
              <div className="relative h-2 w-full rounded-full bg-border overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-500",
                    isBullish ? "bg-put" : isBearish ? "bg-call" : "bg-accent",
                  )}
                  style={{ width: `${spotPivotRel}%` }}
                />
              </div>
            </div>
          </div>

          {/* VWAP Estimate Footer */}
          <div className="mt-4 border-t border-border/60 pt-2.5 flex items-center justify-between text-xs text-subtle">
            <span>Estimated Intraday VWAP:</span>
            <span className="font-mono font-bold text-fg">
              {fmtSpot(pivots.vwapEstimate)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
