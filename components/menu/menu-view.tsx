/* eslint-disable @next/next/no-img-element */
import { MessageCircle, Star } from "lucide-react"
import { centsToBRL } from "@/lib/money"
import { cn } from "@/lib/utils"
import { groupBySection, isOnMenu, type MenuItemData, type MenuSettingsData } from "@/lib/menu/types"

/**
 * O cardápio em si. Usa medidas pelo tamanho do próprio bloco (@container),
 * então a prévia estreita no editor mostra o mesmo que o celular do cliente.
 */
export function MenuView({
  settings,
  items,
}: {
  settings: MenuSettingsData
  items: MenuItemData[]
}) {
  const sections = groupBySection(items.filter(isOnMenu))
  const { layout, showPhotos } = settings
  const board = layout === "quadro"
  const digits = settings.whatsapp?.replace(/\D/g, "") ?? ""
  const anchor = (index: number) => `secao-${index}`

  return (
    <div className="@container flex w-full flex-col gap-5 pb-8">
      <header className={cn("flex flex-col items-center gap-2 px-4 pt-8 text-center", !board && "surface-glow-tl")}>
        <img src="/logo-sm.jpg" alt="" className="size-20 rounded-2xl object-cover" />
        <h1
          className={cn(
            "text-2xl font-semibold tracking-tight @lg:text-3xl",
            board && "font-black tracking-wide text-primary uppercase"
          )}
        >
          {settings.title}
        </h1>
        {settings.subtitle && <p className="text-sm text-muted-foreground">{settings.subtitle}</p>}
      </header>

      {sections.length > 1 && (
        <nav
          aria-label="Seções do cardápio"
          className="sticky top-0 z-10 flex gap-2 overflow-x-auto bg-background/95 px-4 py-2 backdrop-blur"
        >
          {sections.map((section, index) => (
            <a
              key={section.name}
              href={`#${anchor(index)}`}
              className="shrink-0 rounded-full bg-secondary px-4 py-1.5 text-sm font-medium text-secondary-foreground"
            >
              {section.name}
            </a>
          ))}
        </nav>
      )}

      {sections.length === 0 && (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">O cardápio ainda está sendo montado.</p>
      )}

      <div className={cn("flex flex-col gap-7 px-4", board && "@2xl:block @2xl:columns-2 @2xl:gap-8")}>
        {sections.map((section, index) => (
          <section
            key={section.name}
            id={anchor(index)}
            className={cn(
              "flex scroll-mt-14 flex-col gap-3",
              board && "break-inside-avoid rounded-2xl border-2 border-dashed border-primary/40 p-4 @2xl:mb-6"
            )}
          >
            <h2
              className={cn(
                "text-lg font-semibold",
                board && "text-center font-black tracking-widest text-primary uppercase"
              )}
            >
              {section.name}
            </h2>

            {layout === "cards" ? (
              <div className="grid grid-cols-1 gap-3 @lg:grid-cols-2 @3xl:grid-cols-3">
                {section.items.map((item) => (
                  <article
                    key={item.id}
                    className={cn(
                      "flex gap-3 rounded-2xl bg-card p-3 ring-1 ring-foreground/10",
                      item.highlight && "ring-2 ring-primary/70"
                    )}
                  >
                    {showPhotos && item.photoUrl && (
                      <img src={item.photoUrl} alt="" className="size-20 shrink-0 rounded-xl object-cover" />
                    )}
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <h3 className="font-medium">{item.name}</h3>
                      {item.highlight && <Highlight />}
                      {item.description && <p className="text-sm text-muted-foreground">{item.description}</p>}
                      <span className="mt-auto pt-1 text-lg font-semibold text-primary tabular-nums">
                        {centsToBRL(item.price)}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <ul className="flex flex-col gap-3">
                {section.items.map((item) => (
                  <li key={item.id} className="flex items-start gap-3">
                    {!board && showPhotos && item.photoUrl && (
                      <img src={item.photoUrl} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className={cn("font-medium", board && "text-sm font-bold uppercase")}>
                          {item.name}
                        </span>
                        {item.highlight && <Star className="size-3.5 shrink-0 self-center fill-primary text-primary" aria-label="Destaque" />}
                        <span aria-hidden className="min-w-4 flex-1 border-b border-dotted border-foreground/25" />
                        <span className="font-semibold whitespace-nowrap text-primary tabular-nums">
                          {centsToBRL(item.price)}
                        </span>
                      </div>
                      {item.description && <p className="text-sm text-muted-foreground">{item.description}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <footer className="flex flex-col items-center gap-3 px-4 text-center">
        {digits.length >= 10 && (
          <a
            href={`https://wa.me/${digits.length <= 11 ? `55${digits}` : digits}`}
            target="_blank"
            rel="noreferrer"
            className="flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
          >
            <MessageCircle className="size-4" />
            Chamar no WhatsApp
          </a>
        )}
        {settings.footer && <p className="text-sm whitespace-pre-line text-muted-foreground">{settings.footer}</p>}
      </footer>
    </div>
  )
}

function Highlight() {
  return (
    <span className="flex w-fit items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">
      <Star className="size-3 fill-primary" />
      Destaque
    </span>
  )
}
