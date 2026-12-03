"use client";

import { useCallback, useEffect, useState } from "react";
import type { TradeFilters } from "@/types/trade";
import { buildTradeQuery } from "@/hooks/useTrades";
import { TRADES_CHANGED_EVENT } from "@/contexts/TradeModalContext";
import type { FullAnalytics } from "@/lib/analytics";
import type { EdgeFinderResult } from "@/lib/edge-finder";

export interface AnalyticsResponse {
  analytics: FullAnalytics;
  edgeFinder: EdgeFinderResult;
  account: { id: string; name: string; currency: string; startingBalance: number; currentBalance: number };
  tradeCount: number;
}

export function useAnalytics(
  accountId: string | null,
  filters: TradeFilters = {},
  minConfluenceSample = 20,
  minRsiSample = 10,
  minEdgeSample = 15
) {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(filters);

  // Render-phase adjustment (viz https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes):
  // při změně parametrů dotazu okamžitě (synchronně během renderu, ne v efektu) resetujeme
  // loading/error, aby UI hned ukázalo "Načítám..." - bez setState voleného přímo v efektu.
  const requestKey = `${accountId ?? ""}|${key}|${minConfluenceSample}|${minRsiSample}|${minEdgeSample}`;
  const [prevRequestKey, setPrevRequestKey] = useState(requestKey);
  if (requestKey !== prevRequestKey) {
    setPrevRequestKey(requestKey);
    setLoading(true);
    setError(null);
  }

  // Samotný fetch - žádné přímé setState volání na top-level (jen uvnitř
  // .then/.catch/.finally), takže zavolání přímo z efektu (mount/změna klíče)
  // nevadí. Reset loading/error pro tento případ zajišťuje render-phase úprava výše.
  const fetchAnalytics = useCallback(() => {
    if (!accountId) return;
    const qs = buildTradeQuery(accountId, filters);
    fetch(
      `/api/analytics?${qs}&minConfluenceSample=${minConfluenceSample}&minRsiSample=${minRsiSample}&minEdgeSample=${minEdgeSample}`
    )
      .then((res) => {
        if (!res.ok) throw new Error("Nepodařilo se načíst analytiku");
        return res.json();
      })
      .then((json) => setData(json))
      .catch((e) => setError(e instanceof Error ? e.message : "Chyba"))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, key, minConfluenceSample, minRsiSample, minEdgeSample]);

  // Veřejné `refresh` pro manuální znovunačtení a pro event listener níže -
  // voláno mimo efekt (v event handleru/callbacku), takže synchronní setState tady nevadí.
  const refresh = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchAnalytics();
  }, [fetchAnalytics]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  useEffect(() => {
    window.addEventListener(TRADES_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(TRADES_CHANGED_EVENT, refresh);
  }, [refresh]);

  return { data, loading, error, refresh };
}
