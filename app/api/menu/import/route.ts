import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { requireRole, forbiddenResponse, ForbiddenError } from "@/lib/auth-guards"

/**
 * Traz para o cardápio os produtos à venda e as fichas técnicas que ainda não
 * estão nele. Itens sem preço de venda (copo, gelo, garrafas de dose) ficam fora.
 */
export async function POST() {
  try {
    requireRole(await auth(), ["ADMIN", "MANAGER"])
    const [products, recipes, last] = await Promise.all([
      prisma.product.findMany({
        where: { active: true, salePrice: { gt: 0 }, productType: "SIMPLE", menuEntries: { none: {} } },
        orderBy: [{ category: "asc" }, { name: "asc" }],
      }),
      prisma.recipe.findMany({
        where: { active: true, salePrice: { gt: 0 }, menuEntries: { none: {} } },
        orderBy: { name: "asc" },
      }),
      prisma.menuEntry.aggregate({ _max: { position: true } }),
    ])

    let position = last._max.position ?? 0
    const data = [
      ...products.map((p) => ({
        section: p.category.slice(0, 40),
        name: p.name.slice(0, 60),
        description: p.description?.slice(0, 200) || null,
        productId: p.id,
        position: ++position,
      })),
      ...recipes.map((r) => ({
        section: "Drinks e copões",
        name: r.name.slice(0, 60),
        description: null,
        recipeId: r.id,
        position: ++position,
      })),
    ]
    if (data.length > 0) await prisma.menuEntry.createMany({ data })
    return NextResponse.json({ added: data.length })
  } catch (error) {
    if (error instanceof ForbiddenError) return forbiddenResponse(error.message)
    console.error(error)
    return NextResponse.json({ error: "Erro ao importar" }, { status: 500 })
  }
}
