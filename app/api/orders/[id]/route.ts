import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { orderActionSchema } from "@/lib/validations/order"
import { requireRole } from "@/lib/auth-guards"
import { ACTIVE_ORDER_STATUSES, OrderError, lockTable, orderErrorResponse } from "@/lib/orders/orders"

type Params = { params: Promise<{ id: string }> }

/** Pedir a conta, voltar para ocupada ou liberar uma mesa sem consumo. */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    requireRole(await auth(), ["ADMIN", "MANAGER", "CASHIER", "WAITER"])
    const parsed = orderActionSchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: "Ação inválida" }, { status: 400 })
    }
    const { id } = await params
    const { action } = parsed.data

    await prisma.$transaction(async (tx) => {
      const found = await tx.tableOrder.findUnique({ where: { id } })
      if (!found) throw new OrderError("Comanda não encontrada", 404)
      await lockTable(tx, found.tableId)
      const order = await tx.tableOrder.findUnique({
        where: { id },
        include: { items: { where: { cancelledAt: null }, select: { id: true } } },
      })
      if (!order || !(ACTIVE_ORDER_STATUSES as readonly string[]).includes(order.status)) {
        throw new OrderError("Esta comanda já foi encerrada")
      }
      if (action === "release") {
        if (order.items.length > 0) throw new OrderError("A mesa tem itens: feche a conta")
        await tx.tableOrder.update({
          where: { id },
          data: { status: "CANCELLED", closedAt: new Date() },
        })
        return
      }
      await tx.tableOrder.update({
        where: { id },
        data: { status: action === "request_bill" ? "BILL_REQUESTED" : "OPEN" },
      })
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    return orderErrorResponse(error)
  }
}
