import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { buildWorkbook } from "@/lib/export/xlsx"
import { PAYMENT_METHOD_LABELS } from "@/lib/constants"
import { requireRole, forbiddenResponse, ForbiddenError } from "@/lib/auth-guards"
import { currentMonthKey, isMonthKey, monthRangeFromKey } from "@/lib/purchases/constants"

export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    requireRole(session, ["ADMIN", "MANAGER"])

    const param = req.nextUrl.searchParams.get("mes") ?? undefined
    const month = isMonthKey(param) ? param : currentMonthKey()
    const { start, end } = monthRangeFromKey(month)

    const purchases = await prisma.purchase.findMany({
      where: { date: { gte: start, lt: end } },
      orderBy: { date: "asc" },
    })

    const byCategory = new Map<string, number>()
    for (const p of purchases) {
      byCategory.set(p.category, (byCategory.get(p.category) ?? 0) + p.total)
    }

    const buffer = await buildWorkbook([
      {
        name: "Compras",
        headers: ["Data", "Descrição", "Categoria", "Quantidade", "Unidade", "Valor total", "Fornecedor", "Pagamento", "Observação"],
        rows: purchases.map((p) => [
          p.date.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }),
          p.description,
          p.category,
          p.quantity,
          p.unit,
          p.total / 100,
          p.supplier ?? "",
          p.paymentMethod ? (PAYMENT_METHOD_LABELS[p.paymentMethod] ?? p.paymentMethod) : "",
          p.note ?? "",
        ]),
        currencyColumns: [5],
      },
      {
        name: "Por categoria",
        headers: ["Categoria", "Total"],
        rows: [...byCategory.entries()].sort((a, b) => b[1] - a[1]).map(([c, t]) => [c, t / 100]),
        currencyColumns: [1],
      },
    ])

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="compras-${month}.xlsx"`,
      },
    })
  } catch (error) {
    if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
    console.error(error)
    return NextResponse.json({ error: "Erro ao exportar" }, { status: 500 })
  }
}
