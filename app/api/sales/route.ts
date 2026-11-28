import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { createSaleSchema } from "@/lib/validations/sale"
import { completeSale } from "@/lib/sales/completeSale"
import { saleErrorResponse } from "@/lib/sales/saleErrorResponse"
import { requireRole, denyUnlessRole } from "@/lib/auth-guards"

export async function GET(req: NextRequest) {
  const session = await auth()
  const denied = denyUnlessRole(session, ["ADMIN","MANAGER","CASHIER"])
  if (denied) return denied

  const limit = Number(req.nextUrl.searchParams.get("limit") ?? 100)
  const sales = await prisma.sale.findMany({
    include: {
      items: { include: { product: { select: { name: true } } } },
      doseSaleItems: { include: { product: { select: { name: true } } } },
      recipeSaleItems: { include: { recipe: { select: { name: true } } } },
      payments: true,
      user: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  })

  return NextResponse.json(sales)
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    const authed = requireRole(session, ["ADMIN", "MANAGER", "CASHIER", "WAITER"])

    const body = await req.json()
    const parsed = createSaleSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
    }

    const sale = await completeSale(parsed.data, authed.user!.id)
    return NextResponse.json(sale, { status: 201 })
  } catch (error) {
    return saleErrorResponse(error)
  }
}
