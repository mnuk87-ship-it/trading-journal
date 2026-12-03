import { describe, expect, it } from "vitest";
import type { TradeDTO } from "@/types/trade";
import {
  filterTrades,
  getBySession,
  getDrawdownStats,
  getEquityCurve,
  getExpectancy,
  getFrequency,
  getFullAnalytics,
  getProfitFactor,
  getStreaks,
} from "@/lib/analytics";

/** Minimální obchod pro testy - vyplní jen pole, která statistiky používají. */
function trade(over: Partial<TradeDTO>): TradeDTO {
  return {
    id: over.id ?? `t-${over.date}-${over.time}`,
    accountId: "acc",
    instrument: "MNQ",
    direction: "LONG",
    date: "2026-01-05",
    time: "10:00",
    session: "London",
    timeframe: "15m",
    entryPrice: 100,
    stopLoss: 90,
    takeProfit: null,
    exitPrice: null,
    exitTime: null,
    positionSize: 1,
    riskPercent: null,
    riskDollar: 500,
    initialRiskDollar: 500,
    potentialProfitDollar: null,
    potentialRR: null,
    realizedPnl: null,
    realizedRR: null,
    fees: 0,
    netPnl: null,
    mfe: null,
    mae: null,
    idealRR: null,
    strategyId: null,
    strategy: null,
    entryReason: null,
    marketCondition: null,
    trend: null,
    marketType: null,
    isAPlus: false,
    movedSL: false,
    tookPartial: false,
    partialPercent: null,
    numPartials: null,
    avgExitPrice: null,
    followedPlan: true,
    revengeTrade: false,
    overtraded: false,
    accordingToSetup: true,
    emotionBefore: null,
    emotionAfter: null,
    confidence: null,
    discipline: null,
    patience: null,
    stress: null,
    notesSeen: null,
    notesGood: null,
    notesBad: null,
    notesNext: null,
    result: null,
    durationMinutes: null,
    rsi15mCrossed: false,
    rsi15mDirection: null,
    rsi15mValue: null,
    rsi15mZone: null,
    rsi15mCrossTime: null,
    rsi15mCandlesToEntry: null,
    rsi5mCrossed: false,
    rsi5mDirection: null,
    rsi5mValue: null,
    rsi5mZone: null,
    rsi5mCrossTime: null,
    rsi5mCandlesToEntry: null,
    screenshots: [],
    tags: [],
    confluences: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...over,
  };
}

/** Uzavřený obchod s daným výsledkem v $ (risk 500 $ => R = pnl / 500). */
function closedTrade(date: string, pnl: number, over: Partial<TradeDTO> = {}): TradeDTO {
  return trade({
    date,
    netPnl: pnl,
    realizedPnl: pnl,
    realizedRR: pnl / 500,
    result: pnl > 0 ? "WIN" : pnl < 0 ? "LOSS" : "BE",
    ...over,
  });
}

// Modelový týden: výhra 2R, ztráta 1R, výhra 1R, BE, ztráta 1R + jeden otevřený obchod.
const WEEK: TradeDTO[] = [
  closedTrade("2026-01-05", 1000, { session: "London", durationMinutes: 60 }),
  closedTrade("2026-01-06", -500, { session: "New York", durationMinutes: 30 }),
  closedTrade("2026-01-07", 500, { session: "London", durationMinutes: 90 }),
  closedTrade("2026-01-08", 0, { session: "New York", durationMinutes: 15 }),
  closedTrade("2026-01-09", -500, { session: "London", durationMinutes: 45 }),
  trade({ date: "2026-01-09", time: "15:00", session: "New York" }), // otevřený
];

