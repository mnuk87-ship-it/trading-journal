"use client";

import { useCallback, useEffect, useState } from "react";
import type { StrategyDTO } from "@/types/trade";

export function useStrategies(accountId: string | null) {
  const [strategies, setStrategies] = useState<StrategyDTO[]>([]);
  const [loading, setLoading] = useState(true);

  // Render-phase adjustment (viz https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes):
  // při změně accountId resetujeme loading synchronně během renderu, ne v efektu.
  const [prevAccountId, setPrevAccountId] = useState(accountId);
  if (accountId !== prevAccountId) {
    setPrevAccountId(accountId);
    setLoading(true);
  }

  // Samotný fetch - žádné přímé setState na top-level (jen uvnitř .then/.finally),
  // takže zavolání přímo z efektu nevadí. Vrací promise, aby na ni mohli čekat
  // `createStrategy`/`deleteStrategy` přes `await refresh()` (stejné jako dřív).
  const fetchStrategies = useCallback(() => {
    if (!accountId) return Promise.resolve();
    return fetch(`/api/strategies?accountId=${accountId}`)
      .then((res) => res.json())
      .then((data) => setStrategies(data))
      .finally(() => setLoading(false));
  }, [accountId]);

  // Veřejné `refresh` pro manuální znovunačtení - voláno mimo efekt
  // (v callbacku `createStrategy`/`deleteStrategy`), takže synchronní setState tady nevadí.
  const refresh = useCallback(() => {
    setLoading(true);
    return fetchStrategies();
  }, [fetchStrategies]);

  useEffect(() => {
    fetchStrategies();
  }, [fetchStrategies]);

  const createStrategy = useCallback(
    async (name: string, description?: string) => {
      if (!accountId) return;
      await fetch("/api/strategies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, name, description }),
      });
      await refresh();
    },
    [accountId, refresh]
  );

  const deleteStrategy = useCallback(
    async (id: string) => {
      await fetch(`/api/strategies/${id}`, { method: "DELETE" });
      await refresh();
    },
    [refresh]
  );

  return { strategies, loading, refresh, createStrategy, deleteStrategy };
}

export function useInstruments(accountId: string | null) {
  const [instruments, setInstruments] = useState<string[]>([]);

  // setState je zabalený jen uvnitř .then (ne přímo na top-level), takže
  // zavolání přímo z efektu nevadí. Vrací promise, aby na ni mohl čekat
  // `addInstrument` přes `await refresh()` (stejné jako dřív).
  const refresh = useCallback(() => {
    if (!accountId) return Promise.resolve();
    return fetch(`/api/instruments?accountId=${accountId}`)
      .then((res) => res.json())
      .then((data) => setInstruments(data));
  }, [accountId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const addInstrument = useCallback(
    async (symbol: string) => {
      if (!accountId) return;
      await fetch("/api/instruments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, symbol }),
      });
      await refresh();
    },
    [accountId, refresh]
  );

  return { instruments, refresh, addInstrument };
}
