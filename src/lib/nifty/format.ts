const IST = "Asia/Kolkata";

const numIn = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const numIn0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const numIn2 = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function fmtSpot(n: number): string {
  return numIn2.format(n);
}

export function fmtInt(n: number): string {
  return numIn0.format(Math.round(n));
}

export function fmtOi(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 100_000) return `${numIn.format(n / 100_000)}L`;
  if (abs >= 1_000) return `${numIn.format(n / 1_000)}K`;
  return numIn0.format(n);
}

export function fmtOiChg(n: number): string {
  if (!n) return "—";
  return `${n > 0 ? "+" : "−"}${fmtOi(Math.abs(n))}`;
}

export function fmtPcr(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toFixed(2);
}

export function fmtSigned(n: number, digits = 2): string {
  const abs = Math.abs(n).toFixed(digits);
  if (n > 0) return `+${abs}`;
  if (n < 0) return `−${abs}`;
  return Number(0).toFixed(digits);
}

export function fmtExpiry(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
  }).format(dt);
}

export function fmtIstTime(ms: number): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: IST,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(ms));
}

export function fmtVsSpot(strike: number, spot: number): string {
  const d = strike - spot;
  const pts = Math.abs(d);
  if (pts < 0.5) return "At the money";
  if (d > 0) return `${fmtInt(pts)} pts above spot`;
  return `${fmtInt(pts)} pts below spot`;
}

export function biasCopy(bias: "bullish" | "bearish" | "neutral"): string {
  if (bias === "bullish") return "Puts outweigh calls — bullish lean.";
  if (bias === "bearish") return "Calls outweigh puts — bearish lean.";
  return "Puts and calls are roughly in balance.";
}

export function biasLabel(bias: "bullish" | "bearish" | "neutral"): string {
  if (bias === "bullish") return "Bullish lean";
  if (bias === "bearish") return "Bearish lean";
  return "Balanced";
}

export function fmtScore(score: number): string {
  if (score > 0) return `+${score}`;
  return `${score}`;
}

export function stanceTone(stance: string): "put" | "call" | "neutral" {
  if (stance.includes("Bullish")) return "put";
  if (stance.includes("Bearish")) return "call";
  return "neutral";
}


