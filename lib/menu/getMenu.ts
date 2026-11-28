import { prisma } from "@/lib/prisma"
import type { MenuItemData, MenuLayout, MenuSettingsData } from "@/lib/menu/types"

export async function getMenuSettings(): Promise<MenuSettingsData> {
  const saved = await prisma.menuSettings.findUnique({ where: { id: "default" } })
  return {
    title: saved?.title ?? "JP Espeto Bar",
    subtitle: saved ? saved.subtitle : "Bom espeto, bons momentos!",
    layout: (saved?.layout ?? "cards") as MenuLayout,
    showPhotos: saved?.showPhotos ?? true,
    whatsapp: saved?.whatsapp ?? null,
    footer: saved?.footer ?? null,
    published: saved?.published ?? true,
  }
}

export async function getMenuItems(): Promise<MenuItemData[]> {
  const entries = await prisma.menuEntry.findMany({
    // Só os campos que podem aparecer em público (nunca custo ou estoque).
    include: {
      product: { select: { salePrice: true, photoUrl: true, active: true } },
      recipe: { select: { salePrice: true, active: true } },
    },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  })
  return entries.map((e) => ({
    id: e.id,
    section: e.section,
    name: e.name,
    description: e.description,
    ownPrice: e.price,
    price: e.price ?? e.product?.salePrice ?? e.recipe?.salePrice ?? 0,
    photoUrl: e.product?.photoUrl ?? null,
    highlight: e.highlight,
    visible: e.visible,
    inactive: e.product?.active === false || e.recipe?.active === false,
    linked: Boolean(e.productId || e.recipeId),
  }))
}
