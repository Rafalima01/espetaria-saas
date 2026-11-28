import type { OrderItemInput } from "@/lib/validations/order"

/**
 * Fila de pedidos do garçom guardada no aparelho. Todo envio passa por ela:
 * com internet sai na hora; sem internet fica aqui e é reenviado depois.
 */
export type QueuedItem = OrderItemInput & { name: string; unitPrice: number }

export type QueuedOrder = {
  id: string
  tableId: string
  tableNumber: number
  orderId: string | null
  items: QueuedItem[]
  createdAt: number
  // Preenchido quando o sistema recusa o pedido: não reenvia sozinho.
  error?: string
}

const KEY = "jp-fila-pedidos"
const CHANGE = "jp-fila-mudou"

export function newClientKey() {
  // randomUUID só existe em conexão segura (https ou localhost).
  return crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

export function readQueue(): QueuedOrder[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]")
  } catch {
    return []
  }
}

function writeQueue(queue: QueuedOrder[]) {
  localStorage.setItem(KEY, JSON.stringify(queue))
  window.dispatchEvent(new Event(CHANGE))
}

export function onQueueChange(listener: () => void) {
  window.addEventListener(CHANGE, listener)
  window.addEventListener("storage", listener)
  return () => {
    window.removeEventListener(CHANGE, listener)
    window.removeEventListener("storage", listener)
  }
}

export function enqueue(order: QueuedOrder) {
  writeQueue([...readQueue(), order])
}

export function removeQueued(id: string) {
  writeQueue(readQueue().filter((o) => o.id !== id))
}

export function retryQueued(id: string) {
  writeQueue(readQueue().map((o) => (o.id === id ? { ...o, error: undefined } : o)))
}

export type FlushResult = { sent: string[]; rejected: Record<string, string> }

let running: Promise<FlushResult> | null = null

async function run(): Promise<FlushResult> {
  const result: FlushResult = { sent: [], rejected: {} }
  for (const order of readQueue()) {
    if (order.error) continue
    if (!navigator.onLine) break
    let res: Response
    try {
      res = await fetch(`/api/tables/${order.tableId}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Sinal fraco não pode deixar o envio pendurado; reenviar não duplica.
        signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({
          orderId: order.orderId,
          items: order.items.map(({ name: _name, unitPrice: _unitPrice, ...item }) => item),
        }),
      })
    } catch {
      break // sem conexão: tenta de novo depois
    }
    if (res.ok) {
      removeQueued(order.id)
      result.sent.push(order.id)
      continue
    }
    if (res.status >= 500) break
    const data = await res.json().catch(() => null)
    const message =
      res.status === 401 || res.status === 403
        ? "Entre de novo no sistema para enviar"
        : typeof data?.error === "string"
          ? data.error
          : "Pedido recusado"
    writeQueue(readQueue().map((o) => (o.id === order.id ? { ...o, error: message } : o)))
    result.rejected[order.id] = message
  }
  return result
}

/** Envia o que estiver pendente. Chamadas simultâneas esperam a mesma rodada. */
export async function flushQueue(): Promise<FlushResult> {
  if (running) await running.catch(() => {})
  running = run()
  try {
    return await running
  } finally {
    running = null
  }
}
