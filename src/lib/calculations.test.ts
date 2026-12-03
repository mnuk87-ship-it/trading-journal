import { describe, expect, it } from "vitest";
import {
  calcDurationMinutes,
  calcIdealRR,
  calcRealizedPnl,
  calcRecommendedPositionSize,
  calcResult,
  calcRiskDollar,
  calcRiskPercent,
  computeTrade,
} from "@/lib/calculations";
import { getContractSpec, getPointValue } from "@/lib/contractSpecs";
import { calcRsiZone } from "@/lib/rsi";

describe("specifikace kontraktů", () => {
  it.each([
    ["NQ", 20],
    ["MNQ", 2],
    ["ES", 50],
    ["MES", 5],
    ["YM", 5],
    ["MYM", 0.5],
    ["GC", 100],
    ["CL", 1000],
  ])("%s má hodnotu bodu %d $", (symbol, pointValue) => {
    expect(getPointValue(symbol)).toBeCloseTo(pointValue, 10);
  });

  it("nerozlišuje velikost písmen a ořízne mezery", () => {
    expect(getPointValue(" mnq ")).toBe(2);
  });

  it("neznámý symbol a prázdná hodnota dostanou 1 $ za bod", () => {
    expect(getContractSpec("AAPL").pointValue).toBe(1);
    expect(getPointValue(null)).toBe(1);
    expect(getPointValue(undefined)).toBe(1);
  });
});

describe("risk v $", () => {
  it("MNQ: 33 bodů × 2 $ × 4 kontrakty = 264 $", () => {
    expect(calcRiskDollar(30247.25, 30280.25, 4, "MNQ")).toBe(264);
  });

  it("nezáleží na tom, jestli je stop nad nebo pod vstupem", () => {
    expect(calcRiskDollar(7845, 7835.5, 23, "MES")).toBe(calcRiskDollar(7835.5, 7845, 23, "MES"));
    expect(calcRiskDollar(7845, 7835.5, 23, "MES")).toBe(1092.5);
  });
});

describe("realizovaný PnL", () => {
  it("LONG v zisku je kladný", () => {
    expect(calcRealizedPnl("LONG", 7845, 7854.5, 23, "MES")).toBe(1092.5);
  });

  it("SHORT v zisku je kladný", () => {
    expect(calcRealizedPnl("SHORT", 30247.25, 30213, 4, "MNQ")).toBe(274);
  });

  it("SHORT ve ztrátě je záporný", () => {
    expect(calcRealizedPnl("SHORT", 30946, 31002.75, 3, "MNQ")).toBe(-340.5);
  });

  it("bez výstupní ceny vrací null (otevřený obchod)", () => {
    expect(calcRealizedPnl("LONG", 100, null, 1, "MNQ")).toBeNull();
    expect(calcRealizedPnl("LONG", 100, undefined, 1, "MNQ")).toBeNull();
    expect(calcRealizedPnl("LONG", 100, Number.NaN, 1, "MNQ")).toBeNull();
  });
});

describe("výsledek obchodu", () => {
  it("bez prahu je BE jen přesná nula", () => {
    expect(calcResult(0, 400)).toBe("BE");
    expect(calcResult(0.01, 400)).toBe("WIN");
    expect(calcResult(-0.01, 400)).toBe("LOSS");
  });

  it("práh 0.1R označí malé výsledky jako BE", () => {
    expect(calcResult(40, 400, 0.1)).toBe("BE");
    expect(calcResult(-40, 400, 0.1)).toBe("BE");
    expect(calcResult(41, 400, 0.1)).toBe("WIN");
  });

  it("bez PnL vrací null", () => {
    expect(calcResult(null, 400)).toBeNull();
  });
});

describe("délka obchodu", () => {
  it("počítá minuty mezi vstupem a výstupem", () => {
    expect(calcDurationMinutes("14:22", "15:22")).toBe(60);
    expect(calcDurationMinutes("07:30", "14:30")).toBe(420);
  });

  it("obchod přes půlnoc", () => {
    expect(calcDurationMinutes("23:50", "00:10")).toBe(20);
  });

  it("chybějící nebo neplatný čas vrací null", () => {
    expect(calcDurationMinutes("10:00", null)).toBeNull();
    expect(calcDurationMinutes("xx", "10:00")).toBeNull();
  });
});

describe("ideální R:R", () => {
  it("MFE / risk", () => {
    expect(calcIdealRR("LONG", 800, 400)).toBe(2);
  });

  it("bez MFE nebo s nulovým riskem vrací null", () => {
    expect(calcIdealRR("LONG", null, 400)).toBeNull();
    expect(calcIdealRR("LONG", 800, 0)).toBeNull();
  });
});

