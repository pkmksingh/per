import { buildSnapshot, type RawStrike } from "./compute";
import type { PcrResult } from "./types";

const GROWW_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
  Accept: "application/json,text/plain,*/*",
  "Accept-Language": "en-IN,en;q=0.9",
  Referer: "https://groww.in/options",
  Origin: "https://groww.in",
};

export type SymbolMeta = {
  symbol: string;
  slug: string;
  isIndex: boolean;
  name: string;
  nseCode: string;
};

export const POPULAR_SYMBOLS: SymbolMeta[] = [
  { symbol: "NIFTY", slug: "nifty", isIndex: true, name: "Nifty 50", nseCode: "NIFTY" },
  { symbol: "BANKNIFTY", slug: "nifty-bank", isIndex: true, name: "Bank Nifty", nseCode: "BANKNIFTY" },
  { symbol: "FINNIFTY", slug: "nifty-financial-services", isIndex: true, name: "Fin Nifty", nseCode: "FINNIFTY" },
  { symbol: "MIDCPNIFTY", slug: "nifty-midcap-select", isIndex: true, name: "Midcap Nifty", nseCode: "MIDCPNIFTY" },
  { symbol: "RELIANCE", slug: "reliance-industries-ltd", isIndex: false, name: "Reliance", nseCode: "RELIANCE" },
  { symbol: "HDFCBANK", slug: "hdfc-bank-ltd", isIndex: false, name: "HDFC Bank", nseCode: "HDFCBANK" },
  { symbol: "ICICIBANK", slug: "icici-bank-ltd", isIndex: false, name: "ICICI Bank", nseCode: "ICICIBANK" },
  { symbol: "INFY", slug: "infosys-ltd", isIndex: false, name: "Infosys", nseCode: "INFY" },
  { symbol: "TCS", slug: "tata-consultancy-services-ltd", isIndex: false, name: "TCS", nseCode: "TCS" },
  { symbol: "SBIN", slug: "state-bank-of-india", isIndex: false, name: "SBI", nseCode: "SBIN" },
  { symbol: "TATAMOTORS", slug: "tata-motors-ltd", isIndex: false, name: "Tata Motors", nseCode: "TMPV" },
  { symbol: "BHARTIARTL", slug: "bharti-airtel-ltd", isIndex: false, name: "Bharti Airtel", nseCode: "BHARTIARTL" },
  { symbol: "ITC", slug: "itc-ltd", isIndex: false, name: "ITC", nseCode: "ITC" },
  { symbol: "LT", slug: "larsen-toubro-ltd", isIndex: false, name: "L&T", nseCode: "LT" },
  { symbol: "ADANIENT", slug: "adani-enterprises-ltd", isIndex: false, name: "Adani Enterprises", nseCode: "ADANIENT" },
];

export const SEBI_LOT_SIZES: Record<string, number> = {
  NIFTY: 65,
  BANKNIFTY: 30,
  FINNIFTY: 65,
  MIDCPNIFTY: 50,
  RELIANCE: 250,
  HDFCBANK: 550,
  ICICIBANK: 700,
  INFY: 400,
  TCS: 175,
  SBIN: 750,
  TATAMOTORS: 575,
  BHARTIARTL: 475,
  ITC: 1600,
  LT: 150,
  ADANIENT: 300,
  MARUTI: 50,
  AXISBANK: 625,
  KOTAKBANK: 400,
  BAJFINANCE: 125,
  WIPRO: 1500,
  SUNPHARMA: 350,
  HINDUNILVR: 300,
};

export function resolveLotSize(symbol: string, rawLotSize?: number): number {
  const clean = symbol.toUpperCase().trim();
  const known = SEBI_LOT_SIZES[clean];
  if (rawLotSize && rawLotSize > 0) {
    if (rawLotSize === 65 && known && known !== 65) {
      return known;
    }
    return rawLotSize;
  }
  return known ?? 65;
}

const STATIC_MAP = new Map<string, SymbolMeta>(
  POPULAR_SYMBOLS.map((s) => [s.symbol, s]),
);

const symbolCache = new Map<string, SymbolMeta>();

