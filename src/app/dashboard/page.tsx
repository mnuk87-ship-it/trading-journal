"use client";

import { useAccount } from "@/contexts/AccountContext";
import { useAnalytics } from "@/hooks/useAnalytics";
import { KpiCard, KpiGrid } from "@/components/ui/KpiCard";
import { Card } from "@/components/ui/Card";
import { EquityCurveChart } from "@/components/charts/EquityCurveChart";
import { formatPlainCurrency, formatPercent, formatRR, formatNumber } from "@/lib/format";

export default function DashboardPage() {
  const { accountId } = useAccount();
  const { data, loading, error } = useAnalytics(accountId, {});

  if (!accountId || loading) return <div className="text-muted text-sm">Načítám...</div>;
  if (error || !data) return <div className="text-red text-sm">{error ?? "Chyba při načítání dat"}</div>;

  const { analytics } = data;
  const currency = data.account.currency;

  // "Best 15M RSI Zone" - zóna s nejvyšším win rate mezi zónami, které mají
  // dostatečný vzorek (minSampleSize). Pokud žádná zóna nemá dost dat,
  // nevyvozujeme závěr - zobrazí se "Málo dat" (viz požadavek #10).
  const eligibleZones = analytics.rsi.timeframe15m.zones.filter((z) => !z.insufficientData && z.trades > 0);
  const bestRsiZone = eligibleZones.length
    ? eligibleZones.reduce((best, z) => (z.winRate > best.winRate ? z : best), eligibleZones[0])
    : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Přehled</h1>
        <p className="text-sm text-muted">Přehled výkonnosti účtu {data.account.name}</p>
      </div>

      <section className="space-y-2">
        <h2 className="text-xs uppercase tracking-wide text-muted font-semibold">Účet</h2>
        <KpiGrid>
          <KpiCard label="Počáteční zůstatek" value={formatPlainCurrency(data.account.startingBalance, currency)} />
          <KpiCard
            label="Aktuální zůstatek"
            value={formatPlainCurrency(data.account.currentBalance, currency)}
            variant={data.account.currentBalance >= data.account.startingBalance ? "green" : "red"}
          />
          <KpiCard
            label="Celkový PnL"
            value={formatPlainCurrency(analytics.totals.totalPnl, currency)}
            variant={analytics.totals.totalPnl >= 0 ? "green" : "red"}
          />
          <KpiCard
            label="Celkový výnos %"
            value={formatPercent(analytics.totals.totalReturnPercent)}
            variant={analytics.totals.totalReturnPercent === null ? "default" : analytics.totals.totalReturnPercent >= 0 ? "green" : "red"}
          />
          <KpiCard label="Aktuální drawdown" value={formatPlainCurrency(analytics.drawdown.current, currency)} variant="red" />
          <KpiCard label="Max. drawdown" value={formatPlainCurrency(analytics.drawdown.max, currency)} variant="red" />
        </KpiGrid>
      </section>

      <section className="space-y-2">
        <h2 className="text-xs uppercase tracking-wide text-muted font-semibold">Výkonnost</h2>
        <KpiGrid>
          <KpiCard label="Úspěšnost" value={formatPercent(analytics.totals.winRate)} variant="green" />
          <KpiCard label="Podíl ztrát" value={formatPercent(analytics.totals.lossRate)} variant="red" />
          <KpiCard label="Podíl BE" value={formatPercent(analytics.totals.breakevenRate)} />
          <KpiCard label="Počet obchodů" value={String(analytics.totals.totalTrades)} />
          <KpiCard label="Ziskové obchody" value={String(analytics.totals.winningTrades)} variant="green" />
          <KpiCard label="Ztrátové obchody" value={String(analytics.totals.losingTrades)} variant="red" />
        </KpiGrid>
      </section>

      <section className="space-y-2">
        <h2 className="text-xs uppercase tracking-wide text-muted font-semibold">Riziko a výnos</h2>
        <KpiGrid>
          <KpiCard label="Průměrné R" value={formatRR(analytics.rr.averageRR)} />
          <KpiCard label="Medián R" value={formatRR(analytics.rr.medianRR)} />
          <KpiCard label="Max. R" value={formatRR(analytics.rr.maxRR)} />
          <KpiCard label="Průměrný zisk" value={formatPlainCurrency(analytics.rr.averageWin, currency)} variant="green" />
          <KpiCard label="Průměrná ztráta" value={formatPlainCurrency(analytics.rr.averageLoss, currency)} variant="red" />
          <KpiCard label="Největší zisk" value={formatPlainCurrency(analytics.rr.largestWin, currency)} variant="green" />
          <KpiCard label="Největší ztráta" value={formatPlainCurrency(analytics.rr.largestLoss, currency)} variant="red" />
          <KpiCard label="Profit faktor" value={formatNumber(analytics.rr.profitFactor)} />
          <KpiCard label="Očekávaná hodnota" value={formatPlainCurrency(analytics.rr.expectancy.dollar, currency)} />
          <KpiCard label="Poměr zisk / ztráta" value={formatNumber(analytics.rr.payoffRatio)} />
        </KpiGrid>
      </section>

      <section className="space-y-2">
        <h2 className="text-xs uppercase tracking-wide text-muted font-semibold">Série a frekvence</h2>
        <KpiGrid>
          <KpiCard label="Aktuální série zisků" value={String(analytics.streaks.currentWinStreak)} variant="green" />
          <KpiCard label="Aktuální série ztrát" value={String(analytics.streaks.currentLossStreak)} variant="red" />
          <KpiCard label="Nejdelší série zisků" value={String(analytics.streaks.maxWinStreak)} />
          <KpiCard label="Nejdelší série ztrát" value={String(analytics.streaks.maxLossStreak)} />
          <KpiCard label="Obchodů za den" value={formatNumber(analytics.frequency.perDay)} />
          <KpiCard label="Obchodů za týden" value={formatNumber(analytics.frequency.perWeek)} />
        </KpiGrid>
      </section>

      <section className="space-y-2">
        <h2 className="text-xs uppercase tracking-wide text-muted font-semibold">Výkonnost RSI</h2>
        <KpiGrid>
          <KpiCard
            label="Úspěšnost s RSI Cross 15M"
            value={
              analytics.rsi.timeframe15m.overall.insufficientData
                ? "Málo dat"
                : formatPercent(analytics.rsi.timeframe15m.overall.winRate)
            }
            variant="green"
          />
          <KpiCard
            label="Úspěšnost s RSI Cross 15M + 5M"
            value={
              analytics.rsi.combos.find((c) => c.combo === "15M+5M")?.insufficientData
                ? "Málo dat"
                : formatPercent(analytics.rsi.combos.find((c) => c.combo === "15M+5M")?.winRate ?? 0)
            }
          />
          <KpiCard
            label="Úspěšnost jen s RSI Cross 5M"
            value={
              analytics.rsi.combos.find((c) => c.combo === "5M")?.insufficientData
                ? "Málo dat"
                : formatPercent(analytics.rsi.combos.find((c) => c.combo === "5M")?.winRate ?? 0)
            }
          />
          <KpiCard
            label="Nejlepší 15M RSI zóna"
            value={bestRsiZone ? `${bestRsiZone.zoneLabel} (${formatPercent(bestRsiZone.winRate)})` : "Málo dat"}
          />
        </KpiGrid>
      </section>

      <Card title="Vývoj účtu">
        <EquityCurveChart data={analytics.equityCurve} currency={currency} />
      </Card>
    </div>
  );
}
