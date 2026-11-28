"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Check, ChevronLeft, ChevronRight, FileSpreadsheet, Pencil, Plus, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { HoldButton } from "@/components/ui/hold-button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { brlToCents, centsToBRL } from "@/lib/money"
import { PAYMENT_METHOD_LABELS } from "@/lib/constants"
import { PURCHASE_UNITS } from "@/lib/purchases/constants"

export type PurchaseRow = {
  id: string
  date: string // YYYY-MM-DD
  description: string
  category: string
  quantity: number
  unit: string
  total: number
  supplier: string
  paymentMethod: string
  note: string
  productName: string | null
  stockAdded: number
}

type Draft = {
  date: string
  description: string
  category: string
  quantity: string
  unit: string
  total: string
  supplier: string
  paymentMethod: string
  note: string
  productId: string
  stockAdded: string
}

const CELL =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"

const PAY_OPTIONS = ["PIX", "CASH", "CREDIT", "DEBIT", "VOUCHER"]

function centsToText(cents: number) {
  return (cents / 100).toFixed(2).replace(".", ",")
}

function parseQuantity(text: string) {
  return Number.parseFloat(text.replace(",", "."))
}

function formatDay(day: string) {
  const [y, m, d] = day.split("-")
  return `${d}/${m}/${y}`
}

function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number)
  const text = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1 + delta, 15)).toISOString().slice(0, 7)
}

function emptyDraft(date: string): Draft {
  return {
    date,
    description: "",
    category: "Carnes",
    quantity: "1",
    unit: "kg",
    total: "",
    supplier: "",
    paymentMethod: "",
    note: "",
    productId: "",
    stockAdded: "",
  }
}

function toPayload(draft: Draft) {
  return {
    date: draft.date,
    description: draft.description.trim(),
    category: draft.category.trim(),
    quantity: parseQuantity(draft.quantity),
    unit: draft.unit,
    total: brlToCents(draft.total),
    supplier: draft.supplier.trim(),
    paymentMethod: draft.paymentMethod || undefined,
    note: draft.note.trim(),
  }
}

function validate(draft: Draft) {
  if (!draft.description.trim()) return "Descreva o que foi comprado"
  if (!draft.category.trim()) return "Escolha a categoria"
  if (!(parseQuantity(draft.quantity) > 0)) return "Quantidade inválida"
  if (brlToCents(draft.total) <= 0) return "Informe quanto foi a compra"
  return null
}

