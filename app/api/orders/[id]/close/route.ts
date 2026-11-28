import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { closeOrderSchema } from "@/lib/validations/order"
import { createSaleSchema } from "@/lib/validations/sale"
import { completeSale } from "@/lib/sales/completeSale"
import { requireRole } from "@/lib/auth-guards"
import { ACTIVE_ORDER_STATUSES, OrderError, lockTable, orderErrorResponse } from "@/lib/orders/orders"

type Params = { params: Promise<{ id: string }> }

const CHANGED = "A comanda mudou. Confira o total e cobre de novo."

type Line = { quantity: number; unitPrice: number; notes: string[] }

/** Junta lançamentos iguais (mesmo item e mesmo preço) numa linha da venda. */
function group<T extends Line>(lines: Map<string, T>, key: string, make: () => T, quantity: number, note: string | null) {
  const line = lines.get(key) ?? make()
  line.quantity += quantity
  if (note) line.notes.push(note)
  lines.set(key, line)
}

/** Fecha a conta: vira uma venda (com baixa de estoque) e libera a mesa. */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const session = requireRole(await auth(), ["ADMIN", "MANAGER", "CASHIER", "WAITER"])
    const parsed = closeOrderSchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados de pagamento inválidos" }, { status: 400 })
    }
    const { id } = await params

    const order = await prisma.tableOrder.findUnique({
      where: { id },
      include: { items: { where: { cancelledAt: null }, orderBy: { createdAt: "asc" } } },
    })
    if (!order || !(ACTIVE_ORDER_STATUSES as readonly string[]).includes(order.status)) {
      throw new OrderError("Esta comanda já foi encerrada")
    }
    const seen = [...parsed.data.itemIds].sort().join()
    if (order.items.map((i) => i.id).sort().join() !== seen) throw new OrderError(CHANGED)

    const products = new Map<string, Line & { productId: string }>()
    const doses = new Map<
      string,
      Line & { productId: string; doseSizeId?: string; mode: "DOSE" | "HALF_BOTTLE" | "FULL_BOTTLE" }
    >()
    const recipes = new Map<string, Line & { recipeId: string }>()

    for (const item of order.items) {
      const base = { quantity: 0, unitPrice: item.unitPrice, notes: [] as string[] }
      if (item.kind === "PRODUCT") {
        const key = `${item.productId}:${item.unitPrice}`
        group(products, key, () => ({ ...base, productId: item.productId! }), item.quantity, item.note)
      } else if (item.kind === "DOSE") {
        const key = `${item.productId}:${item.doseMode}:${item.doseSizeId}:${item.unitPrice}`
        group(
          doses,
          key,
          () => ({ ...base, productId: item.productId!, doseSizeId: item.doseSizeId ?? undefined, mode: item.doseMode! }),
          item.quantity,
          item.note
        )
      } else {
        const key = `${item.recipeId}:${item.unitPrice}`
        group(recipes, key, () => ({ ...base, recipeId: item.recipeId! }), item.quantity, item.note)
      }
    }

    const toInput = <T extends Line>({ unitPrice: _unitPrice, notes, ...rest }: T) => ({
      ...rest,
      discount: 0,
      note: [...new Set(notes)].join("; ").slice(0, 300),
    })
    const productLines = [...products.values()]
    const doseLines = [...doses.values()]
    const recipeLines = [...recipes.values()]

    const sale = createSaleSchema.safeParse({
      items: productLines.map(toInput),
      doseItems: doseLines.map(toInput),
      recipeItems: recipeLines.map(toInput),
      discount: parsed.data.discount,
      surcharge: parsed.data.surcharge,
      payments: parsed.data.payments,
      creditCustomerId: parsed.data.creditCustomerId,
    })
    if (!sale.success) {
      return NextResponse.json({ error: "Dados de pagamento inválidos" }, { status: 400 })
    }

    const result = await completeSale(sale.data, session.user!.id, {
      prices: {
        items: productLines.map((l) => l.unitPrice),
        doseItems: doseLines.map((l) => l.unitPrice),
        recipeItems: recipeLines.map((l) => l.unitPrice),
      },
      before: async (tx) => {
        await lockTable(tx, order.tableId)
        const claimed = await tx.tableOrder.updateMany({
          where: { id, status: { in: [...ACTIVE_ORDER_STATUSES] } },
          data: { status: "CLOSING" },
        })
        if (claimed.count !== 1) throw new OrderError("Esta comanda já foi encerrada")
        const current = await tx.tableOrderItem.findMany({
          where: { orderId: id, cancelledAt: null },
          select: { id: true },
        })
        if (current.map((i) => i.id).sort().join() !== seen) throw new OrderError(CHANGED)
      },
      after: async (tx, saleId) => {
        await tx.tableOrder.update({
          where: { id },
          data: { status: "CLOSED", saleId, closedAt: new Date() },
        })
      },
    })

    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    return orderErrorResponse(error)
  }
}
