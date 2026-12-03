"use client";

import { useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import type { EquityPoint } from "@/lib/analytics";
import { formatDateCz, formatPlainCurrency } from "@/lib/format";
import { CHART } from "@/lib/chart-theme";

type Mode = "balance" | "pnl" | "pnlPercent";

export function EquityCurveChart({ data, currency = "USD" }: { data: EquityPoint[]; currency?: string }) {
  const [mode, setMode] = useState<Mode>("balance");
  const [showDrawdown, setShowDrawdown] = useState(true);

  const key = mode === "balance" ? "balance" : mode === "pnl" ? "cumulativePnl" : "pnlPercent";
  const color = CHART.accent;

  return (
    <div>
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <div className="flex gap-1 bg-surface-2 rounded-lg p-1">
          {(
            [
              ["balance", "Zůstatek"],
              ["pnl", "PnL"],
              ["pnlPercent", "PnL %"],
            ] as [Mode, string][]
          ).map(([m, label]) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`text-xs px-3 py-1.5 rounded-md font-medium transition-colors ${
                mode === m ? "bg-accent text-white" : "text-muted hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-muted cursor-pointer">
          <input type="checkbox" checked={showDrawdown} onChange={(e) => setShowDrawdown(e.target.checked)} />
          Zobrazit drawdown
        </label>
      </div>
      <ResponsiveContainer width="100%" height={340}>
        <AreaChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.35} />
              <stop offset="95%" stopColor={color} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="ddFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={CHART.red} stopOpacity={0.3} />
              <stop offset="95%" stopColor={CHART.red} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(d) => formatDateCz(d)}
            stroke={CHART.axis}
            fontSize={11}
            tickLine={false}
            minTickGap={30}
          />
          <YAxis stroke={CHART.axis} fontSize={11} tickLine={false} axisLine={false} width={70} />
          <Tooltip
            contentStyle={CHART.tooltip}
            labelFormatter={(d) => formatDateCz(String(d))}
            formatter={(value, name) => {
              const num = Number(value);
              if (name === key) {
                if (mode === "pnlPercent") return [value === null || value === undefined ? "—" : `${num.toFixed(2)}%`, "PnL %"];
                return [formatPlainCurrency(num, currency), mode === "balance" ? "Zůstatek" : "PnL"];
              }
              return [String(value), String(name)];
            }}
          />
          {showDrawdown && (
            <Area type="monotone" dataKey="drawdown" stroke={CHART.red} fill="url(#ddFill)" strokeWidth={1} name="Drawdown" />
          )}
          <Area type="monotone" dataKey={key} stroke={color} fill="url(#equityFill)" strokeWidth={2} name={key} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
