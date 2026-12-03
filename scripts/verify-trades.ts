// Kontrola uložených obchodů v lokální databázi - POUZE ČTE, nic nezapisuje.
//
// Pro každý obchod znovu spočítá risk, PnL, R:R, výsledek a délku přes
// src/lib/calculations.ts (stejný kód, jaký používá aplikace při ukládání)
// a porovná je s hodnotami uloženými v databázi. Navíc upozorní na
// nekonzistence, které výpočty neovlivňují, ale zkreslují statistiky.
//
// Spuštění:  npm run verify:data

import { PrismaClient } from "@prisma/client";
import { computeTrade } from "../src/lib/calculations";
import { calcRsiZone } from "../src/lib/rsi";
import type { Direction } from "../src/types/trade";

const prisma = new PrismaClient();
const EPS = 0.005; // tolerance pro zaokrouhlení (půl centu / půl tisíciny R)

type Num = number | null | undefined;
const same = (a: Num, b: Num) =>
  (a === null || a === undefined) && (b === null || b === undefined)
    ? true
    : a !== null && a !== undefined && b !== null && b !== undefined && Math.abs(a - b) <= EPS;

async function main() {
  const accounts = await prisma.account.findMany();
  const trades = await prisma.trade.findMany({
    include: { confluences: true },
    orderBy: [{ date: "asc" }, { time: "asc" }],
  });

  const errors: string[] = [];
  const warnings: string[] = [];

  for (const t of trades) {
    const account = accounts.find((a) => a.id === t.accountId);
    const label = `${t.date.toISOString().slice(0, 10)} ${t.time} ${t.instrument} ${t.direction}`;
    if (!account) {
      errors.push(`${label}: obchod patří neexistujícímu účtu`);
      continue;
    }

    const calc = computeTrade({
      instrument: t.instrument,
      direction: t.direction as Direction,
      entryPrice: t.entryPrice,
      stopLoss: t.stopLoss,
      takeProfit: t.takeProfit,
      exitPrice: t.exitPrice,
      positionSize: t.positionSize,
      fees: t.fees,
      mfe: t.mfe,
      mae: t.mae,
      time: t.time,
      exitTime: t.exitTime,
      breakevenThresholdR: account.breakevenThreshold,
    });

    const checks: [string, Num, Num][] = [
      ["risk $", t.riskDollar, calc.riskDollar],
      ["potenciální zisk $", t.potentialProfitDollar, calc.potentialProfitDollar],
      ["potenciální R:R", t.potentialRR, calc.potentialRR],
      ["realizovaný PnL", t.realizedPnl, calc.realizedPnl],
      ["čistý PnL", t.netPnl, calc.netPnl],
      ["realizované R", t.realizedRR, calc.realizedRR],
      ["ideální R", t.idealRR, calc.idealRR],
      ["délka (min)", t.durationMinutes, calc.durationMinutes],
    ];
    for (const [name, stored, expected] of checks) {
      if (!same(stored, expected)) errors.push(`${label}: ${name} je ${stored}, má být ${expected}`);
    }
    if ((t.result ?? null) !== calc.result) {
      errors.push(`${label}: výsledek je ${t.result}, má být ${calc.result}`);
    }

    // RSI zóna se má vždy shodovat s hodnotou
    if ((t.rsi15mZone ?? null) !== calcRsiZone(t.rsi15mValue)) {
      warnings.push(`${label}: RSI 15M zóna ${t.rsi15mZone} neodpovídá hodnotě ${t.rsi15mValue}`);
    }
    if ((t.rsi5mZone ?? null) !== calcRsiZone(t.rsi5mValue)) {
      warnings.push(`${label}: RSI 5M zóna ${t.rsi5mZone} neodpovídá hodnotě ${t.rsi5mValue}`);
    }

    // Konfluence "RSI Cross" zaškrtnutá, ale chybí detailní RSI data (nebo naopak)
    const keys = new Set(t.confluences.map((c) => c.confluenceKey));
    if (keys.has("RSI_15M") !== t.rsi15mCrossed) {
      warnings.push(
        `${label}: konfluence "RSI Cross 15M" ${keys.has("RSI_15M") ? "zaškrtnuta" : "nezaškrtnuta"}, ` +
          `detail RSI 15M ${t.rsi15mCrossed ? "vyplněn" : "nevyplněn"}`
      );
    }
    if (keys.has("RSI_5M") !== t.rsi5mCrossed) {
      warnings.push(
        `${label}: konfluence "RSI Cross 5M" ${keys.has("RSI_5M") ? "zaškrtnuta" : "nezaškrtnuta"}, ` +
          `detail RSI 5M ${t.rsi5mCrossed ? "vyplněn" : "nevyplněn"}`
      );
    }
  }

  // Účty bez počátečního zůstatku -> procentní metriky nejdou spočítat
  for (const a of accounts) {
    if (a.startingBalance <= 0) {
      warnings.push(`Účet "${a.name}": počáteční zůstatek je ${a.startingBalance} - procentní metriky se nezobrazí`);
    }
  }

  console.log(`Zkontrolováno obchodů: ${trades.length} (účtů: ${accounts.length})`);
  console.log(`Chyby ve výpočtech: ${errors.length}`);
  for (const e of errors) console.log(`  ✗ ${e}`);
  console.log(`Upozornění: ${warnings.length}`);
  for (const w of warnings) console.log(`  ! ${w}`);
  if (!errors.length) console.log("✓ Všechny uložené výpočty odpovídají.");

  process.exitCode = errors.length ? 1 : 0;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