export async function resolveSymbol(raw: string): Promise<SymbolMeta> {
  const clean = raw.trim().toUpperCase();
  if (STATIC_MAP.has(clean)) return STATIC_MAP.get(clean)!;
  if (symbolCache.has(clean)) return symbolCache.get(clean)!;

  try {
    const searchUrl = `https://groww.in/v1/api/search/v1/entity?app=false&entity_type=stocks&page=0&q=${encodeURIComponent(clean)}&size=5`;
    const data = await getJson<{
      content?: Array<{
        search_id?: string;
        nse_scrip_code?: string;
        company_short_name?: string;
      }>;
    }>(searchUrl, GROWW_HEADERS);

    const match =
      data?.content?.find((c) => c.nse_scrip_code === clean) ||
      data?.content?.find((c) => c.search_id?.toUpperCase().includes(clean)) ||
      data?.content?.[0];

    if (!match?.search_id) {
      throw new Error(`Symbol ${clean} not found`);
    }

    const resolved: SymbolMeta = {
      symbol: clean,
      slug: match.search_id,
      isIndex: false,
      name: match.company_short_name || clean,
      nseCode: match.nse_scrip_code || clean,
    };
    symbolCache.set(clean, resolved);
    return resolved;
  } catch {
    const fallback: SymbolMeta = {
      symbol: clean,
      slug: clean.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      isIndex: false,
      name: clean,
      nseCode: clean,
    };
    return fallback;
  }
}

type GrowwLeg = {
  strikePrice?: number;
  ltp?: number;
  dayChange?: number;
  dayChangePerc?: number;
  openInterest?: number;
  prevOpenInterest?: number;
  volume?: number;
  lastTradeTime?: number;
};

type GrowwChain = {
  optionChain?: {
    optionChains?: Array<{
      strikePrice?: number;
      callOption?: GrowwLeg;
      putOption?: GrowwLeg;
    }>;
    expiryDetailsDto?: {
      expiryDates?: string[];
      currentExpiry?: string;
      expiryLotSize?: number;
    };
  };
};

type SpotResponse = {
  value?: number;
  ltp?: number;
  close?: number;
  open?: number;
  high?: number;
  low?: number;
  dayChange?: number;
  dayChangePerc?: number;
  tsInMillis?: number;
};

const CACHE_MS = 2_000;
const cacheMap = new Map<string, { at: number; result: PcrResult }>();

function epochToMs(n: number | undefined): number | null {
  if (!n || !Number.isFinite(n)) return null;
  return n > 1e12 ? n : n * 1000;
}

function latestTime(...values: Array<number | null | undefined>): number {
  const times = values.filter((v): v is number => typeof v === "number" && v > 0);
  return times.length > 0 ? Math.max(...times) : Date.now();
}

