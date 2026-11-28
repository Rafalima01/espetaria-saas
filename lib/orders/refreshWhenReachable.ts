/**
 * Atualiza a tela só se o servidor responder. Um router.refresh() sem conexão
 * recarrega a página inteira e tiraria o garçom da comanda aberta.
 */
export async function refreshWhenReachable(router: { refresh: () => void }) {
  if (!navigator.onLine || document.hidden) return
  try {
    const res = await fetch("/manifest.webmanifest", {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    })
    if (res.ok) router.refresh()
  } catch {
    // Sem servidor: fica com o que já está na tela.
  }
}
