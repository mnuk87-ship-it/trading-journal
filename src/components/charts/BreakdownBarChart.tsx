"use client";

import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from "recharts";
import { formatPlainCurrency, displayKey } from "@/lib/format";
import { CHART } from "@/lib/chart-theme";

export function BreakdownBarChart<T extends { key: string }>({
  data,
  dataKey = "pnl" as keyof T,
  currency = "USD",
  height = 260,
}: {
  data: T[];
  dataKey?: keyof T;
  currency?: string;
  height?: number;
}) {
  const dk = String(dataKey);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data as Record<string, unknown>[]} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
        <XAxis dataKey="key" tickFormatter={(k) => displayKey(String(k))} stroke={CHART.axis} fontSize={11} tickLine={false} />
        <YAxis stroke={CHART.axis} fontSize={11} tickLine={false} axisLine={false} width={60} />
        <Tooltip
          contentStyle={CHART.tooltip}
          formatter={(value) => [formatPlainCurrency(Number(value), currency), "PnL"]}
        />
        <Bar dataKey={dk} radius={[4, 4, 0, 0]}>
          {data.map((d, i) => (
            <Cell key={i} fill={(d[dataKey] as number) >= 0 ? CHART.green : CHART.red} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
