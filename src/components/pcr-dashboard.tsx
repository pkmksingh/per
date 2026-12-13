import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Calendar,
  ChevronDown,
  Radar,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import { getNiftyPcr } from "@/lib/nifty/get-pcr";
import type {
  AtmStraddle,
  PcrResult,
  PcrSnapshot,
  SmartMoneyAlert,
} from "@/lib/nifty/types";
import {
  biasLabel,
  fmtExpiry,
  fmtInt,
  fmtIstTime,
  fmtOi,
  fmtPcr,
  fmtSigned,
  fmtSpot,
} from "@/lib/nifty/format";
import { cn } from "@/lib/utils";
import { OiSplit, PcrMeter } from "./pcr-meter";
import { StrikeLadder } from "./strike-ladder";
import { InstitutionalForecastCard } from "./institutional-card";
import { TradeStrategyMatrix } from "./trade-strategy-matrix";
import { IntradaySignalTerminal } from "./intraday-signal-terminal";
import { IntradayConfluenceRadar } from "./intraday-confluence-radar";
import { RealtimePricePredictor } from "./realtime-price-predictor";

type RefreshInterval = 1_000 | 3_000 | 5_000 | 10_000 | 0;

const SPEEDS: Array<{ id: RefreshInterval; label: string }> = [
  { id: 1_000, label: "⚡ 1s Realtime" },
  { id: 3_000, label: "3s Fast" },
  { id: 5_000, label: "5s" },
  { id: 0, label: "Manual" },
];

const POPULAR_TICKERS = [
  { symbol: "NIFTY", label: "Nifty 50" },
  { symbol: "BANKNIFTY", label: "Bank Nifty" },
  { symbol: "FINNIFTY", label: "Fin Nifty" },
  { symbol: "RELIANCE", label: "Reliance" },
  { symbol: "HDFCBANK", label: "HDFC Bank" },
  { symbol: "INFY", label: "Infosys" },
  { symbol: "TCS", label: "TCS" },
  { symbol: "SBIN", label: "SBI" },
  { symbol: "TATAMOTORS", label: "Tata Motors" },
];