export function PurchaseSheet({
  month,
  today,
  categories,
  categoryTotals,
  products,
  purchases,
}: {
  month: string
  today: string
  categories: string[]
  categoryTotals: { category: string; value: number }[]
  products: { id: string; name: string }[]
  purchases: PurchaseRow[]
}) {
  const router = useRouter()
  const defaultDate = today.startsWith(month) ? today : `${month}-01`
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(defaultDate))
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<Draft>(() => emptyDraft(defaultDate))
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const maxCategory = Math.max(1, ...categoryTotals.map((c) => c.value))

  async function send(url: string, method: string, body?: unknown) {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(data.error ?? "Não foi possível salvar")
      return false
    }
    return true
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    const problem = validate(draft)
    if (problem) return void toast.error(problem)
    setSaving(true)
    try {
      const ok = await send("/api/purchases", "POST", {
        ...toPayload(draft),
        productId: draft.productId || undefined,
        stockAdded: Number.parseInt(draft.stockAdded || "0", 10) || 0,
      })
      if (!ok) return
      toast.success("Compra registrada")
      // Mantém data, categoria e fornecedor para lançar várias seguidas.
      setDraft({ ...emptyDraft(draft.date), category: draft.category, supplier: draft.supplier })
      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveEdit(id: string) {
    const problem = validate(editDraft)
    if (problem) return void toast.error(problem)
    setSaving(true)
    try {
      if (!(await send(`/api/purchases/${id}`, "PATCH", toPayload(editDraft)))) return
      toast.success("Compra atualizada")
      setEditingId(null)
      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id)
    try {
      if (!(await send(`/api/purchases/${id}`, "DELETE"))) return
      toast.success("Compra excluída")
      router.refresh()
    } finally {
      setDeletingId(null)
    }
  }

  function startEdit(p: PurchaseRow) {
    setEditingId(p.id)
    setEditDraft({
      date: p.date,
      description: p.description,
      category: p.category,
      quantity: String(p.quantity).replace(".", ","),
      unit: p.unit,
      total: centsToText(p.total),
      supplier: p.supplier,
      paymentMethod: p.paymentMethod,
      note: p.note,
      productId: "",
      stockAdded: "",
    })
  }

  const set = (key: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }))
  const setEdit = (key: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setEditDraft((d) => ({ ...d, [key]: e.target.value }))

  return (
    <div className="flex flex-col gap-4">
      <datalist id="purchase-categories">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-full bg-secondary p-1">
          <Button
            variant="ghost"
            size="icon-sm"
            className="rounded-full"
            aria-label="Mês anterior"
            render={<Link href={`/financeiro/compras?mes=${shiftMonth(month, -1)}`} />}
            nativeButton={false}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="min-w-36 text-center text-sm font-medium">{monthLabel(month)}</span>
          <Button
            variant="ghost"
            size="icon-sm"
            className="rounded-full"
            aria-label="Próximo mês"
            render={<Link href={`/financeiro/compras?mes=${shiftMonth(month, 1)}`} />}
            nativeButton={false}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
        <Button
          variant="outline"
          className="h-10 rounded-xl px-4"
          onClick={() => {
            const a = document.createElement("a")
            a.href = `/api/purchases/export?mes=${month}`
            a.click()
          }}
        >
          <FileSpreadsheet className="size-4" />
          Exportar Excel
        </Button>
      </div>

      <Card className="gap-3 p-4">
        <p className="text-sm font-medium">Lançar compra</p>
        <form onSubmit={handleAdd} className="grid grid-cols-2 gap-2 md:grid-cols-6">
          <input type="date" aria-label="Data" className={CELL} value={draft.date} onChange={set("date")} required />
          <input
            aria-label="O que foi comprado"
            placeholder="O que foi comprado (ex.: picanha)"
            className={`${CELL} col-span-2 md:col-span-3`}
            value={draft.description}
            onChange={set("description")}
            maxLength={160}
          />
          <input
            aria-label="Categoria"
            list="purchase-categories"
            placeholder="Categoria"
            className={`${CELL} md:col-span-2`}
            value={draft.category}
            onChange={set("category")}
          />
          <input aria-label="Quantidade" inputMode="decimal" placeholder="Qtd." className={CELL} value={draft.quantity} onChange={set("quantity")} />
          <select aria-label="Unidade" className={CELL} value={draft.unit} onChange={set("unit")}>
            {PURCHASE_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <input aria-label="Valor total em reais" inputMode="decimal" placeholder="Valor total (R$)" className={CELL} value={draft.total} onChange={set("total")} />
          <input aria-label="Fornecedor" placeholder="Fornecedor" className={CELL} value={draft.supplier} onChange={set("supplier")} />
          <select aria-label="Forma de pagamento" className={CELL} value={draft.paymentMethod} onChange={set("paymentMethod")}>
            <option value="">Pagamento</option>
            {PAY_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m]}
              </option>
            ))}
          </select>
          <input aria-label="Observação" placeholder="Observação" className={CELL} value={draft.note} onChange={set("note")} />
          <select
            aria-label="Dar entrada no estoque de"
            className={`${CELL} col-span-2 md:col-span-3`}
            value={draft.productId}
            onChange={set("productId")}
          >
            <option value="">Não mexer no estoque</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                Entrar no estoque de: {p.name}
              </option>
            ))}
          </select>
          <input
            aria-label="Unidades que entram no estoque"
            inputMode="numeric"
            placeholder="Unidades no estoque"
            className={CELL}
            value={draft.stockAdded}
            onChange={set("stockAdded")}
            disabled={!draft.productId}
          />
          <Button type="submit" loading={saving && editingId === null} className="h-9 rounded-lg md:col-span-2">
            <Plus className="size-4" />
            Adicionar compra
          </Button>
        </form>
      </Card>

      {categoryTotals.length > 0 && (
        <Card className="gap-3 p-4">
          <p className="text-sm font-medium">Quanto foi em cada categoria</p>
          <ul className="flex flex-col gap-2">
            {categoryTotals.map((c) => (
              <li key={c.category} className="grid grid-cols-[7rem_1fr_7rem] items-center gap-3 text-sm">
                <span className="truncate text-muted-foreground">{c.category}</span>
                <span className="h-2 overflow-hidden rounded-full bg-secondary">
                  <span
                    className="block h-full rounded-full bg-primary"
                    style={{ width: `${Math.round((c.value / maxCategory) * 100)}%` }}
                  />
                </span>
                <span className="text-right tabular-nums">{centsToBRL(c.value)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="gap-0 p-0">
        {purchases.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">Nenhuma compra lançada neste mês.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Data</TableHead>
                <TableHead>Compra</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead className="text-right">Quantidade</TableHead>
                <TableHead className="text-right">Valor total</TableHead>
                <TableHead>Fornecedor</TableHead>
                <TableHead>Pagamento</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {purchases.map((p) =>
                editingId === p.id ? (
                  <TableRow key={p.id} className="bg-secondary/40">
                    <TableCell><input type="date" aria-label="Data" className={CELL} value={editDraft.date} onChange={setEdit("date")} /></TableCell>
                    <TableCell><input aria-label="Descrição" className={`${CELL} min-w-40`} value={editDraft.description} onChange={setEdit("description")} /></TableCell>
                    <TableCell><input aria-label="Categoria" list="purchase-categories" className={`${CELL} min-w-28`} value={editDraft.category} onChange={setEdit("category")} /></TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <input aria-label="Quantidade" inputMode="decimal" className={`${CELL} w-20`} value={editDraft.quantity} onChange={setEdit("quantity")} />
                        <select aria-label="Unidade" className={`${CELL} w-20`} value={editDraft.unit} onChange={setEdit("unit")}>
                          {PURCHASE_UNITS.map((u) => (
                            <option key={u} value={u}>{u}</option>
                          ))}
                        </select>
                      </div>
                    </TableCell>
                    <TableCell><input aria-label="Valor total" inputMode="decimal" className={`${CELL} min-w-24 text-right`} value={editDraft.total} onChange={setEdit("total")} /></TableCell>
                    <TableCell><input aria-label="Fornecedor" className={`${CELL} min-w-28`} value={editDraft.supplier} onChange={setEdit("supplier")} /></TableCell>
                    <TableCell>
                      <select aria-label="Pagamento" className={`${CELL} min-w-28`} value={editDraft.paymentMethod} onChange={setEdit("paymentMethod")}>
                        <option value="">—</option>
                        {PAY_OPTIONS.map((m) => (
                          <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>
                        ))}
                      </select>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button size="icon" aria-label="Salvar" loading={saving} onClick={() => handleSaveEdit(p.id)}>
                          {!saving && <Check className="size-4" />}
                        </Button>
                        <Button size="icon" variant="ghost" aria-label="Cancelar edição" onClick={() => setEditingId(null)}>
                          <X className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  <TableRow key={p.id}>
                    <TableCell className="text-muted-foreground tabular-nums">{formatDay(p.date)}</TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium">{p.description}</span>
                        {(p.productName || p.note) && (
                          <span className="text-xs text-muted-foreground">
                            {p.productName ? `+${p.stockAdded} no estoque de ${p.productName}` : ""}
                            {p.productName && p.note ? " · " : ""}
                            {p.note}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{p.category}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {p.quantity.toLocaleString("pt-BR")} {p.unit}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{centsToBRL(p.total)}</TableCell>
                    <TableCell className="text-muted-foreground">{p.supplier || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {p.paymentMethod ? PAYMENT_METHOD_LABELS[p.paymentMethod] : "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button size="icon" variant="ghost" aria-label={`Editar ${p.description}`} onClick={() => startEdit(p)}>
                          <Pencil className="size-4" />
                        </Button>
                        <HoldButton
                          className="h-8 rounded-lg px-2"
                          loading={deletingId === p.id}
                          holdingLabel="Segure…"
                          onConfirm={() => handleDelete(p.id)}
                        >
                          <Trash2 className="size-4" />
                          <span className="sr-only">Segure para excluir {p.description}</span>
                        </HoldButton>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              )}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  )
}
