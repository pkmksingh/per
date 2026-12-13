import { cn } from "@/lib/utils";
import { fmtPcr } from "@/lib/nifty/format";

export function PcrMeter({
  value,
  label,
}: {
  value: number | null;
  label: string;
}) {
  const capped = value == null ? 0 : Math.min(Math.max(value, 0), 2);
  const pct = (capped / 2) * 100;

  return (
    <div className="flex flex-col gap-2">
      <div
        className="relative h-2 overflow-hidden rounded-full bg-bg-muted shadow-[var(--shadow-border)]"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={2}
        aria-valuenow={value ?? undefined}
        aria-valuetext={fmtPcr(value)}
      >
        <div className="absolute inset-0 flex">
          <div className="h-full w-[35%] bg-call/25" />
          <div className="h-full flex-1 bg-accent/15" />
          <div className="h-full w-[40%] bg-put/25" />
        </div>
        <div
          className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg shadow-[0_0_0_3px_var(--color-bg)] transition-[left] duration-200 ease-out"
          style={{ left: `${pct}%` }}
        />
      </div>
      <div className="flex justify-between font-mono text-xs tabular-nums text-subtle">
        <span>Call-heavy</span>
        <span>1.00</span>
        <span>Put-heavy</span>
      </div>
    </div>
  );
}

export function OiSplit({
  callOi,
  putOi,
  className,
}: {
  callOi: number;
  putOi: number;
  className?: string;
}) {
  const total = callOi + putOi;
  const putPct = total > 0 ? (putOi / total) * 100 : 50;
  const callPct = total > 0 ? Math.round((callOi / total) * 100) : 50;
  const putPctRound = total > 0 ? 100 - callPct : 50;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex h-1.5 overflow-hidden rounded-full bg-bg-muted">
        <div
          className="h-full bg-call transition-[width] duration-200"
          style={{ width: `${100 - putPct}%` }}
        />
        <div
          className="h-full bg-put transition-[width] duration-200"
          style={{ width: `${putPct}%` }}
        />
      </div>
      <div className="flex justify-between text-xs">
        <span className="font-mono tabular-nums text-call">CE {callPct}%</span>
        <span className="font-mono tabular-nums text-put">PE {putPctRound}%</span>
      </div>
    </div>
  );
}