export function PcrDashboard({ initial }: { initial: PcrResult }) {
  const queryClient = useQueryClient();
  const [symbol, setSymbol] = useState<string>("NIFTY");
  const [selectedExpiry, setSelectedExpiry] = useState<string>("");
  const [searchInput, setSearchInput] = useState<string>("");
  const [speedMs, setSpeedMs] = useState<RefreshInterval>(3_000);
  const [tickFlash, setTickFlash] = useState<"up" | "down" | null>(null);
  const [secondsAgo, setSecondsAgo] = useState<number>(0);
  const [pcrHistory, setPcrHistory] = useState<
    Array<{ time: string; pcr: number }>
  >([]);

  const prevSpotRef = useRef<number | null>(
    initial.ok ? initial.snapshot.spot : null,
  );
  const lastSuccessAtRef = useRef<number>(Date.now());

  const query = useQuery({
    queryKey: ["pcr-data", symbol, selectedExpiry],
    queryFn: () =>
      getNiftyPcr({
        data: {
          symbol,
          expiry: selectedExpiry || undefined,
        },
      }),
    initialData:
      symbol === "NIFTY" && !selectedExpiry ? initial : undefined,
    placeholderData: (previousData) => {
      if (previousData?.ok && previousData.snapshot.symbol !== symbol) {
        return undefined;
      }
      return previousData;
    },
    refetchInterval: speedMs > 0 ? speedMs : false,
    refetchIntervalInBackground: true,
  });

  const isSymbolLoading =
    query.isLoading ||
    (query.isFetching &&
      (!query.data ||
        (query.data.ok && query.data.snapshot.symbol !== symbol)));

  const result = isSymbolLoading
    ? undefined
    : (query.data ??
      (symbol === "NIFTY" && !selectedExpiry ? initial : undefined));

  const currentSpot = result?.ok ? result.snapshot.spot : null;

  // Realtime tick detector on spot price changes
  useEffect(() => {
    if (currentSpot != null) {
      lastSuccessAtRef.current = Date.now();
      setSecondsAgo(0);
      if (prevSpotRef.current != null) {
        if (currentSpot > prevSpotRef.current) {
          setTickFlash("up");
          const timer = setTimeout(() => setTickFlash(null), 900);
          prevSpotRef.current = currentSpot;
          return () => clearTimeout(timer);
        } else if (currentSpot < prevSpotRef.current) {
          setTickFlash("down");
          const timer = setTimeout(() => setTickFlash(null), 900);
          prevSpotRef.current = currentSpot;
          return () => clearTimeout(timer);
        }
      }
      prevSpotRef.current = currentSpot;
    }
  }, [currentSpot]);

  // Rolling real-time PCR history tracking
  useEffect(() => {
    if (result && result.ok) {
      const pcrVal =
        result.snapshot.windowPcr ?? result.snapshot.chainPcr ?? 0;
      if (pcrVal > 0) {
        const timeStr = new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        setPcrHistory((prev) => {
          if (
            prev.length > 0 &&
            prev[prev.length - 1].pcr === pcrVal &&
            prev.length > 15
          ) {
            return prev;
          }
          const next = [...prev, { time: timeStr, pcr: pcrVal }];
          return next.slice(-25);
        });
      }
    }
  }, [result]);

  // Elapsed seconds timer for live feed heartbeat
  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = Math.floor(
        (Date.now() - lastSuccessAtRef.current) / 1000,
      );
      setSecondsAgo(elapsed);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleManualRefresh = async () => {
    try {
      const fresh = await getNiftyPcr({
        data: {
          symbol,
          expiry: selectedExpiry || undefined,
          bypassCache: true,
        },
      });
      queryClient.setQueryData(
        ["pcr-data", symbol, selectedExpiry],
        fresh,
      );
      lastSuccessAtRef.current = Date.now();
      setSecondsAgo(0);
    } catch {
      await query.refetch();
    }
  };

  const handleSelectSymbol = (newSym: string) => {
    setSymbol(newSym);
    setSelectedExpiry("");
    setPcrHistory([]);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchInput.trim().toUpperCase();
    if (clean) {
      handleSelectSymbol(clean);
      setSearchInput("");
    }
  };

  return (
    <main className="mx-auto min-h-dvh max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <Header
        result={result}
        activeSymbol={symbol}
        onSelectSymbol={handleSelectSymbol}
        selectedExpiry={selectedExpiry}
        onSelectExpiry={setSelectedExpiry}
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        onSearchSubmit={handleSearchSubmit}
        fetching={query.isFetching}
        onRefresh={handleManualRefresh}
        speedMs={speedMs}
        onSpeedChange={setSpeedMs}
        tickFlash={tickFlash}
        secondsAgo={secondsAgo}
      />
      {isSymbolLoading ? (
        <div className="flex flex-col items-center justify-center gap-4 rounded-2xl bg-bg-elevated py-24 px-6 text-center shadow-[var(--shadow-border)]">
          <RefreshCw className="size-8 animate-spin text-accent" />
          <div className="space-y-1.5 max-w-md">
            <h3 className="text-base font-semibold text-fg">
              Streaming Realtime {symbol} Derivatives Data
            </h3>
            <p className="text-xs text-subtle leading-relaxed">
              Fetching live NSE option chain, spot price, OI buildup quadrants, and institutional order flow for {symbol}...
            </p>
          </div>
        </div>
      ) : result?.ok ? (
        <LiveBody snapshot={result.snapshot} pcrHistory={pcrHistory} />
      ) : (
        <ErrorBody
          symbol={symbol}
          message={result?.error ?? `Could not load ${symbol} data`}
          onRetry={handleManualRefresh}
          onReset={() => handleSelectSymbol("NIFTY")}
        />
      )}
      <footer className="mt-10 border-t border-border pt-4 text-xs leading-relaxed text-subtle">
        Put-call ratio, institutional order flow, and derivatives option
        chain streamed live from NSE feeds. Figures are delayed exchange
        data, not investment advice.
      </footer>
    </main>
  );
}

