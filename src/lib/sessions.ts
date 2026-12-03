// Návrh obchodní session podle data a času vstupu.
//
// Čas vstupu se zadává v časovém pásmu účtu (výchozí Europe/Prague). Hranice
// session se ale řídí místním časem burz, a ty přecházejí na letní čas v jiné
// dny (USA o 2-3 týdny dřív než Evropa). Proto se čas vstupu převede na
// skutečný okamžik (UTC) a hranice se porovnávají v čase Londýna a New Yorku:
//
//   Asie      00:00-06:00 londýnského času
//   Londýn    06:00 londýnského času - 09:30 newyorského času (otevření US akcií)
//   New York  09:30-16:00 newyorského času
//   Ostatní   po 16:00 newyorského času do půlnoci v Londýně
//
// Výsledek je jen NÁVRH - uživatel ho ve formuláři může změnit.

import type { Session } from "@/types/trade";

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Posun časového pásma `timeZone` vůči UTC v minutách v daném okamžiku. */
function offsetMinutes(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - utcMs) / 60000);
}

/** Převod místního data a času v `timeZone` na UTC okamžik (ms). */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): number {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const naive = Date.UTC(y, mo - 1, d, h, mi);
  // Dvě iterace stačí i v okolí změny letního času.
  let utc = naive - offsetMinutes(naive, timeZone) * 60000;
  utc = naive - offsetMinutes(utc, timeZone) * 60000;
  return utc;
}

/** Místní čas (minuty od půlnoci) daného okamžiku v `timeZone`. */
function localMinutes(utcMs: number, timeZone: string): number {
  const total = Math.floor(utcMs / 60000) + offsetMinutes(utcMs, timeZone);
  return ((total % 1440) + 1440) % 1440;
}

const NY_OPEN = minutesOf("09:30");
const NY_CLOSE = minutesOf("16:00");
const LONDON_START = minutesOf("06:00");

/**
 * Navrhne session pro obchod. Vrací null, pokud datum nebo čas chybí či jsou
 * neplatné (formulář pak session nemění).
 */
export function suggestSession(date: string, time: string, timeZone = "Europe/Prague"): Session | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{1,2}:\d{2}$/.test(time)) return null;
  let utc: number;
  try {
    utc = zonedTimeToUtc(date, time, timeZone);
  } catch {
    return null; // neznámé časové pásmo
  }
  if (Number.isNaN(utc)) return null;

  const ny = localMinutes(utc, "America/New_York");
  const london = localMinutes(utc, "Europe/London");

  if (ny >= NY_OPEN && ny < NY_CLOSE) return "New York";
  if (ny >= NY_CLOSE && london >= LONDON_START) return "Other"; // po zavření NY do půlnoci v Londýně
  if (london < LONDON_START) return "Asia";
  return "London";
}
