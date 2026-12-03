// Otisk obchodu pro rozpoznání duplicit při importu. Dva obchody se stejným
// účtem, dnem, časem vstupu, instrumentem, směrem, vstupní cenou a velikostí
// pozice považujeme za tentýž obchod (typicky opakovaný import stejného CSV).

export interface TradeKeyInput {
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  instrument: string;
  direction: string;
  entryPrice: number;
  positionSize: number;
}

export function tradeKey(t: TradeKeyInput): string {
  const time = t.time.trim().padStart(5, "0");
  return [t.date, time, t.instrument.trim().toUpperCase(), t.direction.toUpperCase(), Number(t.entryPrice), Number(t.positionSize)].join("|");
}
