import { NextResponse } from "next/server"
import type { Prisma } from "@/lib/generated/prisma/client"
import { getDosePricing } from "@/lib/bottles/computeDoseSaleItem"
import { getRecipePricing } from "@/lib/recipes/computeRecipeSaleItem"
import { saleErrorResponse } from "@/lib/sales/saleErrorResponse"
import type { OrderItemInput } from "@/lib/validations/order"

export const ACTIVE_ORDER_STATUSES = ["OPEN", "BILL_REQUESTED"] as const

export class OrderError extends Error {
  constructor(
    message: string,
    public status = 409
  ) {
    super(message)
  }
}

export function orderErrorResponse(error: unknown) {
  if (error instanceof OrderError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  return saleErrorResponse(error, "Não foi possível concluir. Tente de novo.")
}

/**
 * Trava a mesa até o fim da transação: dois garçons lançando (ou um lançando
 * enquanto o caixa fecha) são atendidos um de cada vez.
 */
export async function lockTable(tx: Prisma.TransactionClient, tableId: string) {
  await tx.$queryRaw`SELECT "id" FROM "DiningTable" WHERE "id" = ${tableId} FOR UPDATE`
}

/** Nome e preço sempre calculados no servidor, nunca pelo aparelho. */
export async function resolveOrderItem(tx: Prisma.TransactionClient, item: OrderItemInput) {
  if (item.kind === "RECIPE") {
    if (!item.recipeId) throw new OrderError("Item inválido", 400)
    const pricing = await getRecipePricing(tx, item.recipeId)
    return { recipeId: item.recipeId, name: pricing.name, unitPrice: pricing.unitPrice }
  }

  if (!item.productId) throw new OrderError("Item inválido", 400)

  if (item.kind === "DOSE") {
    if (!item.doseMode) throw new OrderError("Item inválido", 400)
    const pricing = await getDosePricing(tx, {
      productId: item.productId,
      doseSizeId: item.doseSizeId,
      mode: item.doseMode,
    })
    const label =
      item.doseMode === "DOSE"
        ? `${pricing.volumeMl}ml`
        : item.doseMode === "HALF_BOTTLE"
          ? "Meia garrafa"
          : "Garrafa inteira"
    return {
      productId: item.productId,
      doseSizeId: item.doseSizeId,
      doseMode: item.doseMode,
      name: `${pricing.bottleName} · ${label}`,
      unitPrice: pricing.unitPrice,
    }
  }

  const product = await tx.product.findUnique({ where: { id: item.productId } })
  if (!product || !product.active || product.productType === "FRACTIONAL") {
    throw new OrderError("Produto indisponível", 400)
  }
  // O estoque só baixa ao fechar a conta, então conta o que já está nas mesas.
  const pending = await tx.tableOrderItem.aggregate({
    _sum: { quantity: true },
    where: {
      productId: product.id,
      kind: "PRODUCT",
      cancelledAt: null,
      order: { status: { in: [...ACTIVE_ORDER_STATUSES] } },
    },
  })
  const available = product.stock - (pending._sum.quantity ?? 0)
  if (item.quantity > available) {
    throw new OrderError(
      `Estoque insuficiente para "${product.name}" (disponível: ${Math.max(0, available)})`
    )
  }
  return { productId: product.id, name: product.name, unitPrice: product.salePrice }
}
