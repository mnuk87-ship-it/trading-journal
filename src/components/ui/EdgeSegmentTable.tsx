import clsx from "clsx";
import { formatPercent, formatPlainCurrency, formatRR, pnlColor, displayKey } from "@/lib/format";
import type { EdgeSegment } from "@/lib/edge-finder";

/**
 * Tabulka segmentů Edge Finderu pro jednu dimenzi (RSI zóna, konfluence,
 * session, kombinace, ...). Segmenty s nedostatečným vzorkem (`insufficientData`)
 * se zobrazí ztlumené a s badge "Málo dat" - NIKDY nevypadají jako spolehlivý edge,
 * i když mají zrovna vysoký win rate/expectancy.
 */
export function EdgeSegmentTable({
  rows,
  currency,
  keyLabel = "Segment",
  minSampleSize,
  emptyMessage = "Žádná data.",
}: {
  rows: EdgeSegment[];
  currency: string;
  keyLabel?: string;
  minSampleSize: number;
  emptyMessage?: string;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-card-border">
      <table className="w-full text-xs">
        <thead className="bg-surface-2">
          <tr>
            <th className="text-left px-3 py-2 font-medium text-muted whitespace-nowrap">{keyLabel}</th>
            <th className="text-right px-3 py-2 font-medium text-muted whitespace-nowrap">Obchody</th>
            <th className="text-right px-3 py-2 font-medium text-muted whitespace-nowrap">Úspěšnost</th>
            <th className="text-right px-3 py-2 font-medium text-muted whitespace-nowrap">Prům. R</th>
            <th className="text-right px-3 py-2 font-medium text-muted whitespace-nowrap">Očekávaná hodnota</th>
            <th className="text-right px-3 py-2 font-medium text-muted whitespace-nowrap">PnL</th>
            <th className="text-right px-3 py-2 font-medium text-muted whitespace-nowrap">Profit faktor</th>
            <th className="text-right px-3 py-2 font-medium text-muted whitespace-nowrap">Stav</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.key}
              className={clsx("border-t border-card-border hover:bg-surface-2/50", r.insufficientData && "opacity-50")}
            >
              <td className="px-3 py-2 font-medium whitespace-nowrap">{displayKey(r.key)}</td>
              <td className="px-3 py-2 text-right whitespace-nowrap">
                {r.trades}{" "}
                <span className="text-muted-2">
                  ({r.wins}W/{r.losses}L/{r.be}BE)
                </span>
              </td>
              <td className="px-3 py-2 text-right">{r.trades > 0 ? formatPercent(r.winRate) : "—"}</td>
              <td className="px-3 py-2 text-right">{r.trades > 0 ? formatRR(r.averageRR) : "—"}</td>
              <td className={clsx("px-3 py-2 text-right font-semibold", r.trades > 0 && pnlColor(r.expectancy))}>
                {r.trades > 0 ? formatPlainCurrency(r.expectancy, currency) : "—"}
              </td>
              <td className={clsx("px-3 py-2 text-right font-semibold", r.trades > 0 && pnlColor(r.pnl))}>
                {r.trades > 0 ? formatPlainCurrency(r.pnl, currency) : "—"}
              </td>
              <td className="px-3 py-2 text-right">
                {r.trades > 0 ? (Number.isFinite(r.profitFactor) ? r.profitFactor.toFixed(2) : "∞") : "—"}
              </td>
              <td className="px-3 py-2 text-right whitespace-nowrap">
                {r.insufficientData ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-surface-2 text-muted">
                    Málo dat (&lt;{minSampleSize})
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-green-soft text-green">
                    OK
                  </span>
                )}
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={8} className="px-3 py-8 text-center text-muted">
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
