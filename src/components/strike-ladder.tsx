import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { BuildupType, PcrSnapshot, StrikeRow } from "@/lib/nifty/types";
import {
  fmtInt,
  fmtOi,
  fmtOiChg,
  fmtPcr,
  fmtSigned,
  fmtSpot,
  fmtVsSpot,
} from "@/lib/nifty/format";
import { cn } from "@/lib/utils";

export function StrikeLadder({ snapshot }: { snapshot: PcrSnapshot }) {
  const [open, setOpen] = useState<number | null>(snapshot.strikes.find((s) => s.isAtm)?.strike ?? null);
  const maxOi = Math.max(
    1,
    ...snapshot.strikes.flatMap((s) => [s.call.oi, s.put.oi]),
  );

  return (
    <section className="rounded-xl bg-bg-elevated p-3 shadow-[var(--shadow-border)] sm:p-4">
      <header className="mb-3 flex flex-col gap-2 px-1 sm:mb-4 sm:flex-row sm:items-baseline sm:justify-between">
        <div>
          <h2 className="text-sm font-medium tracking-wide text-fg">
            10 Strikes Around ATM
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.6875rem] text-subtle">
            <span>Flow Legend:</span>
            <span className="font-semibold text-put">LB (Long Buildup)</span>
            <span>•</span>
            <span className="font-semibold text-call">SB (Short Buildup)</span>
            <span>•</span>
            <span className="font-semibold text-sky-400">SC (Short Covering)</span>
            <span>•</span>
            <span className="font-semibold text-amber-400">LU (Long Unwinding)</span>
          </div>
        </div>
        <p className="text-xs text-muted">Tap a strike for OI change and distance</p>
      </header>

      <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8.5rem_minmax(0,1fr)_minmax(0,1fr)] px-3 pb-2 text-xs font-medium tracking-widest text-subtle uppercase md:grid">
        <span className="text-call">Call OI</span>
        <span className="text-call">LTP</span>
        <span className="text-center text-muted">Strike</span>
        <span className="text-right text-put">LTP</span>
        <span className="text-right text-put">Put OI</span>
      </div>

      <ol className="flex flex-col gap-2 md:gap-0">
        {snapshot.strikes.map((row) => (
          <StrikeRowCard
            key={row.strike}
            row={row}
            snapshot={snapshot}
            maxOi={maxOi}
            expanded={open === row.strike}
            onToggle={() => setOpen((cur) => (cur === row.strike ? null : row.strike))}
          />
        ))}
      </ol>
    </section>
  );
}

