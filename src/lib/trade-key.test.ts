import { describe, expect, it } from "vitest";
import { tradeKey } from "@/lib/trade-key";

const base = { date: "2026-10-19", time: "08:15", instrument: "MES", direction: "SHORT", entryPrice: 7762.5, positionSize: 23 };

describe("otisk obchodu pro import", () => {
  it("stejný obchod = stejný otisk bez ohledu na zápis", () => {
    expect(tradeKey({ ...base, instrument: " mes ", direction: "short", time: "8:15" })).toBe(tradeKey(base));
    expect(tradeKey({ ...base, entryPrice: Number("7762.50") })).toBe(tradeKey(base));
  });

  it("jiný čas, cena, směr nebo velikost = jiný obchod", () => {
    expect(tradeKey({ ...base, time: "08:16" })).not.toBe(tradeKey(base));
    expect(tradeKey({ ...base, entryPrice: 7762.75 })).not.toBe(tradeKey(base));
    expect(tradeKey({ ...base, direction: "LONG" })).not.toBe(tradeKey(base));
    expect(tradeKey({ ...base, positionSize: 22 })).not.toBe(tradeKey(base));
  });
});
