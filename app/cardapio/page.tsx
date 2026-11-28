import type { Metadata } from "next"
import { MenuView } from "@/components/menu/menu-view"
import { getMenuItems, getMenuSettings } from "@/lib/menu/getMenu"

// Página pública (sem login): é para onde o QR Code leva o cliente.
export const dynamic = "force-dynamic"

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getMenuSettings()
  return { title: `Cardápio · ${settings.title}`, description: settings.subtitle ?? undefined }
}

export default async function CardapioPage() {
  const settings = await getMenuSettings()
  if (!settings.published) {
    return (
      <main className="flex flex-1 items-center justify-center p-8 text-center text-muted-foreground">
        O cardápio está fora do ar no momento. Fale com o atendimento.
      </main>
    )
  }
  const items = await getMenuItems()
  return (
    <main className="mx-auto w-full max-w-5xl">
      <MenuView settings={settings} items={items.filter((i) => i.visible && !i.inactive)} />
    </main>
  )
}
