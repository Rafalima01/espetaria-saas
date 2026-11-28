import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { purchaseUpdateSchema } from "@/lib/validations/purchase"
import { requireRole, forbiddenResponse, ForbiddenError } from "@/lib/auth-guards"
import { parseSaoPauloDateInput } from "@/lib/dates"

type Params = { params: Promise<{ id: string }> }

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const session = await auth()
    requireRole(session, ["ADMIN", "MANAGER"])

    const { id } = await params
    const parsed = purchaseUpdateSchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
    }
    const { date, ...data } = parsed.data
    const existing = await prisma.purchase.findUnique({ where: { id }, select: { id: true } })
    if (!existing) return NextResponse.json({ error: "Compra não encontrada" }, { status: 404 })

    const purchase = await prisma.purchase.update({
      where: { id },
      data: {
        ...data,
        supplier: data.supplier || null,
        note: data.note || null,
        paymentMethod: data.paymentMethod ?? null,
        date: parseSaoPauloDateInput(date),
      },
    })
    return NextResponse.json(purchase)
  } catch (error) {
    if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
    console.error(error)
    return NextResponse.json({ error: "Erro ao atualizar a compra" }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const session = await auth()
    const authed = requireRole(session, ["ADMIN", "MANAGER"])

    const { id } = await params
    await prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUnique({ where: { id } })
      if (!purchase) return
      // Se a compra deu entrada no estoque, a exclusão desfaz essa entrada.
      if (purchase.productId && purchase.stockAdded > 0) {
        await tx.product.update({
          where: { id: purchase.productId },
          data: { stock: { decrement: purchase.stockAdded } },
        })
        await tx.stockMovement.create({
          data: {
            productId: purchase.productId,
            type: "OUT",
            quantity: purchase.stockAdded,
            reason: `Compra excluída: ${purchase.description}`,
            userId: authed.user!.id,
          },
        })
      }
      await tx.purchase.delete({ where: { id } })
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
    console.error(error)
    return NextResponse.json({ error: "Erro ao excluir a compra" }, { status: 500 })
  }
}