function StrikeRowCard({
  row,
  snapshot,
  maxOi,
  expanded,
  onToggle,
}: {
  row: StrikeRow;
  snapshot: PcrSnapshot;
  maxOi: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  const ceW = (row.call.oi / maxOi) * 100;
  const peW = (row.put.oi / maxOi) * 100;
  const isPain = row.strike === snapshot.maxPain;
  const isWall =
    row.strike === snapshot.maxCallOiStrike || row.strike === snapshot.maxPutOiStrike;
  const isRecommendedBuy =
    snapshot.activeBuyingStrategy?.recommendedOption?.strike === row.strike;
  const recommendedType = snapshot.activeBuyingStrategy?.recommendedOption?.type;
  const label = [
    `Strike ${fmtInt(row.strike)}`,
    row.isAtm ? "ATM" : null,
    `PCR ${fmtPcr(row.pcr)}`,
    expanded ? "collapse details" : "expand details",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <li
      className={cn(
        "rounded-md md:rounded-sm",
        row.isAtm ? "bg-bg-muted" : "bg-bg md:bg-transparent",
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-label={label}
        className="flex min-h-11 w-full flex-col gap-3 px-3 py-3 text-left transition-colors duration-150 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8.5rem_minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-2 md:py-2.5"
      >
        {/* Mobile View (< md) */}
        <div className="flex w-full flex-col gap-3 md:hidden">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <p className="font-mono text-base font-medium tabular-nums text-fg">
                {fmtInt(row.strike)}
              </p>
              {row.isAtm ? <Tag>ATM</Tag> : null}
              {isPain ? <Tag muted>Pain</Tag> : null}
              {isWall && row.strike === snapshot.maxCallOiStrike ? (
                <Tag tone="call">Wall</Tag>
              ) : null}
              {isWall && row.strike === snapshot.maxPutOiStrike ? (
                <Tag tone="put">Wall</Tag>
              ) : null}
              {isRecommendedBuy ? (
                <Tag tone={recommendedType === "CE" ? "put" : "call"}>
                  {`Buy ${recommendedType}`}
                </Tag>
              ) : null}
            </div>
            <span className="flex items-center gap-2 text-xs text-muted">
              PCR {fmtPcr(row.pcr)}
              <ChevronDown
                className={cn(
                  "size-4 transition-transform duration-150",
                  expanded && "rotate-180",
                )}
                strokeWidth={1.75}
              />
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <MobileLeg
              side="call"
              ltp={row.call.ltp}
              oi={row.call.oi}
              oiChange={row.call.oiChange}
              buildup={row.call.buildup}
              bar={ceW}
            />
            <MobileLeg
              side="put"
              ltp={row.put.ltp}
              oi={row.put.oi}
              oiChange={row.put.oiChange}
              buildup={row.put.buildup}
              bar={peW}
            />
          </div>
        </div>

        {/* Desktop 5-Column Grid Cells (>= md) */}
        {/* Column 1: Call OI */}
        <div className="hidden min-w-0 md:block">
          <div className="flex items-baseline gap-1.5 font-mono text-xs tabular-nums text-muted">
            <span className="font-semibold text-fg">{fmtOi(row.call.oi)}</span>
            <span
              className={cn(
                row.call.oiChange > 0 && "text-put",
                row.call.oiChange < 0 && "text-call",
              )}
            >
              {fmtOiChg(row.call.oiChange)}
            </span>
          </div>
          <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-bg">
            <div
              className="h-full rounded-full bg-call"
              style={{ width: `${ceW}%` }}
            />
          </div>
        </div>

        {/* Column 2: Call LTP */}
        <div className="hidden min-w-0 md:flex md:items-center md:gap-1.5">
          <BuildupPill buildup={row.call.buildup} />
          <span className="font-mono text-sm font-medium tabular-nums text-fg">
            {fmtSpot(row.call.ltp)}
          </span>
        </div>

        {/* Column 3: Strike Center */}
        <div className="hidden flex-col items-center justify-center gap-1 md:flex">
          <p className="font-mono text-base font-medium tabular-nums text-fg">
            {fmtInt(row.strike)}
          </p>
          <p className="font-mono text-xs tabular-nums text-muted">
            PCR {fmtPcr(row.pcr)}
          </p>
          <div className="flex flex-wrap justify-center gap-1">
            {row.isAtm ? <Tag>ATM</Tag> : null}
            {isPain ? <Tag muted>Pain</Tag> : null}
            {isWall && row.strike === snapshot.maxCallOiStrike ? (
              <Tag tone="call">Wall</Tag>
            ) : null}
            {isWall && row.strike === snapshot.maxPutOiStrike ? (
              <Tag tone="put">Wall</Tag>
            ) : null}
            {isRecommendedBuy ? (
              <Tag tone={recommendedType === "CE" ? "put" : "call"}>
                {`Buy ${recommendedType}`}
              </Tag>
            ) : null}
          </div>
        </div>

        {/* Column 4: Put LTP */}
        <div className="hidden min-w-0 md:flex md:items-center md:justify-end md:gap-1.5">
          <span className="font-mono text-sm font-medium tabular-nums text-fg">
            {fmtSpot(row.put.ltp)}
          </span>
          <BuildupPill buildup={row.put.buildup} />
        </div>

        {/* Column 5: Put OI */}
        <div className="hidden min-w-0 md:block md:text-right">
          <div className="flex items-baseline justify-end gap-1.5 font-mono text-xs tabular-nums text-muted">
            <span
              className={cn(
                row.put.oiChange > 0 && "text-put",
                row.put.oiChange < 0 && "text-call",
              )}
            >
              {fmtOiChg(row.put.oiChange)}
            </span>
            <span className="font-semibold text-fg">{fmtOi(row.put.oi)}</span>
          </div>
          <div className="mt-1.5 flex h-1.5 justify-end overflow-hidden rounded-full bg-bg">
            <div
              className="h-full rounded-full bg-put"
              style={{ width: `${peW}%` }}
            />
          </div>
        </div>
      </button>

      {expanded ? (
        <div className="border-t border-border px-3 py-3">
          <p className="text-xs text-muted">{fmtVsSpot(row.strike, snapshot.spot)}</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
            <Detail label="Call Δ OI" value={fmtOiChg(row.call.oiChange)} down={row.call.oiChange < 0} up={row.call.oiChange > 0} />
            <Detail label="Put Δ OI" value={fmtOiChg(row.put.oiChange)} down={row.put.oiChange < 0} up={row.put.oiChange > 0} />
            <Detail label="Call chg" value={fmtSigned(row.call.change)} down={row.call.change < 0} up={row.call.change > 0} />
            <Detail label="Put chg" value={fmtSigned(row.put.change)} down={row.put.change < 0} up={row.put.change > 0} />
            <Detail label="Call vol" value={row.call.volume ? fmtOi(row.call.volume) : "—"} />
            <Detail label="Put vol" value={row.put.volume ? fmtOi(row.put.volume) : "—"} />
            <Detail label="Call OI" value={fmtOi(row.call.oi)} />
            <Detail label="Put OI" value={fmtOi(row.put.oi)} />
          </dl>
        </div>
      ) : null}
    </li>
  );
}

function BuildupPill({ buildup }: { buildup: BuildupType }) {
  if (buildup === "Neutral") return null;
  const config = {
    "Long Buildup": {
      short: "LB",
      label: "Long Buildup (Bullish Accumulation)",
      bg: "bg-put/20 text-put border-put/40",
    },
    "Short Buildup": {
      short: "SB",
      label: "Short Buildup (Bearish Writing)",
      bg: "bg-call/20 text-call border-call/40",
    },
    "Short Covering": {
      short: "SC",
      label: "Short Covering (Squeeze Rally)",
      bg: "bg-sky-500/20 text-sky-400 border-sky-500/40",
    },
    "Long Unwinding": {
      short: "LU",
      label: "Long Unwinding (Long Liquidation)",
      bg: "bg-amber-500/20 text-amber-400 border-amber-500/40",
    },
  }[buildup];
  if (!config) return null;
  return (
    <span
      title={config.label}
      className={cn(
        "inline-block rounded border px-1 py-px text-[0.5625rem] font-bold tracking-tight uppercase cursor-help transition-transform hover:scale-110",
        config.bg,
      )}
    >
      {config.short}
    </span>
  );
}

function MobileLeg({
  side,
  ltp,
  oi,
  oiChange,
  buildup,
  bar,
}: {
  side: "call" | "put";
  ltp: number;
  oi: number;
  oiChange: number;
  buildup: BuildupType;
  bar: number;
}) {
  const isCall = side === "call";
  return (
    <div className={cn("min-w-0", !isCall && "text-right")}>
      <p className={cn("text-xs font-medium tracking-widest uppercase md:hidden", isCall ? "text-call" : "text-put")}>
        {isCall ? "Call" : "Put"}
      </p>
      <div className={cn("mt-1 flex items-baseline gap-1.5 md:mt-0", !isCall && "justify-end")}>
        {isCall && <BuildupPill buildup={buildup} />}
        <p className="font-mono text-base tabular-nums text-fg md:text-sm">
          {fmtSpot(ltp)}
        </p>
        {!isCall && <BuildupPill buildup={buildup} />}
      </div>
      <p className="mt-0.5 font-mono text-xs tabular-nums text-muted">
        OI {fmtOi(oi)}
        <span
          className={cn(
            "ml-1.5",
            oiChange > 0 && "text-put",
            oiChange < 0 && "text-call",
          )}
        >
          {fmtOiChg(oiChange)}
        </span>
      </p>
      <div
        className={cn(
          "mt-2 flex h-1.5 overflow-hidden rounded-full bg-bg",
          !isCall && "justify-end",
          isCall ? "md:order-none" : "",
        )}
      >
        <div
          className={cn("h-full rounded-full", isCall ? "bg-call" : "bg-put")}
          style={{ width: `${bar}%` }}
        />
      </div>
    </div>
  );
}

function Tag({
  children,
  muted,
  tone,
}: {
  children: string;
  muted?: boolean;
  tone?: "call" | "put";
}) {
  return (
    <span
      className={cn(
        "rounded-full px-1.5 py-px text-xs font-medium leading-4 tracking-wide uppercase",
        muted && "bg-bg text-muted shadow-[var(--shadow-border)]",
        tone === "call" && "bg-call-dim text-call",
        tone === "put" && "bg-put-dim text-put",
        !muted && !tone && "bg-fg text-bg",
      )}
    >
      {children}
    </span>
  );
}

function Detail({
  label,
  value,
  up,
  down,
}: {
  label: string;
  value: string;
  up?: boolean;
  down?: boolean;
}) {
  return (
    <div>
      <dt className="text-xs tracking-widest text-subtle uppercase">{label}</dt>
      <dd
        className={cn(
          "mt-0.5 font-mono text-sm tabular-nums text-fg",
          up && "text-put",
          down && "text-call",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
