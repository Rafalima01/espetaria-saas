// Tipos do cardápio sem dependência de servidor: usados na página pública e na prévia.
export const MENU_LAYOUTS = [
  { id: "cards", label: "Cartões", hint: "Fotos grandes, um item por cartão" },
  { id: "lista", label: "Lista", hint: "Compacta, preço na ponta da linha" },
  { id: "quadro", label: "Quadro", hint: "Estilo lousa de boteco" },
] as const

export type MenuLayout = (typeof MENU_LAYOUTS)[number]["id"]

export type MenuSettingsData = {
  title: string
  subtitle: string | null
  layout: MenuLayout
  showPhotos: boolean
  whatsapp: string | null
  footer: string | null
  published: boolean
}

export type MenuItemData = {
  id: string
  section: string
  name: string
  description: string | null
  // Preço digitado aqui; null segue o produto ou a ficha técnica ligada.
  ownPrice: number | null
  price: number
  photoUrl: string | null
  highlight: boolean
  visible: boolean
  // Produto/ficha ligada foi desativada: some do cardápio público.
  inactive: boolean
  linked: boolean
}

/** Agrupa por seção mantendo a ordem em que os itens aparecem. */
export function groupBySection(items: MenuItemData[]) {
  const sections = new Map<string, MenuItemData[]>()
  for (const item of items) {
    const list = sections.get(item.section)
    if (list) list.push(item)
    else sections.set(item.section, [item])
  }
  return [...sections.entries()].map(([name, list]) => ({ name, items: list }))
}

export function isOnMenu(item: MenuItemData) {
  return item.visible && !item.inactive && item.price > 0
}