describe("computeTrade (celý obchod)", () => {
  it("SHORT MNQ ve ztrátě = −1R", () => {
    const r = computeTrade({
      instrument: "MNQ",
      direction: "SHORT",
      entryPrice: 30946,
      stopLoss: 31002.75,
      takeProfit: 30889.25,
      exitPrice: 31002.75,
      positionSize: 3,
      time: "18:45",
      exitTime: "20:20",
    });
    expect(r.riskDollar).toBe(340.5);
    expect(r.initialRiskDollar).toBe(340.5);
    expect(r.potentialProfitDollar).toBe(340.5);
    expect(r.potentialRR).toBe(1);
    expect(r.realizedPnl).toBe(-340.5);
    expect(r.netPnl).toBe(-340.5);
    expect(r.realizedRR).toBe(-1);
    expect(r.result).toBe("LOSS");
    expect(r.durationMinutes).toBe(95);
  });

  it("LONG MNQ s částečnou ztrátou", () => {
    const r = computeTrade({
      instrument: "MNQ",
      direction: "LONG",
      entryPrice: 31250.25,
      stopLoss: 31187.25,
      exitPrice: 31201,
      positionSize: 10,
    });
    expect(r.riskDollar).toBe(1260);
    expect(r.netPnl).toBe(-985);
    expect(r.realizedRR).toBeCloseTo(-0.7817, 4);
    expect(r.result).toBe("LOSS");
  });

  it("poplatky snižují čistý PnL i R", () => {
    const r = computeTrade({
      instrument: "MES",
      direction: "LONG",
      entryPrice: 7845,
      stopLoss: 7835.5,
      exitPrice: 7854.5,
      positionSize: 23,
      fees: 92.5,
    });
    expect(r.realizedPnl).toBe(1092.5);
    expect(r.netPnl).toBe(1000);
    expect(r.realizedRR).toBeCloseTo(1000 / 1092.5, 10);
  });

  it("vstup na úrovni stopu nedělí nulou", () => {
    const r = computeTrade({
      instrument: "MNQ",
      direction: "LONG",
      entryPrice: 100,
      stopLoss: 100,
      takeProfit: 110,
      exitPrice: 105,
      positionSize: 1,
    });
    expect(r.riskDollar).toBe(0);
    expect(r.potentialRR).toBeNull();
    expect(r.realizedRR).toBeNull();
  });

  it("otevřený obchod nemá PnL ani výsledek", () => {
    const r = computeTrade({
      instrument: "MNQ",
      direction: "LONG",
      entryPrice: 100,
      stopLoss: 90,
      positionSize: 1,
    });
    expect(r.netPnl).toBeNull();
    expect(r.realizedRR).toBeNull();
    expect(r.result).toBeNull();
  });
});

describe("risk % a doporučená velikost pozice", () => {
  it("risk % z účtu", () => {
    expect(calcRiskPercent(500, 50000)).toBe(1);
  });

  it("bez zůstatku účtu vrací null", () => {
    expect(calcRiskPercent(500, 0)).toBeNull();
  });

  it("doporučí maximální celý počet kontraktů pod limitem", () => {
    // 1 % z 50 000 $ = 500 $; stop 20 bodů na MNQ = 40 $ na kontrakt -> 12,5 -> 12
    const r = calcRecommendedPositionSize(50000, 1, 20000, 19980, "MNQ");
    expect(r).not.toBeNull();
    expect(r!.targetRiskDollar).toBe(500);
    expect(r!.exact).toBe(12.5);
    expect(r!.maxContracts).toBe(12);
    expect(r!.riskDollarAtMax).toBe(480);
  });

  it("bez zůstatku nebo s nulovým stopem nic nedoporučí", () => {
    expect(calcRecommendedPositionSize(0, 1, 100, 90, "MNQ")).toBeNull();
    expect(calcRecommendedPositionSize(50000, 1, 100, 100, "MNQ")).toBeNull();
  });
});

describe("RSI zóny", () => {
  it.each([
    [39.9, "<40"],
    [40, "40-45"],
    [49.99, "45-50"],
    [50, "50-55"],
    [64.9, "60-65"],
    [65, ">65"],
  ])("RSI %d -> %s", (value, zone) => {
    expect(calcRsiZone(value)).toBe(zone);
  });

  it("neplatná hodnota -> null", () => {
    expect(calcRsiZone(null)).toBeNull();
    expect(calcRsiZone(Number.NaN)).toBeNull();
  });
});