describe("souhrnné statistiky", () => {
  const a = getFullAnalytics(WEEK, 10000);

  it("otevřené obchody se do statistik nepočítají", () => {
    expect(a.totals.totalTrades).toBe(5);
  });

  it("win / loss / BE rate", () => {
    expect(a.totals.winningTrades).toBe(2);
    expect(a.totals.losingTrades).toBe(2);
    expect(a.totals.breakevenTrades).toBe(1);
    expect(a.totals.winRate).toBe(40);
    expect(a.totals.lossRate).toBe(40);
    expect(a.totals.breakevenRate).toBe(20);
  });

  it("celkový PnL a výnos", () => {
    expect(a.totals.totalPnl).toBe(500);
    expect(a.totals.totalReturnPercent).toBe(5);
  });

  it("R statistiky", () => {
    expect(a.rr.averageRR).toBeCloseTo(0.2, 10);
    expect(a.rr.medianRR).toBe(0);
    expect(a.rr.maxRR).toBe(2);
    expect(a.rr.averageWin).toBe(750);
    expect(a.rr.averageLoss).toBe(-500);
    expect(a.rr.largestWin).toBe(1000);
    expect(a.rr.largestLoss).toBe(-500);
    expect(a.rr.grossProfit).toBe(1500);
    expect(a.rr.grossLoss).toBe(1000);
    expect(a.rr.profitFactor).toBe(1.5);
    expect(a.rr.payoffRatio).toBe(1.5);
  });

  it("expectancy v $, R a % průměrného risku", () => {
    const e = getExpectancy(WEEK);
    expect(e.dollar).toBeCloseTo(100, 10); // 0,4 × 750 − 0,4 × 500
    expect(e.r).toBeCloseTo(0.2, 10);
    expect(e.percent).toBeCloseTo(20, 10); // 100 $ / 500 $ risk
  });

  it("prázdný seznam nespadne", () => {
    const empty = getFullAnalytics([], 10000);
    expect(empty.totals.totalTrades).toBe(0);
    expect(empty.totals.winRate).toBe(0);
    expect(empty.rr.profitFactor).toBe(0);
    expect(empty.drawdown.max).toBe(0);
  });
});

describe("profit factor - hraniční případy", () => {
  it("jen výhry = nekonečno", () => {
    expect(getProfitFactor([closedTrade("2026-01-05", 100)])).toBe(Infinity);
  });

  it("jen ztráty = 0", () => {
    expect(getProfitFactor([closedTrade("2026-01-05", -100)])).toBe(0);
  });
});

describe("série výher a proher", () => {
  it("BE přeruší sérii, aktuální série je ta poslední", () => {
    const s = getStreaks(WEEK);
    expect(s.maxWinStreak).toBe(1);
    expect(s.maxLossStreak).toBe(1);
    expect(s.currentWinStreak).toBe(0);
    expect(s.currentLossStreak).toBe(1);
  });

  it("počítá v chronologickém pořadí bez ohledu na pořadí vstupu", () => {
    const shuffled = [
      closedTrade("2026-01-07", -100),
      closedTrade("2026-01-05", 100),
      closedTrade("2026-01-08", -100),
      closedTrade("2026-01-06", 100),
    ];
    const s = getStreaks(shuffled);
    expect(s.maxWinStreak).toBe(2);
    expect(s.maxLossStreak).toBe(2);
    expect(s.currentLossStreak).toBe(2);
  });
});

