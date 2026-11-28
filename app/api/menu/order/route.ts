import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { menuOrderSchema } from "@/lib/validations/menu"
import { requireRole, forbiddenResponse, ForbiddenError } from "@/lib/auth-guards"

/** Grava a ordem dos itens (e, por consequência, das seções). */
export async function PUT(req: NextRequest) {
  try {
    requireRole(await auth(), ["ADMIN", "MANAGER"])
    const parsed = menuOrderSchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: "Ordem inválida" }, { status: 400 })
    }
    await prisma.$transaction(
      parsed.data.ids.map((id, position) =>
        prisma.menuEntry.updateMany({ where: { id }, data: { position } })
      )
    )
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
    console.error(error)
    return NextResponse.json({ error: "Erro ao reordenar" }, { status: 500 })
  }
}
