import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateDte,
  calculatePivots,
  classifyBuildup,
  computeInstitutionalAnalysis,
  detectStrikeStep,
  estimateDelta,
  maxPainStrike,
  normalCdf,
  pickWindow,
  sessionState,
  type RawStrike,
} from "./compute";
import { resolveLotSize, SEBI_LOT_SIZES } from "./fetch.server";

test("calculateDte correctly computes 0-DTE, future expiries, and expired dates in IST", () => {
  // Mock 'now' to 2026-10-27 at 10:00 AM IST (04:30 UTC)
  const nowOct27Morning = new Date("2026-10-27T04:30:00Z").getTime();
  const dte0 = calculateDte("2026-10-27", nowOct27Morning);
  assert.equal(dte0.dteDays, 0, "DTE on expiry day should be 0");
  assert.equal(dte0.isExpiryDay, true, "Should be flagged as expiry day during market hours");
  assert.equal(dte0.isExpired, false, "Should not be marked expired before 15:30 IST");

  // Mock 'now' to 2026-10-27 at 16:00 IST (10:30 UTC - after market close)
  const nowOct27Evening = new Date("2026-10-27T10:30:00Z").getTime();
  const dtePostClose = calculateDte("2026-10-27", nowOct27Evening);
  assert.equal(dtePostClose.isExpiryDay, false, "Should no longer be active expiry day after 15:30 IST");
  assert.equal(dtePostClose.isExpired, true, "Should be expired after 15:30 IST");

  // Future expiry: 2026-11-03 from 2026-10-27 morning (7 days ahead)
  const dte7 = calculateDte("2026-11-03", nowOct27Morning);
  assert.equal(dte7.dteDays, 7, "Should calculate 7 days to expiry");
  assert.equal(dte7.isExpiryDay, false);
  assert.equal(dte7.isExpired, false);

  // Past expiry: 2026-10-20 from 2026-10-27
  const dtePast = calculateDte("2026-10-20", nowOct27Morning);
  assert.equal(dtePast.dteDays, 0);
  assert.equal(dtePast.isExpiryDay, false);
  assert.equal(dtePast.isExpired, true, "Past expiry must be flagged as expired");
});

test("sessionState detects live trading hours (09:15 to 15:30 IST Mon-Fri)", () => {
  // Tuesday at 10:30 IST (05:00 UTC)
  const tuesday1030 = new Date("2026-10-27T05:00:00Z").getTime();
  assert.equal(sessionState(tuesday1030, tuesday1030), "live", "Trading hours must be live");

  // Tuesday at 08:30 IST (03:00 UTC - pre-market)
  const tuesday0830 = new Date("2026-10-27T03:00:00Z").getTime();
  assert.equal(sessionState(tuesday0830, tuesday0830), "closed", "Pre-market must be closed");

  // Tuesday at 16:00 IST (10:30 UTC - post-market)
  const tuesday1600 = new Date("2026-10-27T10:30:00Z").getTime();
  assert.equal(sessionState(tuesday1600, tuesday1600), "closed", "Post-market must be closed");

  // Saturday at 11:00 IST
  const saturday = new Date("2026-10-24T05:30:00Z").getTime();
  assert.equal(sessionState(saturday, saturday), "closed", "Weekends must be closed");

  // Sunday at 14:00 IST
  const sunday = new Date("2026-10-25T08:30:00Z").getTime();
  assert.equal(sessionState(sunday, sunday), "closed", "Weekends must be closed");
});

test("classifyBuildup classifies derivative order flow correctly", () => {
  assert.equal(classifyBuildup(25, 1000), "Long Buildup");
  assert.equal(classifyBuildup(-15, 2000), "Short Buildup");
  assert.equal(classifyBuildup(30, -1500), "Short Covering");
  assert.equal(classifyBuildup(-20, -800), "Long Unwinding");
  assert.equal(classifyBuildup(10, 0), "Neutral");
});

test("detectStrikeStep detects exact strike intervals", () => {
  const niftyRows: RawStrike[] = [
    { strike: 22500, call: null, put: null },
    { strike: 22550, call: null, put: null },
    { strike: 22600, call: null, put: null },
  ];
  assert.equal(detectStrikeStep(niftyRows), 50, "Nifty step should be 50");

  const bankNiftyRows: RawStrike[] = [
    { strike: 54100, call: null, put: null },
    { strike: 54200, call: null, put: null },
    { strike: 54300, call: null, put: null },
  ];
  assert.equal(detectStrikeStep(bankNiftyRows), 100, "BankNifty step should be 100");

  const stockRows: RawStrike[] = [
    { strike: 1180, call: null, put: null },
    { strike: 1200, call: null, put: null },
    { strike: 1220, call: null, put: null },
  ];
  assert.equal(detectStrikeStep(stockRows), 20, "Stock step should be 20");
});

test("maxPainStrike calculates the strike that minimizes option writer payout", () => {
  const rows: RawStrike[] = [
    { strike: 22400, call: { openInterest: 1000 }, put: { openInterest: 5000 } },
    { strike: 22500, call: { openInterest: 3000 }, put: { openInterest: 4000 } },
    { strike: 22600, call: { openInterest: 8000 }, put: { openInterest: 8000 } },
    { strike: 22700, call: { openInterest: 6000 }, put: { openInterest: 2000 } },
    { strike: 22800, call: { openInterest: 9000 }, put: { openInterest: 1000 } },
  ];
  const maxPain = maxPainStrike(rows);
  assert.ok(maxPain != null);
  assert.equal(maxPain, 22600, "Max pain strike should minimize writer loss near 22600");
});