async function getJson<T>(url: string, headers: Record<string, string>): Promise<T> {
  const res = await fetch(url, {
    headers: {
      ...headers,
      "Cache-Control": "no-cache",
      Pragma: "no-cache",
    },
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) {
    throw new Error(`Upstream ${res.status} for ${new URL(url).hostname}`);
  }
  return (await res.json()) as T;
}

function parseChain(data: GrowwChain): {
  rows: RawStrike[];
  expiry: string;
  expiryDates: string[];
  lotSize: number;
  lastTradeMs: number | null;
} {
  const oc = data.optionChain;
  const list = oc?.optionChains ?? [];
  const rows: RawStrike[] = [];
  let lastTrade = 0;
  for (const item of list) {
    const strikePaise = item.strikePrice ?? item.callOption?.strikePrice ?? item.putOption?.strikePrice;
    if (!strikePaise) continue;
    const strike = strikePaise / 100;
    rows.push({
      strike,
      call: item.callOption
        ? {
            ltp: item.callOption.ltp,
            dayChange: item.callOption.dayChange,
            dayChangePerc: item.callOption.dayChangePerc,
            openInterest: item.callOption.openInterest,
            prevOpenInterest: item.callOption.prevOpenInterest,
            volume: item.callOption.volume,
          }
        : null,
      put: item.putOption
        ? {
            ltp: item.putOption.ltp,
            dayChange: item.putOption.dayChange,
            dayChangePerc: item.putOption.dayChangePerc,
            openInterest: item.putOption.openInterest,
            prevOpenInterest: item.putOption.prevOpenInterest,
            volume: item.putOption.volume,
          }
        : null,
    });
    lastTrade = Math.max(
      lastTrade,
      item.callOption?.lastTradeTime ?? 0,
      item.putOption?.lastTradeTime ?? 0,
    );
  }
  if (rows.length === 0) throw new Error("Option chain returned no strikes");
  return {
    rows,
    expiry: oc?.expiryDetailsDto?.currentExpiry ?? "",
    expiryDates: oc?.expiryDetailsDto?.expiryDates ?? [],
    lotSize: oc?.expiryDetailsDto?.expiryLotSize ?? 65,
    lastTradeMs: epochToMs(lastTrade || undefined),
  };
}

async function fetchGrowwPage(slug: string, expiry?: string): Promise<{
  rows: RawStrike[];
  expiry: string;
  expiryDates: string[];
  lotSize: number;
  spotJson: SpotResponse | null;
  companyName?: string;
  lastTradeMs: number | null;
} | null> {
  try {
    const url = `https://groww.in/options/${slug}${expiry ? `?expiry=${encodeURIComponent(expiry)}` : ""}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-IN,en;q=0.9",
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) return null;
    const data = JSON.parse(m[1]);
    const pageProps = data.props?.pageProps?.data;
    const oc = pageProps?.optionChain;
    if (!oc) return null;

    const agg = oc.aggregatedDetails || {};
    const contracts = Object.values(oc.optionContracts || {}) as Array<{
      strikePrice?: number;
      ce?: {
        marketLot?: number;
        liveData?: {
          close?: number;
          ltp?: number;
          dayChange?: number;
          dayChangePerc?: number;
          oi?: number;
          prevOI?: number;
          volume?: number;
          lastTradeTime?: number;
        };
      };
      pe?: {
        marketLot?: number;
        liveData?: {
          close?: number;
          ltp?: number;
          dayChange?: number;
          dayChangePerc?: number;
          oi?: number;
          prevOI?: number;
          volume?: number;
          lastTradeTime?: number;
        };
      };
    }>;

    if (!contracts.length) return null;

    const rows: RawStrike[] = [];
    let lastTrade = 0;
    for (const c of contracts) {
      if (!c.strikePrice) continue;
      const strike = c.strikePrice / 100;
      rows.push({
        strike,
        call: c.ce
          ? {
              ltp: c.ce.liveData?.ltp,
              dayChange: c.ce.liveData?.dayChange,
              dayChangePerc: c.ce.liveData?.dayChangePerc,
              openInterest: c.ce.liveData?.oi,
              prevOpenInterest: c.ce.liveData?.prevOI,
              volume: c.ce.liveData?.volume,
            }
          : null,
        put: c.pe
          ? {
              ltp: c.pe.liveData?.ltp,
              dayChange: c.pe.liveData?.dayChange,
              dayChangePerc: c.pe.liveData?.dayChangePerc,
              openInterest: c.pe.liveData?.oi,
              prevOpenInterest: c.pe.liveData?.prevOI,
              volume: c.pe.liveData?.volume,
            }
          : null,
      });
      lastTrade = Math.max(
        lastTrade,
        c.ce?.liveData?.lastTradeTime ?? 0,
        c.pe?.liveData?.lastTradeTime ?? 0,
      );
    }

    if (!rows.length) return null;

    const company = pageProps?.company || {};
    const live = company.liveData || {};
    const spotJson: SpotResponse = {
      ltp: live.ltp ?? live.close,
      close: live.close,
      open: live.open,
      high: live.high,
      low: live.low,
      dayChange: live.dayChange,
      dayChangePerc: live.dayChangePerc,
      tsInMillis: live.tsInMillis,
    };

    return {
      rows,
      expiry: agg.currentExpiry || expiry || "",
      expiryDates: agg.expiryDates || [],
      lotSize: agg.lotSize || 65,
      spotJson: spotJson.ltp != null ? spotJson : null,
      companyName: company.companyName,
      lastTradeMs: epochToMs(lastTrade || undefined),
    };
  } catch {
    return null;
  }
}

export async function fetchPcrSnapshot(
  rawSymbol = "NIFTY",
  expiry?: string,
  bypassCache = false,
): Promise<PcrResult> {
  const symMeta = await resolveSymbol(rawSymbol);
  const cacheKey = `${symMeta.symbol}:${expiry || "default"}`;
  const cached = cacheMap.get(cacheKey);
  const now = Date.now();
  if (!bypassCache && cached && now - cached.at < CACHE_MS) return cached.result;

  const spotUrl = symMeta.isIndex
    ? `https://groww.in/v1/api/stocks_data/v1/accord_points/exchange/NSE/segment/CASH/latest_indices_ohlc/${symMeta.symbol}`
    : `https://groww.in/v1/api/stocks_data/v1/tr_live_prices/exchange/NSE/segment/CASH/${symMeta.nseCode}/latest`;

  try {
    // 1. First attempt to fetch the rich page option chain which reliably filters by expiry date
    const pageResult = await fetchGrowwPage(symMeta.slug, expiry);

    let rows: RawStrike[];
    let activeExpiry: string;
    let expiryDates: string[];
    let lotSize: number;
    let spotJson: SpotResponse | null = null;
    let dataAt: number;

    if (pageResult && pageResult.rows.length > 0) {
      rows = pageResult.rows;
      activeExpiry = pageResult.expiry;
      expiryDates = pageResult.expiryDates;
      lotSize = pageResult.lotSize;
      spotJson = pageResult.spotJson;

      // If page didn't include spot, or is missing OHLC high/low, fetch direct spot OHLC
      if (!spotJson || spotJson.ltp == null || spotJson.high == null || spotJson.low == null) {
        try {
          const directSpot = await getJson<SpotResponse>(spotUrl, GROWW_HEADERS);
          spotJson = {
            ...spotJson,
            ...directSpot,
            ltp: directSpot.value ?? directSpot.ltp ?? spotJson?.ltp,
          };
        } catch {
          // spotJson remains as is
        }
      }
      dataAt = latestTime(pageResult.lastTradeMs, epochToMs(spotJson?.tsInMillis));
    } else {
      // 2. Fallback to direct API endpoints
      const chainUrl = expiry
        ? `https://groww.in/v1/api/option_chain_service/v1/option_chain/${symMeta.slug}?expiry=${encodeURIComponent(expiry)}`
        : `https://groww.in/v1/api/option_chain_service/v1/option_chain/${symMeta.slug}`;

      const [chainRes, spotRes] = await Promise.allSettled([
        getJson<GrowwChain>(chainUrl, GROWW_HEADERS),
        getJson<SpotResponse>(spotUrl, GROWW_HEADERS),
      ]);

      if (chainRes.status === "rejected") {
        throw chainRes.reason instanceof Error
          ? chainRes.reason
          : new Error(String(chainRes.reason));
      }

      const parsed = parseChain(chainRes.value);
      rows = parsed.rows;
      activeExpiry = parsed.expiry;
      expiryDates = parsed.expiryDates;
      lotSize = parsed.lotSize;
      spotJson = spotRes.status === "fulfilled" ? spotRes.value : null;
      dataAt = latestTime(parsed.lastTradeMs, epochToMs(spotJson?.tsInMillis));
    }

    const spot =
      Number(spotJson?.value ?? spotJson?.ltp ?? spotJson?.close) ||
      rows.reduce((s, r) => s + r.strike, 0) / rows.length;

    const prevClose = spotJson?.close != null ? Number(spotJson.close) : null;
    let change = Number(spotJson?.dayChange ?? 0);
    let changePct = Number(spotJson?.dayChangePerc ?? 0);
    if ((change === 0 || !Number.isFinite(change)) && prevClose && prevClose > 0) {
      change = Math.round((spot - prevClose) * 100) / 100;
      changePct = Math.round(((spot - prevClose) / prevClose) * 10000) / 100;
    } else if (change !== 0 && (!changePct || !Number.isFinite(changePct)) && prevClose && prevClose > 0) {
      changePct = Math.round((change / prevClose) * 10000) / 100;
    }

    const open = Number(spotJson?.open ?? spot);
    let high = Number(spotJson?.high ?? spot);
    let low = Number(spotJson?.low ?? spot);
    if (high < spot) high = spot;
    if (low > spot) low = spot;
    if (high < low) {
      const temp = high;
      high = low;
      low = temp;
    }

    const resolvedLotSize = resolveLotSize(symMeta.symbol, lotSize);

    const snapshot = buildSnapshot({
      symbol: symMeta.symbol,
      companyName: symMeta.name,
      spot,
      change,
      changePct,
      open,
      high,
      low,
      prevClose,
      expiry: activeExpiry || expiry || "",
      expiryDates,
      lotSize: resolvedLotSize,
      fetchedAt: now,
      dataAt,
      rows,
    });

    const result: PcrResult = { ok: true, snapshot };
    cacheMap.set(cacheKey, { at: now, result });
    return result;
  } catch (err) {
    if (cached && cached.result.ok) {
      return cached.result;
    }
    const message =
      err instanceof Error
        ? err.message
        : `Could not load ${symMeta.symbol} option chain`;
    const result: PcrResult = { ok: false, error: message, fetchedAt: now };
    cacheMap.set(cacheKey, { at: now, result });
    return result;
  }
}
