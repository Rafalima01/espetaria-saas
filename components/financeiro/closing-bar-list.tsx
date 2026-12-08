import { centsToBRL } from "@/lib/money"
import { cn } from "@/lib/utils"

export type BarListRow = { label: string; value: number; hint?: string }

/** Ranking com barra proporcional ao maior valor. */
export function BarList({ rows, empty = "Sem dados no período." }: { rows: BarListRow[]; empty?: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value))
  if (max === 0) return <p className="text-sm text-muted-foreground">{empty}</p>

  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.label} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className={cn("min-w-0 truncate", row.value === max && "font-semibold")}>{row.label}</span>
            <span className="shrink-0 tabular-nums">{centsToBRL(row.value)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
            <div
              className={cn("h-full rounded-full", row.value === max ? "bg-primary" : "bg-chart-4")}
              style={{ width: `${(row.value / max) * 100}%` }}
            />
          </div>
          {row.hint && <p className="text-xs text-muted-foreground">{row.hint}</p>}
        </li>
      ))}
    </ul>
  )
}
