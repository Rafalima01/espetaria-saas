import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { purchaseSchema } from "@/lib/validations/purchase"
import { requireRole, forbiddenResponse, ForbiddenError } from "@/lib/auth-guards"
import { parseSaoPauloDateInput } from "@/lib/dates"

export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    const authed = requireRole(session, ["ADMIN", "MANAGER"])

    const parsed = purchaseSchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
    }
    const { date, productId, stockAdded, ...data } = parsed.data
    const when = parseSaoPauloDateInput(date)

    const purchase = await prisma.$transaction(async (tx) => {
      const addStock = productId && stockAdded > 0
      const created = await tx.purchase.create({
        data: {
          ...data,
          supplier: data.supplier || null,
          note: data.note || null,
          date: when,
          productId: productId || null,
          stockAdded: addStock ? stockAdded : 0,
          userId: authed.user!.id,
        },
      })
      if (addStock) {
        await tx.product.update({
          where: { id: productId },
          data: { stock: { increment: stockAdded } },
        })
        await tx.stockMovement.create({
          data: {
            productId,
            type: "IN",
            quantity: stockAdded,
            reason: `Compra: ${data.description}`,
            userId: authed.user!.id,
            createdAt: when,
          },
        })
      }
      return created
    })

    return NextResponse.json(purchase, { status: 201 })
  } catch (error) {
    if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
    console.error(error)
    return NextResponse.json({ error: "Erro ao registrar a compra" }, { status: 500 })
  }
}
