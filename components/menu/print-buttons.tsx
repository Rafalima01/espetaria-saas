"use client"

const BUTTON = "rounded-full px-4 py-1.5 text-sm font-medium"

export function PrintButtons({ svg }: { svg: string }) {
  return (
    <>
      <a
        href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
        download="qrcode-cardapio.svg"
        className={`${BUTTON} bg-black/5 text-black`}
      >
        Baixar imagem
      </a>
      <button type="button" onClick={() => window.print()} className={`${BUTTON} bg-black text-white`}>
        Imprimir
      </button>
    </>
  )
}
