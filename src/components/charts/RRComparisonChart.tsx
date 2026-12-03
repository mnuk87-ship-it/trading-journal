"use client";

import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import { formatDateCz } from "@/lib/format";
import { CHART } from "@/lib/chart-theme";

export function RRComparisonChart({ data }: { data: { date: string; ideal: number; realized: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
        <XAxis dataKey="date" tickFormatter={(d) => formatDateCz(d)} stroke={CHART.axis} fontSize={11} tickLine={false} minTickGap={30} />
        <YAxis stroke={CHART.axis} fontSize={11} tickLine={false} axisLine={false} width={40} />
        <Tooltip
          contentStyle={CHART.tooltip}
          labelFormatter={(d) => formatDateCz(String(d))}
          formatter={(value, name) => [`${Number(value).toFixed(2)}R`, name === "ideal" ? "Ideal RR" : "Realized RR"]}
        />
        <Legend formatter={(v) => (v === "ideal" ? "Ideal RR" : "Realized RR")} wrapperStyle={{ fontSize: 12 }} />
        <Line type="monotone" dataKey="ideal" stroke={CHART.accent} strokeWidth={2} dot={false} />
        <Line type="monotone" dataKey="realized" stroke={CHART.green} strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
