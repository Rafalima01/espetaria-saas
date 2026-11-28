import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { addOrderItemsSchema } from "@/lib/validations/order"
import { requireRole } from "@/lib/auth-guards"
import {
  ACTIVE_ORDER_STATUSES,
  OrderError,
  lockTable,
  orderErrorResponse,
  resolveOrderItem,
} from "@/lib/orders/orders"

type Params = { params: Promise<{ id: string }> }

/** Lança itens na mesa, abrindo a comanda se ela estiver livre. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const session = requireRole(await auth(), ["ADMIN", "MANAGER", "CASHIER", "WAITER"])
    const userId = session.user!.id
    const parsed = addOrderItemsSchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: "Pedido inválido" }, { status: 400 })
    }
    const { id: tableId } = await params
    const { orderId, items } = parsed.data

    const result = await prisma.$transaction(
      async (tx) => {
        await lockTable(tx, tableId)
        const table = await tx.diningTable.findUnique({ where: { id: tableId } })
        if (!table?.active) throw new OrderError("Mesa não encontrada", 404)

        const sent = await tx.tableOrderItem.findMany({
          where: { clientKey: { in: items.map((i) => i.clientKey) } },
          select: { clientKey: true, orderId: true },
        })
        const sentKeys = new Set(sent.map((i) => i.clientKey))
        const fresh = items.filter((i) => !sentKeys.has(i.clientKey))
        if (fresh.length === 0) return { orderId: sent[0].orderId }

        let order = await tx.tableOrder.findFirst({
          where: { tableId, status: { in: [...ACTIVE_ORDER_STATUSES] } },
        })
        // Pedido feito sem internet para uma comanda que já foi paga: não
        // pode cair na conta de quem sentou depois.
        if (orderId && order?.id !== orderId) {
          throw new OrderError("A comanda desta mesa já foi fechada")
        }
        order ??= await tx.tableOrder.create({ data: { tableId, openedById: userId } })

        for (const item of fresh) {
          const resolved = await resolveOrderItem(tx, item)
          await tx.tableOrderItem.create({
            data: {
              ...resolved,
              orderId: order.id,
              kind: item.kind,
              quantity: item.quantity,
              note: item.note || null,
              clientKey: item.clientKey,
              createdById: userId,
            },
          })
        }
        // Pediu mais depois de pedir a conta: a mesa volta a ficar ocupada.
        if (order.status === "BILL_REQUESTED") {
          await tx.tableOrder.update({ where: { id: order.id }, data: { status: "OPEN" } })
        }
        return { orderId: order.id }
      },
      { maxWait: 10_000, timeout: 20_000 }
    )

    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    return orderErrorResponse(error)
  }
}
