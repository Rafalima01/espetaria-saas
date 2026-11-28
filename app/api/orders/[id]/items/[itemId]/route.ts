import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { orderItemActionSchema } from "@/lib/validations/order"
import { requireRole, forbiddenResponse } from "@/lib/auth-guards"
import { ACTIVE_ORDER_STATUSES, OrderError, lockTable, orderErrorResponse } from "@/lib/orders/orders"

type Params = { params: Promise<{ id: string; itemId: string }> }

/** Marcar como entregue, ou cancelar (cancelar não é permitido ao garçom). */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const session = requireRole(await auth(), ["ADMIN", "MANAGER", "CASHIER", "WAITER"])
    const parsed = orderItemActionSchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: "Ação inválida" }, { status: 400 })
    }
    const { delivered, cancel } = parsed.data
    if (cancel && session.user!.role === "WAITER") {
      return forbiddenResponse("Peça ao caixa ou ao gerente para cancelar o item")
    }
    const { id, itemId } = await params

    await prisma.$transaction(async (tx) => {
      const found = await tx.tableOrder.findUnique({ where: { id } })
      if (!found) throw new OrderError("Comanda não encontrada", 404)
      await lockTable(tx, found.tableId)
      const updated = await tx.tableOrderItem.updateMany({
        where: {
          id: itemId,
          orderId: id,
          cancelledAt: null,
          order: { status: { in: [...ACTIVE_ORDER_STATUSES] } },
        },
        data: {
          ...(delivered === undefined ? {} : { delivered }),
          ...(cancel ? { cancelledAt: new Date() } : {}),
        },
      })
      if (updated.count !== 1) throw new OrderError("Item não encontrado ou comanda encerrada")
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    return orderErrorResponse(error)
  }
}
