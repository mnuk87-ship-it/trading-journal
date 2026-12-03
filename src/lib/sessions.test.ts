import { describe, expect, it } from "vitest";
import { suggestSession, zonedTimeToUtc } from "@/lib/sessions";

describe("převod místního času na UTC", () => {
  it("Praha v létě (UTC+2) a v zimě (UTC+1)", () => {
    expect(new Date(zonedTimeToUtc("2026-07-01", "15:30", "Europe/Prague")).toISOString()).toBe("2026-07-01T13:30:00.000Z");
    expect(new Date(zonedTimeToUtc("2026-12-01", "15:30", "Europe/Prague")).toISOString()).toBe("2026-12-01T14:30:00.000Z");
  });
});

describe("návrh session (čas v Praze)", () => {
  it.each([
    // [datum, čas vstupu, očekávaná session]
    ["2026-12-01", "02:00", "Asia"],
    ["2026-12-01", "06:59", "Asia"], // 05:59 v Londýně
    ["2026-12-01", "07:00", "London"], // 06:00 v Londýně
    ["2026-12-01", "10:10", "London"],
    ["2026-12-01", "15:29", "London"], // 09:29 v New Yorku
    ["2026-12-01", "15:30", "New York"], // otevření US akcií
    ["2026-12-01", "21:59", "New York"],
    ["2026-12-01", "22:00", "Other"], // 16:00 v New Yorku
    ["2026-12-01", "23:59", "Other"],
    ["2026-12-02", "00:30", "Other"], // 23:30 v Londýně
    ["2026-12-02", "01:00", "Asia"], // půlnoc v Londýně
  ])("%s %s -> %s", (date, time, expected) => {
    expect(suggestSession(date, time)).toBe(expected);
  });

  it("v létě se hranice v Praze posunou spolu s burzami", () => {
    expect(suggestSession("2026-07-01", "15:29")).toBe("London");
    expect(suggestSession("2026-07-01", "15:30")).toBe("New York");
    expect(suggestSession("2026-07-01", "22:00")).toBe("Other");
  });

  it("v týdnu, kdy má Evropa už zimní čas a USA ještě letní, otevírá New York v 14:30", () => {
    // 26. 10. 2026: Evropa už má zimní čas (od 25. 10.), USA ještě letní (do 1. 11.)
    // -> New York otevírá ve 14:30 pražského času. Od 2. 11. zase v 15:30.
    expect(suggestSession("2026-10-26", "14:29")).toBe("London");
    expect(suggestSession("2026-10-26", "14:30")).toBe("New York");
    expect(suggestSession("2026-11-02", "15:30")).toBe("New York");
  });

  it("funguje i pro jiné časové pásmo účtu", () => {
    expect(suggestSession("2026-12-01", "09:30", "America/New_York")).toBe("New York");
  });

  it("neplatný vstup vrací null", () => {
    expect(suggestSession("", "10:00")).toBeNull();
    expect(suggestSession("2026-12-01", "")).toBeNull();
    expect(suggestSession("2026-12-01", "10:00", "Neexistuje/Pasmo")).toBeNull();
  });
});
