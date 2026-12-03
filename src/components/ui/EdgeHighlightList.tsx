import clsx from "clsx";
import { formatPercent, formatPlainCurrency, formatRR, displayKey } from "@/lib/format";
import type { EdgeSegment } from "@/lib/edge-finder";

/**
 * Žebříček nejlepších/nejhorších segmentů podle Expectancy. Zobrazuje se
 * VÝHRADNĚ z `topEdges`/`worstEdges` (nikdy z plného `segments`), takže sem
 * se nemůže dostat segment s nedostatečným vzorkem - to garantuje
 * `getEdgeFinder()` v `src/lib/edge-finder.ts`.
 */
export function EdgeHighlightList({
  segments,
  currency,
  variant,
  emptyMessage,
}: {
  segments: EdgeSegment[];
  currency: string;
  variant: "best" | "worst";
  emptyMessage: string;
}) {
  if (segments.length === 0) {
    return <p className="text-sm text-muted px-1 py-6 text-center">{emptyMessage}</p>;
  }

  return (
    <div className="space-y-2">
      {segments.map((s, i) => (
        <div
          key={`${s.dimension}-${s.key}`}
          className={clsx(
            "flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border",
            variant === "best" ? "bg-green-soft/40 border-green/30" : "bg-red-soft/40 border-red/30"
          )}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={clsx(
                "shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold",
                variant === "best" ? "bg-green text-white" : "bg-red text-white"
              )}
            >
              {i + 1}
            </span>
            <div className="min-w-0">
              <div className="text-[11px] text-muted truncate">{s.dimension}</div>
              <div className="text-sm font-semibold truncate">{displayKey(s.key)}</div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className={clsx("text-sm font-bold", variant === "best" ? "text-green" : "text-red")}>
              {formatPlainCurrency(s.expectancy, currency)} / obchod
            </div>
            <div className="text-[11px] text-muted whitespace-nowrap">
              {s.trades} obchodů · WR {formatPercent(s.winRate)} · RR {formatRR(s.averageRR)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
