/* eslint-disable @next/next/no-img-element */
import Link from "next/link"
import { headers } from "next/headers"
import qrcode from "qrcode-generator"
import { PrintButtons } from "@/components/menu/print-buttons"
import { getMenuSettings } from "@/lib/menu/getMenu"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

export default async function CardapioQrPage({
  searchParams,
}: {
  searchParams: Promise<{ por?: string }>
}) {
  const [{ por }, settings, requestHeaders] = await Promise.all([searchParams, getMenuSettings(), headers()])
  const copies = por === "4" ? 4 : 1
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000"
  const local = /^(localhost|127\.|192\.168\.|10\.)/.test(host)
  const url = `${requestHeaders.get("x-forwarded-proto") ?? (local ? "http" : "https")}://${host}/cardapio`

  const qr = qrcode(0, "M")
  qr.addData(url)
  qr.make()
  const svg = qr.createSvgTag({ cellSize: 8, margin: 32, scalable: true })

  const option = (active: boolean) =>
    cn("rounded-full px-4 py-1.5 text-sm font-medium", active ? "bg-black text-white" : "bg-black/5 text-black")

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/cardapio-digital" className="text-sm underline">
          Voltar ao editor
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/cardapio-digital/qr" className={option(copies === 1)}>
            1 por folha
          </Link>
          <Link href="/cardapio-digital/qr?por=4" className={option(copies === 4)}>
            4 por folha
          </Link>
          <PrintButtons svg={svg} />
        </div>
      </div>

      {host.startsWith("localhost") && (
        <p className="rounded-xl bg-black/5 p-3 text-sm print:hidden">
          Este endereço é só deste computador. Abra esta página pelo link do sistema na internet antes de
          imprimir, senão o celular do cliente não consegue abrir.
        </p>
      )}

      <div className={cn("grid gap-4", copies === 4 && "grid-cols-2")}>
        {Array.from({ length: copies }, (_, i) => (
          <div
            key={i}
            className="flex break-inside-avoid flex-col items-center gap-3 rounded-3xl border-2 border-black/80 p-6 text-center"
          >
            <img src="/logo-sm.jpg" alt="" className={cn("rounded-2xl", copies === 4 ? "size-16" : "size-28")} />
            <p className={cn("font-bold", copies === 4 ? "text-lg" : "text-3xl")}>{settings.title}</p>
            <p className={copies === 4 ? "text-sm" : "text-xl"}>Aponte a câmera e veja o cardápio</p>
            <div
              className={cn("w-full", copies === 4 ? "max-w-52" : "max-w-96")}
              role="img"
              aria-label={`QR Code para ${url}`}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
            <p className="text-xs break-all text-black/70">{url}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
