import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { fixedCostBaseSchema } from "@/lib/validations/fixed-cost"
import { requireRole, forbiddenResponse, ForbiddenError, denyUnlessRole } from "@/lib/auth-guards"
import { getTodayRange } from "@/lib/dates"

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  const session = await auth()
  const denied = denyUnlessRole(session, ["ADMIN", "MANAGER"])
  if (denied) return denied

  const { id } = await params
  const fixedCost = await prisma.fixedCost.findUnique({ where: { id } })
  if (!fixedCost) return NextResponse.json({ error: "Não encontrado" }, { status: 404 })
  return NextResponse.json(fixedCost)
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const session = await auth()
    requireRole(session, ["ADMIN", "MANAGER"])

    const { id } = await params
    const body = await req.json()
    const parsed = fixedCostBaseSchema.partial().safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
    }
    const data = parsed.data
    const before = await prisma.fixedCost.findUnique({ where: { id } })
    if (!before) return NextResponse.json({ error: "Não encontrado" }, { status: 404 })

    const scheduleChanged =
      (data.recurrence !== undefined && data.recurrence !== before.recurrence) ||
      (data.dueDay !== undefined && data.dueDay !== before.dueDay)
    const today = getTodayRange().start
    // Só cobranças sem nenhum pagamento e ainda não vencidas são ajustadas; o
    // histórico (pagas, parciais ou já vencidas) fica como estava.
    const futureUnpaid = { fixedCostId: id, dueDate: { gte: today }, payments: { none: {} } }

    const fixedCost = await prisma.$transaction(async (tx) => {
      const updated = await tx.fixedCost.update({
        where: { id },
        data: {
          ...data,
          notes: data.notes === "" ? null : data.notes,
          // Mudou a frequência: as novas cobranças contam a partir de agora.
          ...(scheduleChanged ? { createdAt: new Date() } : {}),
        },
      })

      if (scheduleChanged) {
        await tx.financialEntry.deleteMany({ where: futureUnpaid })
      } else {
        const open = await tx.financialEntry.findMany({ where: futureUnpaid })
        for (const entry of open) {
          await tx.financialEntry.update({
            where: { id: entry.id },
            data: { amount: updated.amount, description: `${updated.name} - ${entry.competencia}` },
          })
        }
      }
      return updated
    })

    return NextResponse.json(fixedCost)
  } catch (error) {
    if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
    console.error(error)
    return NextResponse.json({ error: "Erro ao atualizar custo fixo" }, { status: 500 })
  }
}

// Excluir remove o custo e as cobranças sem pagamento. Se já houve algum
// pagamento, o custo é apenas desativado para o histórico do caixa não sumir.
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const session = await auth()
    requireRole(session, ["ADMIN", "MANAGER"])

    const { id } = await params
    const result = await prisma.$transaction(async (tx) => {
      await tx.financialEntry.deleteMany({ where: { fixedCostId: id, payments: { none: {} } } })
      const remaining = await tx.financialEntry.count({ where: { fixedCostId: id } })
      if (remaining === 0) {
        await tx.fixedCost.delete({ where: { id } })
        return { deleted: true }
      }
      await tx.fixedCost.update({ where: { id }, data: { active: false } })
      return { deleted: false }
    })

    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
    console.error(error)
    return NextResponse.json({ error: "Erro ao excluir custo fixo" }, { status: 500 })
  }
}
