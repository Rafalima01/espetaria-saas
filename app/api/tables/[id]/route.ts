import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { updateTableSchema } from "@/lib/validations/order"
import { requireRole } from "@/lib/auth-guards"
import { ACTIVE_ORDER_STATUSES, OrderError, lockTable, orderErrorResponse } from "@/lib/orders/orders"

type Params = { params: Promise<{ id: string }> }

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    requireRole(await auth(), ["ADMIN", "MANAGER"])
    const parsed = updateTableSchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos" }, { status: 400 })
    }
    const { id } = await params
    await prisma.diningTable.update({ where: { id }, data: parsed.data })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return orderErrorResponse(error)
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    requireRole(await auth(), ["ADMIN", "MANAGER"])
    const { id } = await params
    await prisma.$transaction(async (tx) => {
      await lockTable(tx, id)
      const open = await tx.tableOrder.count({
        where: { tableId: id, status: { in: [...ACTIVE_ORDER_STATUSES] } },
      })
      if (open > 0) throw new OrderError("Feche a comanda antes de remover a mesa")
      // Mesa com histórico só some do mapa; sem histórico é apagada.
      const history = await tx.tableOrder.count({ where: { tableId: id } })
      if (history > 0) await tx.diningTable.update({ where: { id }, data: { active: false } })
      else await tx.diningTable.delete({ where: { id } })
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return orderErrorResponse(error)
  }
}
