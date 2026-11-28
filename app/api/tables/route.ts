import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { addTablesSchema } from "@/lib/validations/order"
import { requireRole, forbiddenResponse, ForbiddenError } from "@/lib/auth-guards"

/** Adiciona N mesas: reaproveita as removidas e depois numera em sequência. */
export async function POST(req: NextRequest) {
  try {
    requireRole(await auth(), ["ADMIN", "MANAGER"])
    const parsed = addTablesSchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: "Informe de 1 a 60 mesas" }, { status: 400 })
    }
    const { count } = parsed.data

    await prisma.$transaction(async (tx) => {
      const removed = await tx.diningTable.findMany({
        where: { active: false },
        orderBy: { number: "asc" },
        take: count,
      })
      if (removed.length > 0) {
        await tx.diningTable.updateMany({
          where: { id: { in: removed.map((t) => t.id) } },
          data: { active: true },
        })
      }
      const missing = count - removed.length
      if (missing === 0) return
      const last = await tx.diningTable.aggregate({ _max: { number: true } })
      const first = (last._max.number ?? 0) + 1
      await tx.diningTable.createMany({
        data: Array.from({ length: missing }, (_, i) => ({ number: first + i })),
      })
    })

    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (error) {
    if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
    console.error(error)
    return NextResponse.json({ error: "Erro ao criar mesas" }, { status: 500 })
  }
}