test("calculatePivots computes exact floor pivot levels with defensive guards", () => {
  const p = calculatePivots(22750, 22550, 22600, 22600);
  assert.equal(p.pivot, 22633.3, "Pivot should be (H+L+C)/3");
  assert.equal(p.r1, 22716.6, "R1 should be 2*P - L");
  assert.equal(p.s1, 22516.6, "S1 should be 2*P - H");

  // Guard test: High == Low (e.g. at 09:15 open)
  const guarded = calculatePivots(22600, 22600, 22600, 22600);
  assert.ok(guarded.r1 > guarded.pivot, "R1 must remain above pivot even when H == L");
  assert.ok(guarded.s1 < guarded.pivot, "S1 must remain below pivot even when H == L");
});

test("normalCdf and estimateDelta output institutional-grade Greek values", () => {
  assert.ok(Math.abs(normalCdf(0) - 0.5) < 0.001, "Normal CDF at 0 must be 0.5");
  assert.ok(normalCdf(2.0) > 0.97, "Normal CDF at 2.0 should be ~0.977");

  // Spot 22600, Strike 22600 (ATM Call): delta ~ 0.50
  const atmCallDelta = estimateDelta(22600, 22600, "CE", 3);
  assert.ok(atmCallDelta >= 0.48 && atmCallDelta <= 0.54, `ATM Call delta should be ~0.50, got ${atmCallDelta}`);

  // Spot 22600, Strike 22500 (ITM Call 2 strikes): delta > 0.60
  const itmCallDelta = estimateDelta(22600, 22500, "CE", 3);
  assert.ok(itmCallDelta > 0.60, `ITM Call delta should be > 0.60, got ${itmCallDelta}`);

  // Spot 22600, Strike 22800 (OTM Call 4 strikes): delta < 0.35
  const otmCallDelta = estimateDelta(22600, 22800, "CE", 3);
  assert.ok(otmCallDelta < 0.35, `OTM Call delta should be < 0.35, got ${otmCallDelta}`);

  // Spot 22600, Strike 22700 (ITM Put 2 strikes): magnitude > 0.60
  const itmPutDelta = estimateDelta(22600, 22700, "PE", 3);
  assert.ok(itmPutDelta > 0.60, `ITM Put delta magnitude should be > 0.60, got ${itmPutDelta}`);
});

test("computeInstitutionalAnalysis constrains walls to active trading corridor", () => {
  // Test case with deep OTM strikes (21,500 PE and 24,000 CE) alongside active strikes
  const rows: RawStrike[] = [
    { strike: 21500, call: null, put: { openInterest: 200000, prevOpenInterest: 190000 } }, // Far OTM Put with huge stale OI
    { strike: 22400, call: { openInterest: 10000 }, put: { openInterest: 60000, prevOpenInterest: 50000 } },
    { strike: 22500, call: { openInterest: 20000 }, put: { openInterest: 85000, prevOpenInterest: 60000 } },
    { strike: 22600, call: { openInterest: 50000 }, put: { openInterest: 50000 } }, // ATM
    { strike: 22700, call: { openInterest: 90000, prevOpenInterest: 70000 }, put: { openInterest: 15000 } },
    { strike: 22800, call: { openInterest: 75000 }, put: { openInterest: 8000 } },
    { strike: 24000, call: { openInterest: 300000, prevOpenInterest: 290000 }, put: null }, // Far OTM Call with huge stale OI
  ];

  const analysis = computeInstitutionalAnalysis({
    spot: 22600,
    rows,
    maxPain: 22600,
    totalCallOi: 545000,
    totalPutOi: 418000,
    chainPcr: 0.77,
    windowPcr: 0.85,
  });

  // Verify that support and resistance walls are filtered to the active corridor (NOT 21,500 or 24,000)
  assert.ok(
    analysis.supportWall.strike >= 22300,
    `Support wall must be within active corridor near spot (got ${analysis.supportWall.strike}, should be >= 22300)`,
  );
  assert.ok(
    analysis.supportWall.strike <= 22600,
    `Support wall must be at or below spot (got ${analysis.supportWall.strike})`,
  );
  assert.ok(
    analysis.resistanceWall.strike <= 23000,
    `Resistance wall must be within active corridor near spot (got ${analysis.resistanceWall.strike}, should be <= 23000)`,
  );

  // Target strike must be realistic (within active corridor, NOT 1100 pts away)
  assert.ok(
    Math.abs(analysis.priceTarget.targetStrike - 22600) <= 500,
    `Price target delta must be realistic intraday (got target ${analysis.priceTarget.targetStrike}, delta ${analysis.priceTarget.ptsDelta})`,
  );
});

test("resolveLotSize correctly resolves SEBI contract lot sizes", () => {
  assert.equal(resolveLotSize("NIFTY"), 65);
  assert.equal(resolveLotSize("BANKNIFTY"), 30);
  assert.equal(resolveLotSize("FINNIFTY"), 65);
  assert.equal(resolveLotSize("RELIANCE"), 250);
  assert.equal(resolveLotSize("HDFCBANK"), 550);
  assert.equal(resolveLotSize("INFY"), 400);
  assert.equal(resolveLotSize("TCS"), 175);
  assert.equal(resolveLotSize("SBIN"), 750);
  assert.equal(resolveLotSize("TATAMOTORS"), 575);

  // Fallback protection: If rawLotSize is 65 (default template) on RELIANCE, override with known SEBI lot size 250
  assert.equal(resolveLotSize("RELIANCE", 65), 250);
  // If actual valid lot size passed on unknown stock, accept it
  assert.equal(resolveLotSize("UNKNOWN_STOCK", 120), 120);
});
