"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Pencil, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { HoldButton } from "@/components/ui/hold-button"
import { StatusPill } from "@/components/ui/status-pill"
import { centsToBRL } from "@/lib/money"
import { FIXED_COST_RECURRENCE_LABELS } from "@/lib/constants"
import { cn } from "@/lib/utils"

export type FixedCostRow = {
  id: string
  name: string
  category: string
  amount: number
  recurrence: string
  dueDay: number | null
  active: boolean
}

export function FixedCostList({ costs }: { costs: FixedCostRow[] }) {
  const router = useRouter()
  const [target, setTarget] = useState<FixedCostRow | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function handleDelete() {
    if (!target) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/fixed-costs/${target.id}`, { method: "DELETE" })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error ?? "Erro ao excluir")
        return
      }
      toast.success(
        data.deleted
          ? "Custo fixo excluído"
          : "Custo fixo desativado (o que já foi pago continua no histórico)"
      )
      setTarget(null)
      router.refresh()
    } finally {
      setDeleting(false)
    }
  }

  if (costs.length === 0) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Nenhum custo fixo cadastrado ainda.
      </Card>
    )
  }

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {costs.map((cost) => (
          <Card key={cost.id} className={cn("gap-2 p-4", !cost.active && "opacity-60")}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{cost.name}</p>
                <p className="text-xs text-muted-foreground">{cost.category}</p>
              </div>
              <StatusPill tone={cost.active ? "primary" : "neutral"} dot={false}>
                {FIXED_COST_RECURRENCE_LABELS[cost.recurrence] ?? cost.recurrence}
              </StatusPill>
            </div>
            <div className="flex items-end justify-between gap-2">
              <div>
                <p className="text-lg font-semibold tabular-nums">{centsToBRL(cost.amount)}</p>
                <p className="text-xs text-muted-foreground">
                  {!cost.active
                    ? "Desativado"
                    : cost.dueDay && !["WEEKLY", "BIWEEKLY"].includes(cost.recurrence)
                      ? `Vence dia ${cost.dueDay}`
                      : "Repete a partir do cadastro"}
                </p>
              </div>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Editar ${cost.name}`}
                  title="Editar"
                  render={<Link href={`/financeiro/despesas-fixas/${cost.id}/editar`} />}
                  nativeButton={false}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Excluir ${cost.name}`}
                  title="Excluir"
                  className="hover:text-destructive"
                  onClick={() => setTarget(cost)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Dialog open={target !== null} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir {target?.name}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            As cobranças sem pagamento somem. Se alguma já foi paga, o custo fica desativado para o
            histórico do caixa continuar correto.
          </p>
          <HoldButton
            className="h-11 w-full rounded-xl"
            loading={deleting}
            holdingLabel="Continue segurando…"
            onConfirm={handleDelete}
          >
            <Trash2 className="size-4" />
            Segure para excluir
          </HoldButton>
        </DialogContent>
      </Dialog>
    </>
  )
}
