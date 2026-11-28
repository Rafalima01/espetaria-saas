export const PURCHASE_CATEGORIES = [
  "Carnes",
  "Insumos",
  "Carvão",
  "Bebidas",
  "Hortifruti",
  "Embalagens",
  "Limpeza",
  "Gás",
  "Manutenção",
  "Outros",
]

export const PURCHASE_UNITS = ["un", "kg", "g", "L", "ml", "cx", "pct", "saco", "fardo"]

/** "2026-11" do mês atual em São Paulo (UTC-3). */
export function currentMonthKey(now = new Date()): string {
  return new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 7)
}

/** Intervalo [início, fim) em UTC de um mês "YYYY-MM" no fuso de São Paulo. */
export function monthRangeFromKey(key: string): { start: Date; end: Date } {
  const [year, month] = key.split("-").map(Number)
  const offset = 3 * 60 * 60 * 1000
  return {
    start: new Date(Date.UTC(year, month - 1, 1) + offset),
    end: new Date(Date.UTC(year, month, 1) + offset),
  }
}

export function isMonthKey(value: string | undefined): value is string {
  return !!value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}
