"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Check, Minus, Plus, Receipt, Send, Trash2, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { HoldButton } from "@/components/ui/hold-button"
import { Input } from "@/components/ui/input"
import { StatusPill } from "@/components/ui/status-pill"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { PageHeader } from "@/components/layout/page-header"
import { CatalogSearch } from "@/components/pdv/catalog-search"
import { PaymentSplitDialog, type PaymentRow } from "@/components/pdv/payment-split-dialog"
import { enqueue, flushQueue, newClientKey, removeQueued, type QueuedItem } from "@/lib/orders/offline-queue"
import { refreshWhenReachable } from "@/lib/orders/refreshWhenReachable"
import { centsToBRL } from "@/lib/money"
import { cn } from "@/lib/utils"

type SentItem = {
  id: string
  name: string
  quantity: number
  unitPrice: number
  note: string | null
  delivered: boolean
  waiter: string
}

type Order = { id: string; billRequested: boolean; openedAt: string; items: SentItem[] }

type Catalog = Pick<React.ComponentProps<typeof CatalogSearch>, "products" | "recipes">

const STEP =
  "flex size-8 items-center justify-center rounded-full transition-colors outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-primary"

export function TableOrderScreen({
  table,
  order,
  canCancel,
  products,
  recipes,
}: {
  table: { id: string; number: number; label: string | null }
  order: Order | null
  canCancel: boolean
} & Catalog) {
  const router = useRouter()
  const [draft, setDraft] = useState<QueuedItem[]>([])
  // No celular, uma coluna por vez; no computador as duas aparecem juntas.
  const [view, setView] = useState<"menu" | "bill">(order ? "bill" : "menu")
  const [busy, setBusy] = useState(false)
  const [paying, setPaying] = useState(false)
  const [cancelling, setCancelling] = useState<SentItem | null>(null)

  const items = order?.items ?? []
  const total = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)
  const draftTotal = draft.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)
  const draftCount = draft.reduce((sum, i) => sum + i.quantity, 0)
  const storageKey = `jp-rascunho-${table.id}`

  // O que ainda não foi enviado sobrevive a um toque errado em "voltar".
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]")
      // localStorage só existe no aparelho: lê depois de montar.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved.length > 0) setDraft(saved)
    } catch {}
  }, [storageKey])

  function updateDraft(change: (current: QueuedItem[]) => QueuedItem[]) {
    setDraft((current) => {
      const next = change(current)
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {}
      return next
    })
  }

  useEffect(() => {
    const timer = window.setInterval(() => refreshWhenReachable(router), 15_000)
    return () => window.clearInterval(timer)
  }, [router])

  function add(item: Omit<QueuedItem, "clientKey" | "quantity">) {
    updateDraft((current) => {
      // Junta com o mesmo item enquanto ele não tiver observação.
      const same = current.find(
        (i) =>
          !i.note &&
          i.kind === item.kind &&
          i.productId === item.productId &&
          i.recipeId === item.recipeId &&
          i.doseSizeId === item.doseSizeId &&
          i.doseMode === item.doseMode
      )
      if (same) return current.map((i) => (i === same ? { ...i, quantity: i.quantity + 1 } : i))
      return [...current, { ...item, quantity: 1, clientKey: newClientKey() }]
    })
    toast.success(`${item.name} no pedido`, { id: "no-pedido", duration: 1200 })
  }

  async function send() {
    if (draft.length === 0) return
    setBusy(true)
    const id = newClientKey()
    try {
      enqueue({
        id,
        tableId: table.id,
        tableNumber: table.number,
        orderId: order?.id ?? null,
        items: draft,
        createdAt: Date.now(),
      })
      const { sent, rejected } = await flushQueue()
      if (rejected[id]) {
        // Recusado na hora (ex.: sem estoque): o pedido fica na tela para ajustar.
        removeQueued(id)
        toast.error(rejected[id])
        return
      }
      updateDraft(() => [])
      if (sent.includes(id)) {
        toast.success(`Pedido da mesa ${table.number} enviado`)
        setView("bill")
        router.refresh()
      } else {
        toast.warning("Sem internet: pedido guardado. Ele vai sozinho quando a conexão voltar.")
      }
    } finally {
      setBusy(false)
    }
  }

  async function call(url: string, method: string, body: unknown) {
    setBusy(true)
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(typeof data?.error === "string" ? data.error : "Não foi possível concluir")
        router.refresh()
        return null
      }
      return data
    } catch {
      toast.error("Sem internet. Essa ação precisa de conexão.")
      return null
    } finally {
      setBusy(false)
    }
  }

  async function orderAction(action: "request_bill" | "reopen" | "release") {
    if (!order) return
    const data = await call(`/api/orders/${order.id}`, "PATCH", { action })
    if (!data) return
    if (action === "release") router.push("/mesas")
    router.refresh()
  }

  async function itemAction(itemId: string, body: { delivered?: boolean; cancel?: true }) {
    if (!order) return
    if (await call(`/api/orders/${order.id}/items/${itemId}`, "PATCH", body)) router.refresh()
  }

  async function close(payments: PaymentRow[], creditCustomerId?: string) {
    if (!order) return
    const data = await call(`/api/orders/${order.id}/close`, "POST", {
      itemIds: items.map((i) => i.id),
      payments,
      creditCustomerId,
    })
    if (!data) return
    setPaying(false)
    toast.success(`Mesa ${table.number} paga: ${centsToBRL(total)}`)
    for (const w of data.lowStockWarnings ?? []) {
      toast.warning(`Estoque ${w.status === "CRITICAL" ? "crítico" : "baixo"}: ${w.name} (${w.stock})`)
    }
    router.push("/mesas")
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
      <PageHeader
        title={`Mesa ${table.number}${table.label ? ` · ${table.label}` : ""}`}
        backHref="/mesas"
        description={order ? `Comanda aberta · ${centsToBRL(total)}` : "Mesa livre. Envie um pedido para abrir a comanda."}
        actions={
          order ? (
            <StatusPill tone={order.billRequested ? "danger" : "primary"}>
              {order.billRequested ? "Pedindo a conta" : "Ocupada"}
            </StatusPill>
          ) : (
            <StatusPill tone="success">Livre</StatusPill>
          )
        }
      />

      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-secondary p-1 lg:hidden" role="tablist">
        {(
          [
            ["menu", "Cardápio"],
            ["bill", `Comanda${draftCount > 0 ? ` (${draftCount} ${draftCount > 1 ? "novos" : "novo"})` : ""}`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            onClick={() => setView(id)}
            className={cn(
              "h-10 rounded-xl text-sm font-medium transition-colors",
              view === id ? "bg-primary text-primary-foreground" : "text-muted-foreground"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
        <div className={cn("min-w-0 lg:min-h-0", view !== "menu" && "hidden lg:block")}>
          <CatalogSearch
            autoFocus={false}
            products={products}
            recipes={recipes}
            onAddProduct={(p) => add({ kind: "PRODUCT", productId: p.id, name: p.name, unitPrice: p.salePrice })}
            onAddDose={(d) =>
              add({
                kind: "DOSE",
                productId: d.productId,
                doseSizeId: d.doseSizeId,
                doseMode: d.mode,
                name: `${d.productName} · ${d.label}`,
                unitPrice: d.unitPrice,
              })
            }
            onAddRecipe={(r) => add({ kind: "RECIPE", recipeId: r.id, name: r.name, unitPrice: r.salePrice })}
          />
        </div>

        <div className={cn("flex flex-col gap-3 lg:min-h-0 lg:overflow-y-auto", view !== "bill" && "hidden lg:flex")}>
          {draft.length > 0 && (
            <Card className="surface-glow shrink-0 gap-3 p-4">
              <h2 className="text-sm font-semibold">Novo pedido (ainda não enviado)</h2>
              {draft.map((item) => (
                <div key={item.clientKey} className="flex flex-col gap-2 rounded-2xl bg-secondary/60 p-3">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.name}</span>
                    <div className="flex items-center rounded-full bg-background/60 ring-1 ring-foreground/10">
                      <button
                        type="button"
                        className={STEP}
                        aria-label={`Diminuir ${item.name}`}
                        onClick={() =>
                          updateDraft((current) =>
                            current.flatMap((i) =>
                              i.clientKey !== item.clientKey
                                ? [i]
                                : i.quantity > 1
                                  ? [{ ...i, quantity: i.quantity - 1 }]
                                  : []
                            )
                          )
                        }
                      >
                        {item.quantity > 1 ? <Minus className="size-3.5" /> : <Trash2 className="size-3.5" />}
                      </button>
                      <span className="w-6 text-center text-sm font-semibold tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        className={STEP}
                        aria-label={`Aumentar ${item.name}`}
                        onClick={() =>
                          updateDraft((current) =>
                            current.map((i) =>
                              i.clientKey === item.clientKey ? { ...i, quantity: i.quantity + 1 } : i
                            )
                          )
                        }
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                  </div>
                  <Input
                    aria-label={`Observação de ${item.name}`}
                    placeholder="Observação (ex.: sem sal)"
                    maxLength={200}
                    className="h-10 rounded-xl bg-background"
                    value={item.note ?? ""}
                    onChange={(e) =>
                      updateDraft((current) =>
                        current.map((i) => (i.clientKey === item.clientKey ? { ...i, note: e.target.value } : i))
                      )
                    }
                  />
                </div>
              ))}
              <Button className="h-12 w-full rounded-2xl text-base font-semibold" loading={busy} onClick={send}>
                <Send className="size-4" />
                Enviar pedido · {centsToBRL(draftTotal)}
              </Button>
            </Card>
          )}

          <Card className="shrink-0 gap-3 p-4">
            <h2 className="text-sm font-semibold">Na comanda</h2>
            {items.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">Nenhum item enviado ainda.</p>
            )}
            {items.map((item) => (
              <div key={item.id} className="flex items-start gap-3 border-b border-border/60 pb-3 last:border-0">
                <button
                  type="button"
                  aria-pressed={item.delivered}
                  aria-label={item.delivered ? `${item.name} entregue` : `Marcar ${item.name} como entregue`}
                  title={item.delivered ? "Entregue" : "Marcar como entregue"}
                  disabled={busy}
                  onClick={() => itemAction(item.id, { delivered: !item.delivered })}
                  className={cn(
                    "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ring-1 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    item.delivered ? "bg-success/20 text-success ring-success/40" : "text-transparent ring-foreground/20"
                  )}
                >
                  <Check className="size-4" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {item.quantity}× {item.name}
                  </p>
                  {item.note && <p className="text-xs text-warning">Obs.: {item.note}</p>}
                  <p className="text-xs text-muted-foreground">
                    {item.waiter}
                    {item.delivered ? " · entregue" : " · a entregar"}
                  </p>
                </div>
                <span className="text-sm tabular-nums">{centsToBRL(item.unitPrice * item.quantity)}</span>
                {canCancel && (
                  <button
                    type="button"
                    aria-label={`Cancelar ${item.name}`}
                    onClick={() => setCancelling(item)}
                    className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-destructive/15 hover:text-destructive focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
            ))}

            {order && (
              <>
                <div className="flex items-end justify-between border-t border-border pt-3">
                  <span className="text-sm text-muted-foreground">Total</span>
                  <span className="text-3xl font-semibold tracking-tight tabular-nums">{centsToBRL(total)}</span>
                </div>
                {items.length === 0 ? (
                  <Button
                    variant="outline"
                    className="h-11 rounded-xl"
                    loading={busy}
                    onClick={() => orderAction("release")}
                  >
                    Liberar mesa
                  </Button>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      className="h-12 rounded-2xl"
                      disabled={busy}
                      onClick={() => orderAction(order.billRequested ? "reopen" : "request_bill")}
                    >
                      {order.billRequested ? <Undo2 className="size-4" /> : <Receipt className="size-4" />}
                      {order.billRequested ? "Voltar a ocupada" : "Pedir a conta"}
                    </Button>
                    <Button
                      className="h-12 rounded-2xl font-semibold"
                      disabled={busy || draft.length > 0}
                      onClick={() => setPaying(true)}
                    >
                      Fechar conta
                    </Button>
                  </div>
                )}
                {draft.length > 0 && items.length > 0 && (
                  <p className="text-xs text-muted-foreground">Envie ou apague o novo pedido antes de fechar a conta.</p>
                )}
              </>
            )}
          </Card>
        </div>
      </div>

      {draft.length > 0 && view === "menu" && (
        <div className="sticky bottom-0 z-20 grid grid-cols-2 gap-2 rounded-2xl bg-card p-2 ring-1 ring-foreground/10 lg:hidden">
          <Button variant="outline" className="h-12 rounded-xl" onClick={() => setView("bill")}>
            Ver ({draftCount}) e observar
          </Button>
          <Button className="h-12 rounded-xl font-semibold" loading={busy} onClick={send}>
            <Send className="size-4" />
            Enviar
          </Button>
        </div>
      )}

      <PaymentSplitDialog
        open={paying}
        onOpenChange={setPaying}
        total={total}
        onConfirm={close}
        submitting={busy}
      />

      <Dialog open={cancelling !== null} onOpenChange={(open) => !open && setCancelling(null)}>
        <DialogContent className="sm:max-w-sm">
          {cancelling && (
            <>
              <DialogHeader>
                <DialogTitle>
                  Cancelar {cancelling.quantity}× {cancelling.name}?
                </DialogTitle>
              </DialogHeader>
              <p className="text-sm text-muted-foreground">O item sai da comanda e não será cobrado.</p>
              <HoldButton
                loading={busy}
                holdingLabel="Segure para cancelar..."
                onConfirm={async () => {
                  await itemAction(cancelling.id, { cancel: true })
                  setCancelling(null)
                }}
              >
                Segure para cancelar o item
              </HoldButton>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
