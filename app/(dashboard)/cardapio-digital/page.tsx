import { MenuEditor } from "@/components/menu/menu-editor"
import { getMenuItems, getMenuSettings } from "@/lib/menu/getMenu"

export const dynamic = "force-dynamic"

export default async function CardapioDigitalPage() {
  const [settings, items] = await Promise.all([getMenuSettings(), getMenuItems()])
  return <MenuEditor savedSettings={settings} items={items} />
}