describe("equity křivka a drawdown", () => {
  it("se zůstatkem 10 000 $", () => {
    const curve = getEquityCurve(WEEK, 10000);
    expect(curve.map((p) => p.balance)).toEqual([11000, 10500, 11000, 11000, 10500]);
    expect(curve.map((p) => p.drawdown)).toEqual([0, -500, 0, 0, -500]);
    expect(curve[1].drawdownPercent).toBeCloseTo((-500 / 11000) * 100, 10);
    expect(curve[4].pnlPercent).toBe(5);

    const dd = getDrawdownStats(WEEK, 10000);
    expect(dd.max).toBe(-500);
    expect(dd.current).toBe(-500);
    expect(dd.maxPercent).toBeCloseTo(-4.545454, 5);
    expect(dd.recoveryDays).toBe(2);
  });

  it("obchody ve stejný den se sečtou do jednoho bodu", () => {
    const curve = getEquityCurve(
      [closedTrade("2026-01-05", 300, { time: "09:00" }), closedTrade("2026-01-05", -100, { time: "11:00" })],
      1000
    );
    expect(curve).toHaveLength(1);
    expect(curve[0].pnl).toBe(200);
    expect(curve[0].tradeCount).toBe(2);
  });

  it("bez počátečního zůstatku jsou procenta prázdná, dolary zůstávají", () => {
    const a = getFullAnalytics(WEEK, 0);
    expect(a.totals.totalReturnPercent).toBeNull();
    expect(a.drawdown.maxPercent).toBeNull();
    expect(a.drawdown.currentPercent).toBeNull();
    expect(a.drawdown.max).toBe(-500);
    expect(a.equityCurve.every((p) => p.pnlPercent === null && p.drawdownPercent === null)).toBe(true);
    expect(a.byMonth.every((m) => m.returnPercent === null)).toBe(true);
    expect(a.calendar.every((d) => d.returnPercent === null)).toBe(true);
  });

  it("délka drawdownu zahrnuje den zotavení (nejdelší i průměrná)", () => {
    // 05. 1. maximum, 06. 1. ztráta, 07. 1. zpět na maximu => drawdown 2 dny
    const dd = getDrawdownStats(WEEK.slice(0, 3), 10000);
    expect(dd.longestDays).toBe(2);
    expect(dd.averageDays).toBe(2);
    expect(dd.recoveryDays).toBe(2);
  });

  it("neukončený drawdown se počítá do nejdelšího, ne do průměru", () => {
    // maximum 05. 1., pak tři ztrátové dny bez zotavení
    const dd = getDrawdownStats(
      [
        closedTrade("2026-01-05", 1000),
        closedTrade("2026-01-06", -100),
        closedTrade("2026-01-07", -100),
        closedTrade("2026-01-08", -100),
      ],
      10000
    );
    expect(dd.longestDays).toBe(3);
    expect(dd.averageDays).toBe(0);
    expect(dd.recoveryDays).toBeNull();
  });

  it("nejdelší vybere delší ze dvou drawdownů", () => {
    // DD1: 06.–07. (2 dny), DD2: 09.–12. (4 dny, zotaveno 12. 1.)
    const dd = getDrawdownStats(
      [
        closedTrade("2026-01-05", 100),
        closedTrade("2026-01-06", -50),
        closedTrade("2026-01-07", 50),
        closedTrade("2026-01-08", 100),
        closedTrade("2026-01-09", -50),
        closedTrade("2026-01-10", -50),
        closedTrade("2026-01-11", 50),
        closedTrade("2026-01-12", 100),
      ],
      10000
    );
    expect(dd.longestDays).toBe(4);
    expect(dd.averageDays).toBe(3);
  });
});

describe("frekvence a skupiny", () => {
  it("obchody za den počítá z kalendářního rozpětí", () => {
    const f = getFrequency(WEEK);
    expect(f.perDay).toBe(1); // 5 obchodů za 5 dní
    expect(f.perWeek).toBe(7);
  });

  it("rozpad podle session", () => {
    const bySession = Object.fromEntries(getBySession(WEEK).map((s) => [s.key, s]));
    expect(bySession["London"].trades).toBe(3);
    expect(bySession["London"].pnl).toBe(1000);
    expect(bySession["London"].winRate).toBeCloseTo(66.667, 2);
    expect(bySession["New York"].pnl).toBe(-500);
    expect(bySession["Asia"].trades).toBe(0);
  });
});

describe("filtrování obchodů", () => {
  it("podle data (včetně krajních dnů)", () => {
    expect(filterTrades(WEEK, { from: "2026-01-06", to: "2026-01-08" })).toHaveLength(3);
  });

  it("podle výsledku a session", () => {
    expect(filterTrades(WEEK, { result: ["WIN"] })).toHaveLength(2);
    expect(filterTrades(WEEK, { session: ["New York"] })).toHaveLength(3);
  });

  it("fulltext v poznámkách nerozlišuje velikost písmen", () => {
    const list = [closedTrade("2026-01-05", 100, { notesGood: "Čistý Liquidity Sweep" }), closedTrade("2026-01-06", 100)];
    expect(filterTrades(list, { search: "liquidity" })).toHaveLength(1);
  });
});
