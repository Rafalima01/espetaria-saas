"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CloudOff, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  flushQueue,
  onQueueChange,
  readQueue,
  removeQueued,
  retryQueued,
  type QueuedOrder,
} from "@/lib/orders/offline-queue"

/** Avisa que está sem internet e reenvia os pedidos guardados quando voltar. */
export function OfflineSync() {
  const router = useRouter()
  const [online, setOnline] = useState(true)
  const [queue, setQueue] = useState<QueuedOrder[]>([])

  useEffect(() => {
    const refresh = () => {
      setOnline(navigator.onLine)
      setQueue(readQueue())
    }
    const sync = async () => {
      refresh()
      if (!readQueue().some((o) => !o.error)) return
      const { sent } = await flushQueue()
      if (sent.length > 0) {
        toast.success(`${sent.length} pedido(s) guardado(s) enviado(s)`)
        router.refresh()
      }
      refresh()
    }
    sync()
    const timer = window.setInterval(sync, 15_000)
    const stop = onQueueChange(refresh)
    window.addEventListener("online", sync)
    window.addEventListener("offline", refresh)
    return () => {
      window.clearInterval(timer)
      stop()
      window.removeEventListener("online", sync)
      window.removeEventListener("offline", refresh)
    }
  }, [router])

  const waiting = queue.filter((o) => !o.error)
  const rejected = queue.filter((o) => o.error)
  if (online && queue.length === 0) return null

  return (
    <div role="status" className="flex flex-col gap-2 border-b border-border bg-warning/10 px-4 py-2 text-sm md:px-6">
      {(!online || waiting.length > 0) && (
        <p className="flex items-center gap-2 font-medium text-warning">
          <CloudOff className="size-4 shrink-0" />
          {!online ? "Sem internet." : "Aguardando conexão."}
          {waiting.length > 0
            ? ` ${waiting.length} pedido(s) guardado(s) neste aparelho (mesa ${[...new Set(waiting.map((o) => o.tableNumber))].join(", ")}).`
            : " Não feche esta tela: pedidos de mesa ficam guardados."}
        </p>
      )}
      {rejected.map((order) => (
        <div key={order.id} className="flex flex-wrap items-center gap-2">
          <span className="text-destructive">
            Mesa {order.tableNumber}: {order.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")} não foi
            enviado. {order.error}.
          </span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 rounded-lg"
            onClick={async () => {
              retryQueued(order.id)
              const { sent } = await flushQueue()
              if (sent.length > 0) router.refresh()
            }}
          >
            <RefreshCw className="size-3.5" />
            Tentar de novo
          </Button>
          <Button size="sm" variant="ghost" className="h-7 rounded-lg" onClick={() => removeQueued(order.id)}>
            Descartar
          </Button>
        </div>
      ))}
    </div>
  )
}
