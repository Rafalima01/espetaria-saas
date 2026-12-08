"use client"

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { centsToBRL } from "@/lib/money"
import { AXIS_TICK, TOOLTIP_STYLE } from "@/components/dashboard/chart-style"
import type { Bucket } from "@/lib/reports/getClosingReport"

/** Barras de faturamento; a melhor barra fica na cor de destaque. */
export function ClosingChart({ data, bestKey }: { data: Bucket[]; bestKey?: string }) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: -4, right: 4, top: 8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis dataKey="shortLabel" tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={52}
            tickFormatter={(value) => {
              const reais = Number(value) / 100
              return reais >= 1000 ? `${(reais / 1000).toLocaleString("pt-BR")} mil` : String(reais)
            }}
          />
          <Tooltip
            formatter={(value) => [centsToBRL(Number(value)), "Faturamento"]}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.label ?? ""}
            contentStyle={TOOLTIP_STYLE}
            cursor={{ fill: "var(--secondary)", opacity: 0.4 }}
          />
          <Bar dataKey="total" radius={[6, 6, 0, 0]} maxBarSize={48}>
            {data.map((bucket) => (
              <Cell
                key={bucket.key}
                fill={bucket.key === bestKey ? "var(--primary)" : "var(--chart-4)"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
