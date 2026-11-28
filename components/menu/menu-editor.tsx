"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ArrowDown, ArrowUp, Download, ExternalLink, Eye, EyeOff, Pencil, Plus, QrCode, Star } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { HoldButton } from "@/components/ui/hold-button"
import { StatusPill } from "@/components/ui/status-pill"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { PageHeader } from "@/components/layout/page-header"
import { MenuView } from "@/components/menu/menu-view"
import { MENU_LAYOUTS, groupBySection, type MenuItemData, type MenuSettingsData } from "@/lib/menu/types"
import { brlToCents, centsToBRL } from "@/lib/money"
import { cn } from "@/lib/utils"

const FIELD = "h-10 rounded-xl bg-background"
const ICON_BUTTON =
  "flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-30"

type Draft = {
  id: string | null
  linked: boolean
  section: string
  name: string
  description: string
  priceText: string
  highlight: boolean
}

function toggleClass(active: boolean) {
  return cn(
    "rounded-full px-4 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary",
    active ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"
  )
}

export function MenuEditor({
  savedSettings,
  items,
}: {
  savedSettings: MenuSettingsData
  items: MenuItemData[]
}) {
  const router = useRouter()
  const [settings, setSettings] = useState(savedSettings)
  const [saved, setSaved] = useState(savedSettings)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const dirty = JSON.stringify(settings) !== JSON.stringify(saved)
  const sections = groupBySection(items)

  function set<K extends keyof MenuSettingsData>(key: K, value: MenuSettingsData[K]) {
    setSettings((s) => ({ ...s, [key]: value }))
  }

  async function call(url: string, method: string, body?: unknown) {
    setBusy(true)
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(typeof data?.error === "string" ? data.error : "Não foi possível salvar")
        return null
      }
      router.refresh()
      return data
    } catch {
      toast.error("Sem conexão. Tente de novo.")
      return null
    } finally {
      setBusy(false)
    }
  }

  async function saveSettings() {
    if (await call("/api/menu/settings", "PUT", settings)) {
      setSaved(settings)
      toast.success("Cardápio atualizado")
    }
  }

  async function importItems() {
    const data = await call("/api/menu/import", "POST")
    if (data) toast.success(data.added ? `${data.added} item(ns) adicionados` : "Nada novo para importar")
  }

  async function saveDraft(e: React.FormEvent) {
    e.preventDefault()
    if (!draft) return
    const price = draft.priceText.trim() ? brlToCents(draft.priceText) : null
    if (price !== null && price <= 0) {
      toast.error("Preço inválido")
      return
    }
    const body = {
      section: draft.section,
      name: draft.name,
      description: draft.description,
      price,
      highlight: draft.highlight,
      ...(draft.id ? {} : { visible: true }),
    }
    const url = draft.id ? `/api/menu/entries/${draft.id}` : "/api/menu/entries"
    if (await call(url, draft.id ? "PATCH" : "POST", body)) {
      setDraft(null)
      toast.success("Item salvo")
    }
  }

  // Troca duas seções ou dois itens de lugar e grava a lista inteira.
  function saveOrder(next: { items: MenuItemData[] }[]) {
    call("/api/menu/order", "PUT", { ids: next.flatMap((s) => s.items.map((i) => i.id)) })
  }

  function swap<T>(list: T[], a: number, b: number) {
    const next = [...list]
    ;[next[a], next[b]] = [next[b], next[a]]
    return next
  }

  function openNew(section = sections[0]?.name ?? "") {
    setDraft({ id: null, linked: false, section, name: "", description: "", priceText: "", highlight: false })
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Cardápio digital"
        description="O que o cliente vê no celular ao ler o QR Code."
        actions={
          <>
            <Button
              variant="outline"
              className="h-10 rounded-xl px-4"
              render={<a href="/cardapio" target="_blank" rel="noreferrer" />}
              nativeButton={false}
            >
              <ExternalLink className="size-4" />
              Abrir cardápio
            </Button>
            <Button
              className="h-10 rounded-xl px-4"
              render={<Link href="/cardapio-digital/qr" />}
              nativeButton={false}
            >
              <QrCode className="size-4" />
              QR Code
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="gap-4 p-5">
            <h2 className="font-semibold">Aparência</h2>

            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Layout do cardápio">
              {MENU_LAYOUTS.map((layout) => (
                <button
                  key={layout.id}
                  type="button"
                  role="radio"
                  aria-checked={settings.layout === layout.id}
                  onClick={() => set("layout", layout.id)}
                  className={cn(
                    "flex flex-col gap-1 rounded-2xl bg-secondary/60 p-3 text-left ring-1 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    settings.layout === layout.id ? "bg-primary/15 ring-2 ring-primary" : "ring-foreground/10"
                  )}
                >
                  <span className="text-sm font-semibold">{layout.label}</span>
                  <span className="text-xs text-muted-foreground">{layout.hint}</span>
                </button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="menu-title">Nome no topo</Label>
                <Input id="menu-title" maxLength={60} className={FIELD} value={settings.title} onChange={(e) => set("title", e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="menu-subtitle">Frase</Label>
                <Input id="menu-subtitle" maxLength={120} className={FIELD} value={settings.subtitle ?? ""} onChange={(e) => set("subtitle", e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="menu-whatsapp">WhatsApp (com DDD, opcional)</Label>
                <Input id="menu-whatsapp" inputMode="tel" maxLength={25} className={FIELD} placeholder="(11) 99999-9999" value={settings.whatsapp ?? ""} onChange={(e) => set("whatsapp", e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="menu-footer">Rodapé (horário, endereço)</Label>
                <Input id="menu-footer" maxLength={200} className={FIELD} value={settings.footer ?? ""} onChange={(e) => set("footer", e.target.value)} />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={settings.showPhotos} className={toggleClass(settings.showPhotos)} onClick={() => set("showPhotos", !settings.showPhotos)}>
                  {settings.showPhotos ? "Com fotos" : "Sem fotos"}
                </button>
                <button type="button" aria-pressed={settings.published} className={toggleClass(settings.published)} onClick={() => set("published", !settings.published)}>
                  {settings.published ? "No ar" : "Fora do ar"}
                </button>
              </div>
              <Button className="h-10 rounded-xl px-5" disabled={!dirty} loading={busy && dirty} onClick={saveSettings}>
                Salvar aparência
              </Button>
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Itens ({items.length})</h2>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="h-9 rounded-xl" disabled={busy} onClick={importItems}>
                <Download className="size-4" />
                Puxar dos produtos
              </Button>
              <Button className="h-9 rounded-xl" onClick={() => openNew()}>
                <Plus className="size-4" />
                Novo item
              </Button>
            </div>
          </div>

          {sections.length === 0 && (
            <Card className="p-10 text-center text-sm text-muted-foreground">
              Cardápio vazio. Use &quot;Puxar dos produtos&quot; para começar com o que você já vende.
            </Card>
          )}

          {sections.map((section, sectionIndex) => (
            <Card key={section.name} className="gap-1 p-4">
              <div className="flex items-center gap-1">
                <h3 className="flex-1 text-sm font-semibold text-primary">{section.name}</h3>
                <button type="button" className={ICON_BUTTON} aria-label={`Subir seção ${section.name}`} disabled={busy || sectionIndex === 0} onClick={() => saveOrder(swap(sections, sectionIndex, sectionIndex - 1))}>
                  <ArrowUp className="size-4" />
                </button>
                <button type="button" className={ICON_BUTTON} aria-label={`Descer seção ${section.name}`} disabled={busy || sectionIndex === sections.length - 1} onClick={() => saveOrder(swap(sections, sectionIndex, sectionIndex + 1))}>
                  <ArrowDown className="size-4" />
                </button>
                <button type="button" className={ICON_BUTTON} aria-label={`Novo item em ${section.name}`} onClick={() => openNew(section.name)}>
                  <Plus className="size-4" />
                </button>
              </div>

              {section.items.map((item, index) => {
                const move = (to: number) =>
                  saveOrder(sections.map((s, i) => (i === sectionIndex ? { ...s, items: swap(s.items, index, to) } : s)))
                const hidden = !item.visible || item.inactive || item.price <= 0
                return (
                  <div key={item.id} className="flex items-center gap-1 border-t border-border/60 py-2">
                    <div className={cn("min-w-0 flex-1", hidden && "opacity-50")}>
                      <p className="flex items-center gap-1.5 text-sm font-medium">
                        <span className="truncate">{item.name}</span>
                        {item.highlight && <Star className="size-3.5 shrink-0 fill-primary text-primary" aria-label="Destaque" />}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {item.price > 0 ? centsToBRL(item.price) : "Sem preço"}
                        {item.ownPrice === null && item.linked ? " · preço do cadastro" : ""}
                      </p>
                    </div>
                    {item.inactive && <StatusPill tone="warning">Desativado</StatusPill>}
                    <button type="button" className={ICON_BUTTON} aria-label={`Subir ${item.name}`} disabled={busy || index === 0} onClick={() => move(index - 1)}>
                      <ArrowUp className="size-4" />
                    </button>
                    <button type="button" className={ICON_BUTTON} aria-label={`Descer ${item.name}`} disabled={busy || index === section.items.length - 1} onClick={() => move(index + 1)}>
                      <ArrowDown className="size-4" />
                    </button>
                    <button type="button" className={ICON_BUTTON} aria-label={item.visible ? `Esconder ${item.name}` : `Mostrar ${item.name}`} title={item.visible ? "Aparece no cardápio" : "Escondido"} disabled={busy} onClick={() => call(`/api/menu/entries/${item.id}`, "PATCH", { visible: !item.visible })}>
                      {item.visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                    </button>
                    <button
                      type="button"
                      className={ICON_BUTTON}
                      aria-label={`Editar ${item.name}`}
                      onClick={() =>
                        setDraft({
                          id: item.id,
                          linked: item.linked,
                          section: item.section,
                          name: item.name,
                          description: item.description ?? "",
                          priceText: item.ownPrice === null ? "" : (item.ownPrice / 100).toFixed(2).replace(".", ","),
                          highlight: item.highlight,
                        })
                      }
                    >
                      <Pencil className="size-4" />
                    </button>
                  </div>
                )
              })}
            </Card>
          ))}
        </div>

        <div className="flex flex-col gap-2 lg:sticky lg:top-0">
          <p className="text-sm text-muted-foreground">
            Prévia no celular{dirty ? " (aparência ainda não salva)" : ""}
          </p>
          <div className="h-[640px] overflow-y-auto rounded-[2rem] border-8 border-secondary bg-background">
            <MenuView settings={settings} items={items} />
          </div>
        </div>
      </div>

      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="sm:max-w-md">
          {draft && (
            <form onSubmit={saveDraft} className="flex flex-col gap-4">
              <DialogHeader>
                <DialogTitle>{draft.id ? "Editar item" : "Novo item do cardápio"}</DialogTitle>
              </DialogHeader>
              <div className="flex flex-col gap-2">
                <Label htmlFor="entry-name">Nome</Label>
                <Input id="entry-name" required maxLength={60} className={FIELD} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="entry-section">Seção</Label>
                <Input id="entry-section" required maxLength={40} list="menu-sections" placeholder="Espetos, Bebidas..." className={FIELD} value={draft.section} onChange={(e) => setDraft({ ...draft, section: e.target.value })} />
                <datalist id="menu-sections">
                  {sections.map((s) => (
                    <option key={s.name} value={s.name} />
                  ))}
                </datalist>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="entry-description">Descrição (opcional)</Label>
                <Textarea id="entry-description" maxLength={200} className="rounded-xl bg-background" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="entry-price">Preço (R$)</Label>
                <Input id="entry-price" inputMode="decimal" required={!draft.linked} placeholder={draft.linked ? "Vazio = preço do cadastro" : "0,00"} className={FIELD} value={draft.priceText} onChange={(e) => setDraft({ ...draft, priceText: e.target.value })} />
                {draft.linked && (
                  <p className="text-xs text-muted-foreground">
                    Um preço digitado aqui muda só o cardápio. O caixa continua cobrando o do cadastro.
                  </p>
                )}
              </div>
              <button type="button" aria-pressed={draft.highlight} className={cn(toggleClass(draft.highlight), "w-fit")} onClick={() => setDraft({ ...draft, highlight: !draft.highlight })}>
                <Star className="mr-1.5 inline size-3.5" />
                Destaque
              </button>
              <DialogFooter>
                {draft.id && (
                  <HoldButton
                    className="h-10 rounded-xl"
                    holdingLabel="Segure..."
                    onConfirm={async () => {
                      if (await call(`/api/menu/entries/${draft.id}`, "DELETE")) setDraft(null)
                    }}
                  >
                    Tirar do cardápio
                  </HoldButton>
                )}
                <Button type="submit" className="h-10 rounded-xl px-5" loading={busy}>
                  Salvar
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
