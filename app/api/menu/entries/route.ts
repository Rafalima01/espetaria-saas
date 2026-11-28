import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { menuEntrySchema } from "@/lib/validations/menu"
import { requireRole, forbiddenResponse, ForbiddenError } from "@/lib/auth-guards"

export async function POST(req: NextRequest) {
  try {
    requireRole(await auth(), ["ADMIN", "MANAGER"])
    const parsed = menuEntrySchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
    }
    if (parsed.data.price === null) {
      return NextResponse.json({ error: "Informe o preço" }, { status: 400 })
    }
    const last = await prisma.menuEntry.aggregate({ _max: { position: true } })
    await prisma.menuEntry.create({
      data: { ...parsed.data, position: (last._max.position ?? 0) + 1 },
    })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (error) {
    if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
    console.error(error)
    return NextResponse.json({ error: "Erro ao salvar o item" }, { status: 500 })
  }
}
