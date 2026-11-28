"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Plus, Settings2, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { FloorTable } from "@/components/orders/floor-map"

export function TableManager({ tables }: { tables: FloorTable[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [count, setCount] = useState("1")
  const [busy, setBusy] = useState(false)

  async function call(url: string, method: string, body?: unknown) {
    setBusy(true)
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        toast.error(typeof data?.error === "string" ? data.error : "Não foi possível salvar")
        return false
      }
      router.refresh()
      return true
    } catch {
      toast.error("Sem conexão. Tente de novo.")
      return false
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant="outline" className="h-10 rounded-xl px-4" onClick={() => setOpen(true)}>
        <Settings2 className="size-4" />
        Gerenciar mesas
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Gerenciar mesas</DialogTitle>
          </DialogHeader>

          <form
            className="flex items-end gap-2"
            onSubmit={async (e) => {
              e.preventDefault()
              if (await call("/api/tables", "POST", { count: Number(count) })) toast.success("Mesas criadas")
            }}
          >
            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="table-count">Quantas mesas adicionar</Label>
              <Input
                id="table-count"
                type="number"
                min={1}
                max={60}
                className="h-10 rounded-xl bg-background"
                value={count}
                onChange={(e) => setCount(e.target.value)}
              />
            </div>
            <Button type="submit" className="h-10 rounded-xl" loading={busy}>
              <Plus className="size-4" />
              Adicionar
            </Button>
          </form>

          <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
            {tables.map((table) => (
              <div key={table.id} className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-sm font-medium">Mesa {table.number}</span>
                <Input
                  aria-label={`Apelido da mesa ${table.number}`}
                  placeholder="Apelido (ex.: Varanda)"
                  maxLength={30}
                  defaultValue={table.label ?? ""}
                  className="h-9 rounded-xl bg-background"
                  onBlur={(e) => {
                    const label = e.target.value.trim()
                    if (label !== (table.label ?? "")) call(`/api/tables/${table.id}`, "PATCH", { label: label || null })
                  }}
                />
                <Input
                  aria-label={`Lugares da mesa ${table.number}`}
                  placeholder="Lug."
                  type="number"
                  min={1}
                  max={99}
                  defaultValue={table.seats ?? ""}
                  className="h-9 w-16 shrink-0 rounded-xl bg-background"
                  onBlur={(e) => {
                    const seats = e.target.value ? Number(e.target.value) : null
                    if (seats !== table.seats) call(`/api/tables/${table.id}`, "PATCH", { seats })
                  }}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remover mesa ${table.number}`}
                  disabled={busy || table.status !== "FREE"}
                  title={table.status === "FREE" ? "Remover" : "Feche a comanda antes"}
                  onClick={() => call(`/api/tables/${table.id}`, "DELETE")}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
