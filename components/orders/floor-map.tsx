"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Card } from "@/components/ui/card"
import { centsToBRL } from "@/lib/money"
import { refreshWhenReachable } from "@/lib/orders/refreshWhenReachable"
import { cn } from "@/lib/utils"

export type FloorTable = {
  id: string
  number: number
  label: string | null
  seats: number | null
  status: "FREE" | "BUSY" | "BILL"
  total: number
  pending: number
  openedAt: string | null
}

const STATUS = {
  FREE: {
    label: "Livre",
    tile: "bg-card ring-foreground/10 hover:ring-primary/60",
    dot: "bg-success",
  },
  BUSY: { label: "Ocupada", tile: "bg-primary/15 ring-primary/50", dot: "bg-primary" },
  BILL: { label: "Pedindo a conta", tile: "bg-destructive/15 ring-destructive/60", dot: "bg-destructive" },
} as const

export function elapsed(since: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - new Date(since).getTime()) / 60_000))
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, "0")}`
}

export function FloorMap({ tables, canManage }: { tables: FloorTable[]; canManage: boolean }) {
  const router = useRouter()
  const [now, setNow] = useState<number | null>(null)

  // O mapa se atualiza sozinho para mostrar o que os outros aparelhos lançam.
  useEffect(() => {
    // A hora só existe no aparelho; definir depois de montar evita divergir do servidor.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(Date.now())
    const timer = window.setInterval(() => {
      setNow(Date.now())
      refreshWhenReachable(router)
    }, 10_000)
    return () => window.clearInterval(timer)
  }, [router])

  if (tables.length === 0) {
    return (
      <Card className="p-10 text-center text-sm text-muted-foreground">
        {canManage
          ? "Nenhuma mesa ainda. Use \"Gerenciar mesas\" para criar o salão."
          : "Nenhuma mesa cadastrada. Peça ao gerente para criar o salão."}
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((status) => (
          <span key={status} className="flex items-center gap-2 text-muted-foreground">
            <span className={cn("size-2.5 rounded-full", STATUS[status].dot)} aria-hidden />
            {STATUS[status].label}
            <strong className="text-foreground tabular-nums">
              {tables.filter((t) => t.status === status).length}
            </strong>
          </span>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6 2xl:grid-cols-8">
        {tables.map((table) => {
          const status = STATUS[table.status]
          return (
            <Link
              key={table.id}
              href={`/mesas/${table.id}`}
              aria-label={`Mesa ${table.number}, ${status.label}${table.status === "FREE" ? "" : `, ${centsToBRL(table.total)}`}`}
              className={cn(
                "flex min-h-28 flex-col gap-1 rounded-2xl p-3 ring-1 transition-[scale,box-shadow] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.97]",
                status.tile
              )}
            >
              <div className="flex items-start justify-between gap-1">
                <span className="text-2xl font-semibold tracking-tight tabular-nums">{table.number}</span>
                <span
                  aria-hidden
                  className={cn("mt-1.5 size-2.5 rounded-full", status.dot, table.status === "BILL" && "animate-pulse")}
                />
              </div>
              {table.label && <span className="truncate text-xs text-muted-foreground">{table.label}</span>}
              <div className="mt-auto flex flex-col">
                {table.status === "FREE" ? (
                  <span className="text-xs text-muted-foreground">
                    Livre{table.seats ? ` · ${table.seats} lug.` : ""}
                  </span>
                ) : (
                  <>
                    <span className="text-sm font-semibold tabular-nums">{centsToBRL(table.total)}</span>
                    <span className="text-[11px] leading-tight text-muted-foreground">
                      {table.status === "BILL" ? "Pediu a conta" : now && table.openedAt ? elapsed(table.openedAt, now) : "Ocupada"}
                      {table.status === "BUSY" && table.pending > 0 ? ` · ${table.pending} a entregar` : ""}
                    </span>
                  </>
                )}
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