function Header({
  result,
  activeSymbol,
  onSelectSymbol,
  selectedExpiry,
  onSelectExpiry,
  searchInput,
  onSearchInputChange,
  onSearchSubmit,
  fetching,
  onRefresh,
  speedMs,
  onSpeedChange,
  tickFlash,
  secondsAgo,
}: {
  result: PcrResult | undefined;
  activeSymbol: string;
  onSelectSymbol: (sym: string) => void;
  selectedExpiry: string;
  onSelectExpiry: (exp: string) => void;
  searchInput: string;
  onSearchInputChange: (val: string) => void;
  onSearchSubmit: (e: React.FormEvent) => void;
  fetching: boolean;
  onRefresh: () => void;
  speedMs: RefreshInterval;
  onSpeedChange: (speed: RefreshInterval) => void;
  tickFlash: "up" | "down" | null;
  secondsAgo: number;
}) {
  const snap = result && result.ok ? result.snapshot : null;
  const up = (snap?.change ?? 0) >= 0;

  return (
    <header className="mb-8 flex flex-col gap-5 border-b border-border pb-6">
      {/* Top Bar: Title & Realtime Stream Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium tracking-widest text-muted uppercase">
              NSE F&O Derivatives
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-put/10 px-2 py-0.5 text-[0.625rem] font-medium text-put">
              <Zap className="size-3" /> Realtime Stream
            </span>
          </div>
          <h1 className="mt-1 text-3xl font-medium tracking-tight text-fg sm:text-4xl">
            {snap?.companyName || snap?.symbol || activeSymbol} PCR
          </h1>
        </div>

        {/* Speed Controls & Instant Refresh Button */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Refresh Rate Selector Pills */}
          <div className="flex items-center rounded-lg bg-bg-elevated p-1 shadow-[var(--shadow-border)]">
            {SPEEDS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSpeedChange(s.id)}
                className={cn(
                  "rounded px-2.5 py-1 text-xs font-medium transition-colors",
                  speedMs === s.id
                    ? "bg-bg-muted text-fg shadow-sm"
                    : "text-subtle hover:text-fg",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-lg bg-bg-elevated px-3 text-sm text-fg shadow-[var(--shadow-border)] transition-transform duration-150 ease-out active:scale-[0.96]"
            aria-label="Instant Refresh PCR"
          >
            <RefreshCw
              className={cn("size-4", fetching && "animate-spin text-put")}
              strokeWidth={1.75}
            />
            <span className="hidden sm:inline">Sync Now</span>
          </button>
        </div>
      </div>

      {/* Ticker Search & Popular Tickers Selector */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Search Input Form */}
        <form
          onSubmit={onSearchSubmit}
          className="relative flex-1 min-w-[220px] max-w-sm"
        >
          <input
            type="text"
            value={searchInput}
            onChange={(e) => onSearchInputChange(e.target.value)}
            placeholder="Type any F&O ticker (e.g. ADANIENT, LT)..."
            className="w-full rounded-lg bg-bg-elevated py-1.5 pl-9 pr-14 text-xs font-mono text-fg shadow-[var(--shadow-border)] placeholder:text-subtle focus:outline-none focus:ring-1 focus:ring-accent"
          />
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-subtle" />
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded bg-bg-muted px-2 py-0.5 text-[0.6875rem] font-medium text-fg hover:bg-fg hover:text-bg transition-colors"
          >
            Go
          </button>
        </form>

        {/* Quick Tickers Horizontal Bar */}
        <div className="flex flex-wrap items-center gap-1.5">
          {POPULAR_TICKERS.map((t) => (
            <button
              key={t.symbol}
              type="button"
              onClick={() => onSelectSymbol(t.symbol)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-mono transition-colors",
                activeSymbol === t.symbol
                  ? "bg-fg text-bg font-bold shadow-sm"
                  : "bg-bg-elevated text-subtle hover:text-fg shadow-[var(--shadow-border)]",
              )}
            >
              {t.symbol}
            </button>
          ))}
          {!POPULAR_TICKERS.some((t) => t.symbol === activeSymbol) && (
            <span className="rounded-md bg-accent px-2.5 py-1 text-xs font-mono font-bold text-bg shadow-sm">
              ★ {activeSymbol}
            </span>
          )}
        </div>
      </div>

      {/* Expiry Date Selector Bar */}
      {snap?.expiryDates && snap.expiryDates.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <div className="flex items-center gap-1 text-xs font-medium text-muted uppercase">
            <Calendar className="size-3.5 text-accent" />
            <span>Expiry:</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {snap.expiryDates.slice(0, 6).map((exp: string, idx: number) => {
              const isSelected =
                (selectedExpiry || snap.expiry) === exp;
              return (
                <button
                  key={exp}
                  type="button"
                  onClick={() => onSelectExpiry(exp)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-mono transition-colors",
                    isSelected
                      ? "bg-accent text-bg font-bold shadow-sm"
                      : "bg-bg-elevated text-subtle hover:text-fg shadow-[var(--shadow-border)]",
                  )}
                >
                  {isSelected && fetching && (
                    <RefreshCw className="size-3 animate-spin text-bg" />
                  )}
                  <span>{fmtExpiry(exp)}</span>
                  {idx === 0
                    ? "(Current)"
                    : idx === 1
                      ? "(Next)"
                      : ""}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Spot Price & Status Bar */}
      {snap ? (
        <div className="flex flex-wrap items-end justify-between gap-4 pt-2">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-medium tracking-widest text-muted uppercase">
                {snap.companyName
                  ? `${snap.companyName} (${snap.symbol})`
                  : snap.symbol}{" "}
                Spot
              </p>
              {tickFlash === "up" && (
                <span className="font-mono text-xs font-semibold text-put animate-bounce">
                  ▲ Tick Up
                </span>
              )}
              {tickFlash === "down" && (
                <span className="font-mono text-xs font-semibold text-call animate-bounce">
                  ▼ Tick Down
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p
                className={cn(
                  "rounded font-mono text-4xl font-medium tabular-nums leading-none tracking-tight text-fg transition-colors duration-200 sm:text-5xl",
                  tickFlash === "up" && "flash-up",
                  tickFlash === "down" && "flash-down",
                )}
              >
                {fmtSpot(snap.spot)}
              </p>
              <p
                className={cn(
                  "font-mono text-sm tabular-nums sm:text-base",
                  up ? "text-put" : "text-call",
                )}
              >
                {fmtSigned(snap.change)} ({fmtSigned(snap.changePct)}%)
              </p>
            </div>
          </div>

          <StatusChip
            snapshot={snap}
            speedMs={speedMs}
            secondsAgo={secondsAgo}
            fetching={fetching}
          />
        </div>
      ) : null}
    </header>
  );
}

function StatusChip({
  snapshot,
  speedMs,
  secondsAgo,
  fetching,
}: {
  snapshot: PcrSnapshot;
  speedMs: RefreshInterval;
  secondsAgo: number;
  fetching: boolean;
}) {
  const live = snapshot.market === "live";
  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <div className="flex items-center gap-2">
        {fetching && (
          <span className="inline-flex items-center gap-1 font-mono text-[0.6875rem] text-accent">
            <Activity className="size-3 animate-spin" /> Fetching...
          </span>
        )}
        <span
          className={cn(
            "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium tracking-wide uppercase",
            live
              ? "bg-put-dim text-put"
              : "bg-bg-muted text-muted shadow-[var(--shadow-border)]",
          )}
        >
          <span
            className={cn(
              "size-1.5 rounded-full",
              live ? "live-dot bg-put" : "bg-subtle",
            )}
          />
          {live ? "Live session" : "Market closed"}
        </span>
      </div>
      <p className="font-mono text-[0.6875rem] tabular-nums text-subtle">
        {fmtExpiry(snapshot.expiry)} expiry ·{" "}
        {secondsAgo === 0
          ? "Synced just now"
          : `Synced ${secondsAgo}s ago`}{" "}
        · {speedMs > 0 ? `Stream ${speedMs / 1000}s` : "Manual"}
      </p>
    </div>
  );
}

function PcrTrendSparkline({
  history,
}: {
  history: Array<{ time: string; pcr: number }>;
}) {
  if (history.length < 2) return null;
  const values = history.map((h) => h.pcr);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 0.1;
  const width = 110;
  const height = 24;
  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - ((v - min) / range) * (height - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const first = values[0];
  const last = values[values.length - 1];
  const delta = last - first;
  const up = delta > 0.02;
  const down = delta < -0.02;

  return (
    <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
      <div className="flex items-center gap-1.5">
        <svg
          width={width}
          height={height}
          className="overflow-visible"
        >
          <polyline
            fill="none"
            stroke={
              up
                ? "var(--color-put)"
                : down
                  ? "var(--color-call)"
                  : "var(--color-accent)"
            }
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={points}
          />
          <circle
            cx={width}
            cy={
              height -
              ((last - min) / range) * (height - 6) -
              3
            }
            r="3"
            fill={
              up
                ? "var(--color-put)"
                : down
                  ? "var(--color-call)"
                  : "var(--color-accent)"
            }
          />
        </svg>
      </div>
      <span
        className={cn(
          "font-mono text-xs font-semibold tabular-nums",
          up ? "text-put" : down ? "text-call" : "text-subtle",
        )}
      >
        {delta >= 0 ? "+" : ""}
        {delta.toFixed(2)} Δ
      </span>
    </div>
  );
}

function AtmStraddleCard({
  straddle,
  lotSize,
}: {
  straddle: AtmStraddle;
  lotSize: number;
}) {
  return (
    <section className="rounded-xl border border-border bg-bg-elevated p-4 shadow-[var(--shadow-border)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <Activity className="size-4 text-accent" />
          <h3 className="text-xs font-semibold tracking-wider text-fg uppercase">
            ATM Straddle & Expected Expiry Corridor
          </h3>
        </div>
        <span className="rounded bg-bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-accent">
          Implied Volatility Move: ±{straddle.impliedMovePct.toFixed(1)}%
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <p className="text-[0.6875rem] text-muted uppercase">
            Combined Straddle LTP
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-fg">
            ₹{straddle.straddlePrice.toFixed(2)}
          </p>
          <p className="text-[0.625rem] text-subtle">
            ₹{fmtInt(straddle.combinedLotCost)} / lot
          </p>
        </div>
        <div>
          <p className="text-[0.6875rem] text-muted uppercase">
            ATM Strike (CE + PE)
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-accent">
            {fmtInt(straddle.atmStrike)}
          </p>
          <p className="text-[0.625rem] text-subtle">
            CE: ₹{straddle.callLtp.toFixed(1)} | PE: ₹
            {straddle.putLtp.toFixed(1)}
          </p>
        </div>
        <div>
          <p className="text-[0.6875rem] text-muted uppercase">
            Lower Expiry Break
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-call">
            {fmtSpot(straddle.lowerBreak)}
          </p>
          <p className="text-[0.625rem] text-subtle">
            Writers breakeven floor
          </p>
        </div>
        <div>
          <p className="text-[0.6875rem] text-muted uppercase">
            Upper Expiry Break
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-put">
            {fmtSpot(straddle.upperBreak)}
          </p>
          <p className="text-[0.625rem] text-subtle">
            Writers breakeven ceiling
          </p>
        </div>
      </div>
    </section>
  );
}

function SmartMoneyAlertsCard({
  alerts,
}: {
  alerts: SmartMoneyAlert[];
}) {
  if (alerts.length === 0) return null;
  return (
    <section className="rounded-xl border border-border bg-bg-elevated p-4 shadow-[var(--shadow-border)]">
      <div className="flex items-center gap-2 border-b border-border pb-3">
        <Radar className="size-4 text-put animate-pulse" />
        <h3 className="text-xs font-semibold tracking-wider text-fg uppercase">
          Smart Money Order Flow & Block Scanner
        </h3>
        <span className="ml-auto rounded-full bg-put/10 px-2 py-0.5 font-mono text-[0.625rem] font-bold text-put uppercase">
          {alerts.length} Live Signals
        </span>
      </div>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {alerts.map((alert) => (
          <div
            key={alert.id}
            className={cn(
              "rounded-lg border p-3 text-xs",
              alert.severity === "critical" &&
                "border-call/50 bg-call/10",
              alert.severity === "warning" &&
                "border-amber-500/40 bg-amber-500/10",
              alert.severity === "info" &&
                "border-accent/40 bg-accent/5",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-fg">
                {alert.title}
              </span>
              <span className="rounded bg-bg px-1.5 py-0.5 font-mono text-[0.625rem] font-bold text-fg shadow-sm">
                {alert.metric}
              </span>
            </div>
            <p className="mt-1.5 text-[0.6875rem] leading-relaxed text-subtle">
              {alert.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function LiveBody({
  snapshot,
  pcrHistory,
}: {
  snapshot: PcrSnapshot;
  pcrHistory: Array<{ time: string; pcr: number }>;
}) {
  const up = snapshot.change >= 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Top Stat Cards Grid */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Chain PCR"
          value={fmtPcr(snapshot.chainPcr)}
          hint={biasLabel(snapshot.bias)}
          tone={
            snapshot.bias === "bullish"
              ? "put"
              : snapshot.bias === "bearish"
                ? "call"
                : "neutral"
          }
        />
        <StatCard
          label="10-strike PCR"
          value={fmtPcr(snapshot.windowPcr)}
          hint={`${fmtOi(snapshot.windowPutOi)} PE / ${fmtOi(snapshot.windowCallOi)} CE`}
        >
          <PcrTrendSparkline history={pcrHistory} />
        </StatCard>
        <StatCard
          label="Max pain"
          value={snapshot.maxPain ? fmtInt(snapshot.maxPain) : "—"}
          hint="Strike that hurts writers most"
        />
        <StatCard
          label="Volume PCR"
          value={fmtPcr(snapshot.chainPcrVolume)}
          hint={
            snapshot.chainPcrVolume == null
              ? "No trades this session"
              : "Put vol / call vol"
          }
        />
      </section>

      {/* Real-Time Price Movement Predictor (OI Change + Volume + PCR) */}
      <RealtimePricePredictor snapshot={snapshot} />

      {/* Real-Time Intraday Trade Setup & Execution Terminal */}
      <IntradaySignalTerminal snapshot={snapshot} />

      {/* Intraday Multi-Factor Confluence & Trap Radar */}
      <IntradayConfluenceRadar snapshot={snapshot} />

      {/* ATM Straddle & Expected Expiry Corridor */}
      <AtmStraddleCard
        straddle={snapshot.straddle}
        lotSize={snapshot.lotSize}
      />

      {/* Smart Money Order Flow & Block Scanner */}
      <SmartMoneyAlertsCard alerts={snapshot.smartMoneyAlerts} />

      {/* Institutional Order Flow & Price Target Forecast */}
      <InstitutionalForecastCard snapshot={snapshot} />

      {/* Trade Strategy Recommendation & Execution Matrix */}
      <TradeStrategyMatrix snapshot={snapshot} />

      {/* Open-Interest Split Meter */}
      <section className="grid gap-3 rounded-xl bg-bg-elevated p-4 shadow-[var(--shadow-border)] sm:grid-cols-2 sm:p-5">
        <PcrMeter
          value={snapshot.chainPcr}
          label="Open-interest PCR"
        />
        <div className="flex flex-col justify-between gap-4">
          <OiSplit
            callOi={snapshot.totalCallOi}
            putOi={snapshot.totalPutOi}
          />
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs tracking-widest text-subtle uppercase">
                Call OI
              </dt>
              <dd className="mt-1 font-mono tabular-nums text-call">
                {fmtOi(snapshot.totalCallOi)}
              </dd>
            </div>
            <div>
              <dt className="text-xs tracking-widest text-subtle uppercase">
                Put OI
              </dt>
              <dd className="mt-1 font-mono tabular-nums text-put">
                {fmtOi(snapshot.totalPutOi)}
              </dd>
            </div>
            <div>
              <dt className="text-xs tracking-widest text-subtle uppercase">
                Session
              </dt>
              <dd
                className={cn(
                  "mt-1 font-mono tabular-nums",
                  up ? "text-put" : "text-call",
                )}
              >
                {fmtSpot(snapshot.low)} – {fmtSpot(snapshot.high)}
              </dd>
            </div>
            <div>
              <dt className="text-xs tracking-widest text-subtle uppercase">
                Lot
              </dt>
              <dd className="mt-1 font-mono tabular-nums text-fg">
                {snapshot.lotSize}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* 10-Strike Order Flow Ladder with Buildup Flow Pills */}
      <StrikeLadder snapshot={snapshot} />
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  tone = "neutral",
  children,
}: {
  label: string;
  value: string;
  hint: string;
  tone?: "put" | "call" | "neutral";
  children?: React.ReactNode;
}) {
  return (
    <article className="flex flex-col justify-between rounded-lg bg-bg-elevated p-4 shadow-[var(--shadow-border)]">
      <div>
        <p className="text-xs font-medium tracking-widest text-muted uppercase">
          {label}
        </p>
        <p
          className={cn(
            "mt-2 font-mono text-3xl font-medium tabular-nums tracking-tight",
            tone === "put" && "text-put",
            tone === "call" && "text-call",
            tone === "neutral" && "text-fg",
          )}
        >
          {value}
        </p>
        <p className="mt-2 text-xs text-subtle">{hint}</p>
      </div>
      {children}
    </article>
  );
}

function ErrorBody({
  symbol,
  message,
  onRetry,
  onReset,
}: {
  symbol?: string;
  message: string;
  onRetry: () => void;
  onReset?: () => void;
}) {
  return (
    <section className="rounded-xl bg-bg-elevated p-6 shadow-[var(--shadow-border)]">
      <h2 className="text-lg font-medium text-fg">
        {symbol ? `${symbol} chain unavailable` : "Chain unavailable"}
      </h2>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted">
        {message}. Check if this is an active NSE F&O traded symbol, or
        try again in a moment.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 items-center rounded-md bg-fg px-4 text-sm font-medium text-bg transition-transform duration-150 ease-out active:scale-[0.96]"
        >
          Retry
        </button>
        {onReset && symbol !== "NIFTY" && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-11 items-center rounded-md bg-bg-muted px-4 text-sm font-medium text-fg shadow-[var(--shadow-border)] transition-transform duration-150 ease-out active:scale-[0.96] hover:bg-fg hover:text-bg"
          >
            Reset to NIFTY 50
          </button>
        )}
      </div>
    </section>
  );
}
