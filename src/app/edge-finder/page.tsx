"use client";

import { useState } from "react";
import { useAccount } from "@/contexts/AccountContext";
import { useAnalytics } from "@/hooks/useAnalytics";
import { FilterBar } from "@/components/trades/FilterBar";
import { Card } from "@/components/ui/Card";
import { KpiCard, KpiGrid } from "@/components/ui/KpiCard";
import { EdgeHighlightList } from "@/components/ui/EdgeHighlightList";
import { EdgeSegmentTable } from "@/components/ui/EdgeSegmentTable";
import type { EdgeSegment } from "@/lib/edge-finder";
import type { TradeFilters } from "@/types/trade";

/** Pořadí dimenzí přesně podle zadané priority (1-10) z požadavku. */
const DIMENSION_GROUPS: { title: string; dimensions: string[]; keyLabel: string; help: string }[] = [
  {
    title: "1. RSI 15M Cross + hodnota/zóna",
    dimensions: ["RSI 15M Cross", "RSI 15M Směr", "RSI 15M Zóna"],
    keyLabel: "Segment",
    help: "Primární RSI potvrzení. Zda cross nastal, jeho směr a zóna hodnoty při crossu.",
  },
  {
    title: "2. RSI 15M + 5M Cross kombinace",
    dimensions: ["RSI Kombinace (15M+5M)"],
    keyLabel: "Kombinace",
    help: "Jak se liší výkonnost podle toho, zda nastal jen primární (15M), jen sekundární (5M), nebo oba crossy zároveň.",
  },
  {
    title: "3-7. Konfluence (FVG, BPR, OB, HVN, POC)",
    dimensions: ["Konfluence"],
    keyLabel: "Konfluence",
    help: "Výkonnost obchodů, které obsahují danou konfluenci (v pořadí priority ze zadání).",
  },
  {
    title: "8. Počet konfluencí na obchodu",
    dimensions: ["Počet konfluencí"],
    keyLabel: "Počet konfluencí",
    help: "Platí, že víc konfluencí na jednom obchodu = silnější setup?",
  },
  {
    title: "9. Obchodní session",
    dimensions: ["Session"],
    keyLabel: "Session",
    help: "Výkonnost podle session, ve které byl obchod otevřen.",
  },
  {
    title: "10. Kombinace faktorů",
    dimensions: ["RSI + Konfluence", "Kombinace konfluencí"],
    keyLabel: "Kombinace",
    help: "Nejsilnější reálné setupy: 15M+5M RSI Cross společně s konkrétní konfluencí, a kombinace konfluencí mezi sebou.",
  },
];

export default function EdgeFinderPage() {
  const { accountId } = useAccount();
  const [filters, setFilters] = useState<TradeFilters>({});
  const [minEdgeSample, setMinEdgeSample] = useState(15);
  const { data, loading, error } = useAnalytics(accountId, filters, 20, 10, minEdgeSample);

  if (!accountId || loading) return <div className="text-muted text-sm">Načítám...</div>;
  if (error || !data) return <div className="text-red text-sm">{error ?? "Chyba při načítání dat"}</div>;

  const { edgeFinder } = data;
  const currency = data.account.currency;

  const byDimension = (names: string[]): EdgeSegment[] =>
    edgeFinder.segments.filter((s) => names.includes(s.dimension));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Edge Finder</h1>
        <p className="text-sm text-muted">
          Automatická detekce, kde máš skutečný trading edge a kde naopak proděláváš - podle očekávané hodnoty napříč RSI,
          konfluencemi, session a jejich kombinacemi.
        </p>
      </div>

      <FilterBar filters={filters} onChange={setFilters} showSearch={false} />

      <Card>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="text-sm font-semibold">Minimální počet obchodů pro spolehlivý segment</h3>
            <p className="text-xs text-muted mt-0.5">
              Segment s menším počtem obchodů se NIKDY nezobrazí jako nejlepší/nejhorší edge - jen jako &quot;Málo dat&quot;
              v detailu níže. Chrání tě to před závěry typu &quot;2 výherní obchody = edge&quot;.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted shrink-0">
            Min. počet obchodů
            <input
              type="number"
              min={1}
              value={minEdgeSample}
              onChange={(e) => setMinEdgeSample(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-20"
            />
          </label>
        </div>
        <div className="mt-4">
          <KpiGrid>
            <KpiCard label="Celkem segmentů" value={String(edgeFinder.segments.length)} />
            <KpiCard
              label="Spolehlivých segmentů"
              value={String(edgeFinder.qualifyingSegments)}
              sub={`≥ ${minEdgeSample} obchodů`}
              variant="accent"
            />
            <KpiCard label="Obchodů v analýze" value={String(data.tradeCount)} />
          </KpiGrid>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="💰 Co ti vydělává (TOP edge)">
          <EdgeHighlightList
            segments={edgeFinder.topEdges}
            currency={currency}
            variant="best"
            emptyMessage={`Zatím nemáš dost obchodů (potřeba ≥ ${minEdgeSample} na segment) pro spolehlivé zjištění, co ti reálně vydělává. Sniž minimum výše, nebo zapiš víc obchodů.`}
          />
        </Card>
        <Card title="🩸 Co tě stojí peníze (nejhorší edge)">
          <EdgeHighlightList
            segments={edgeFinder.worstEdges}
            currency={currency}
            variant="worst"
            emptyMessage={`Zatím nemáš dost obchodů (potřeba ≥ ${minEdgeSample} na segment) pro spolehlivé zjištění, co tě stojí peníze. Sniž minimum výše, nebo zapiš víc obchodů.`}
          />
        </Card>
      </div>

      {DIMENSION_GROUPS.map((group) => (
        <Card key={group.title} title={group.title}>
          <p className="text-xs text-muted mb-3">{group.help}</p>
          <EdgeSegmentTable
            rows={byDimension(group.dimensions)}
            currency={currency}
            keyLabel={group.keyLabel}
            minSampleSize={minEdgeSample}
          />
        </Card>
      ))}
    </div>
  );
}
