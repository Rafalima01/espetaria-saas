import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { menuEntrySchema } from "@/lib/validations/menu"
import { requireRole, forbiddenResponse, ForbiddenError } from "@/lib/auth-guards"

type Params = { params: Promise<{ id: string }> }

function failure(error: unknown) {
  if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
  console.error(error)
  return NextResponse.json({ error: "Erro ao salvar o item" }, { status: 500 })
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    requireRole(await auth(), ["ADMIN", "MANAGER"])
    const parsed = menuEntrySchema.partial().safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
    }
    const { id } = await params
    await prisma.menuEntry.update({ where: { id }, data: parsed.data })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return failure(error)
  }
}

/** Tira só do cardápio; o produto e o estoque continuam como estão. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    requireRole(await auth(), ["ADMIN", "MANAGER"])
    const { id } = await params
    await prisma.menuEntry.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return failure(error)
  }
}
