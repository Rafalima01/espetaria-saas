import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { menuSettingsSchema } from "@/lib/validations/menu"
import { requireRole, forbiddenResponse, ForbiddenError } from "@/lib/auth-guards"

export async function PUT(req: NextRequest) {
  try {
    requireRole(await auth(), ["ADMIN", "MANAGER"])
    const parsed = menuSettingsSchema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
    }
    await prisma.menuSettings.upsert({
      where: { id: "default" },
      create: { id: "default", ...parsed.data },
      update: parsed.data,
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
    console.error(error)
    return NextResponse.json({ error: "Erro ao salvar o cardápio" }, { status: 500 })
  }
}
