const formatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
})

export function centsToBRL(cents: number): string {
  return formatter.format(cents / 100)
}

/**
 * Converte texto digitado em centavos. Aceita o formato brasileiro com ou sem
 * separador de milhar: "8000", "8.000,00", "1.250", "12,5" e "12.50".
 */
export function brlToCents(value: string): number {
  let text = value.replace(/[^\d,.-]/g, "")
  if (text.includes(",")) {
    // Com vírgula, os pontos são separadores de milhar.
    text = text.replace(/\./g, "").replace(",", ".")
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(text)) {
    // Só pontos em grupos de três ("8.000"): também são milhar.
    text = text.replace(/\./g, "")
  }
  const parsed = Number.parseFloat(text)
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0
}
